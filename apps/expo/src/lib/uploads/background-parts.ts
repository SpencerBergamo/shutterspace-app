import {
  completeHandler,
  createUploadTask,
  getExistingUploadTasks,
  setConfig,
  type UploadTask,
} from "@kesha-antonov/react-native-background-downloader";
import { Directory, File, FileMode, Paths, UploadType, type UploadOptions, type UploadResult } from "expo-file-system";
import { AppState, Platform } from "react-native";

/**
 * Sends parts of a file to signed URLs using the OS's own background transfers, so an
 * upload continues while the app is in the background.
 *
 * Every part is its own transfer: one that fails doesn't affect the others, and only
 * missing parts are ever sent again. The server decides which are missing.
 *
 * - iOS gets all parts up front, and runs them without the app, even if it was closed to
 *   free memory.
 * - Android sends them one by one from our process, which a user-initiated transfer job
 *   (Android 14+) keeps running. Each part is only copied when it's its turn.
 *
 * iOS decides when background transfers run. If nothing moves while the app is open, the
 * remaining parts are sent directly instead.
 */

const COPY_BYTES = 8 * 1024 * 1024;
/** Foreground time without a single byte sent before giving up on the OS. */
const STALL_MS = 90_000;
const STALL_CHECK_MS = 10_000;
/** Free space to leave alone when copying all parts up front. */
const SPARE_DISK_BYTES = 500_000_000;

/** Not the cache directory: the OS may empty that while it's still sending the parts. */
const partsDirectory = () => new Directory(Paths.document, "upload-parts");
const partFile = (uploadId: string, index: number) => new File(partsDirectory(), `${uploadId}-${index}.part`);
const taskId = (uploadId: string, index: number) => `${uploadId}-${index}`;

export interface PartsUpload {
  /** The server's id for this upload; the same across retries and restarts. */
  uploadId: string;
  file: File;
  size: number;
  partBytes: number;
  missing: { index: number; url: string }[];
  /** Bytes sent so far, for display. */
  onSent: (sent: number) => void;
  onPartDone: () => void;
  /** Sends one part right now, in the foreground. */
  sendDirectly: (file: File, url: string, options: UploadOptions) => Promise<UploadResult>;
}

interface Part {
  index: number;
  url: string;
  size: number;
  file: File;
  task?: UploadTask;
  /** Taken over from the OS: ignore what it still reports. */
  direct?: boolean;
  settled: boolean;
  settle: (error?: Error) => void;
  /** Resolves with the reason if the part failed. */
  result: Promise<Error | undefined>;
}

/** When any background transfer last moved. Shared: uploads compete for the same connections. */
let lastActivity = 0;
/** One copy at a time, so several long videos don't fight over the disk. */
let copying: Promise<unknown> = Promise.resolve();

setConfig({
  // Android 14+ requires a notification during the transfer; say what it is.
  showNotificationsEnabled: true,
  notificationsGrouping: { enabled: false, texts: { uploadTitle: "Uploading video" } },
});

/** Sends the missing parts. Resolves when all are sent, rejects if any couldn't be. */
export async function uploadParts(upload: PartsUpload): Promise<void> {
  const { uploadId, size, partBytes, missing } = upload;
  partsDirectory().create({ idempotent: true, intermediates: true });

  const parts = missing.map(({ index, url }): Part => {
    let resolve!: (error?: Error) => void;
    const result = new Promise<Error | undefined>((r) => (resolve = r));
    const part: Part = {
      index,
      url,
      size: Math.min(partBytes, size - index * partBytes),
      file: partFile(uploadId, index),
      settled: false,
      settle: (error) => {
        if (part.settled) return;
        part.settled = true;
        deleteFile(part.file);
        resolve(error);
      },
      result,
    };
    return part;
  });

  // Progress: what the server already has, plus what each part has sent.
  const inFlight = new Map<number, number>();
  const alreadySent = size - parts.reduce((total, part) => total + part.size, 0);
  const report = (part: Part, bytes: number) => {
    inFlight.set(part.index, Math.min(bytes, part.size));
    upload.onSent([...inFlight.values()].reduce((a, b) => a + b, alreadySent));
  };
  const finishPart = (part: Part, error?: Error) => {
    if (part.settled) return;
    report(part, error ? 0 : part.size);
    if (!error) upload.onPartDone();
    part.settle(error);
  };
  upload.onSent(alreadySent);

  const watch = (part: Part, task: UploadTask) => {
    part.task = task;
    task
      .progress(({ bytesUploaded }) => {
        lastActivity = Date.now();
        if (!part.direct && !part.settled) report(part, bytesUploaded);
      })
      .done(() => {
        lastActivity = Date.now();
        finishPart(part);
        completeHandler(task.id);
      })
      .error(({ error, errorCode }) => {
        if (!part.direct) finishPart(part, new Error(`${error} (${errorCode})`));
        completeHandler(task.id);
      });
  };

  /** Transfers the OS kept going while the app was closed. */
  const running = new Map(
    (await getExistingUploadTasks())
      .filter((task) => task.state === "PENDING" || task.state === "UPLOADING" || task.state === "DONE")
      .map((task) => [task.id, task]),
  );
  const start = async (part: Part) => {
    const existing = running.get(taskId(uploadId, part.index));
    if (existing?.state === "DONE") {
      // Arrived after the server listed the missing parts; it checks again afterwards.
      await existing.stop();
      return finishPart(part);
    }
    if (existing) return watch(part, existing);
    await copyPart(upload, part);
    const task = createUploadTask({
      id: taskId(uploadId, part.index),
      url: part.url,
      source: part.file.uri,
      method: "PUT",
      mimeType: "application/octet-stream",
    });
    watch(part, task);
    task.start();
  };

  const remaining = parts.reduce((total, part) => total + part.size, 0);
  const oneByOne = Platform.OS === "android" || Paths.availableDiskSpace < remaining + SPARE_DISK_BYTES;

  let stopWatching = () => {};
  const stalled = new Promise<"stalled">((resolve) => (stopWatching = onStall(() => resolve("stalled"))));
  try {
    const background = async () => {
      for (const part of parts) {
        if (part.direct) return;
        await start(part);
        if (oneByOne) {
          const error = await part.result;
          if (error) throw error;
        }
      }
      await Promise.all(parts.map((part) => part.result));
    };
    const sending = background();
    // Losing the race below mustn't surface as an unhandled rejection.
    sending.catch(() => {});
    if ((await Promise.race([sending, stalled])) === "stalled") {
      console.warn(`[uploads] ${uploadId}: the OS isn't sending; sending directly`);
      const left = parts.filter((part) => !part.settled);
      left.forEach((part) => (part.direct = true));
      await Promise.all(left.map((part) => part.task?.stop().catch(() => {})));
      for (const part of left) await sendPartDirectly(upload, part, report, finishPart);
    }
    const failed = (await Promise.all(parts.map((part) => part.result))).find((error) => error);
    if (failed) throw failed;
  } finally {
    stopWatching();
  }
}

async function sendPartDirectly(
  upload: PartsUpload,
  part: Part,
  report: (part: Part, bytes: number) => void,
  finishPart: (part: Part, error?: Error) => void,
) {
  await copyPart(upload, part);
  const { status } = await upload.sendDirectly(part.file, part.url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    headers: { "Content-Type": "application/octet-stream" },
    onProgress: ({ bytesSent }) => report(part, bytesSent),
  });
  if (status < 200 || status >= 300) throw new Error(`Upload failed with HTTP ${status}`);
  finishPart(part);
}

/** Calls back once if no transfer moves for `STALL_MS` of time with the app open. */
function onStall(callback: () => void): () => void {
  let idle = 0;
  let lastCheck = Date.now();
  let seen = lastActivity;
  const timer = setInterval(() => {
    const elapsed = Date.now() - lastCheck;
    lastCheck = Date.now();
    // Not in front, or just back from being suspended: that time says nothing.
    const open = AppState.currentState === "active" && elapsed < STALL_CHECK_MS * 2;
    if (!open || lastActivity !== seen) {
      seen = lastActivity;
      idle = 0;
      return;
    }
    idle += elapsed;
    if (idle < STALL_MS) return;
    clearInterval(timer);
    callback();
  }, STALL_CHECK_MS);
  return () => clearInterval(timer);
}

/** Copies one part to its own file, in small steps so the UI stays responsive. */
function copyPart({ file, partBytes }: PartsUpload, part: Part): Promise<void> {
  const copy = async () => {
    // Copying counts as activity: nothing can be sent before it's done.
    lastActivity = Date.now();
    part.file.create({ overwrite: true });
    const source = file.open(FileMode.ReadOnly);
    const target = part.file.open(FileMode.WriteOnly);
    try {
      let offset = part.index * partBytes;
      const end = offset + part.size;
      while (offset < end) {
        source.offset = offset;
        const bytes = source.readBytes(Math.min(COPY_BYTES, end - offset));
        if (bytes.length === 0) throw new Error("The video file is shorter than expected.");
        target.writeBytes(bytes);
        offset += bytes.length;
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      source.close();
      target.close();
    }
    lastActivity = Date.now();
  };
  const result = copying.then(copy);
  copying = result.catch(() => {});
  return result;
}

/**
 * Stops transfers and deletes part files that belong to none of the current uploads.
 * Asks for those each time, since one may start while this runs.
 */
export async function removeOtherParts(currentUploadIds: () => string[]): Promise<void> {
  const keep = (name: string) => currentUploadIds().some((id) => name.startsWith(`${id}-`));
  for (const task of await getExistingUploadTasks()) {
    if (!keep(task.id)) await task.stop();
  }
  const directory = partsDirectory();
  if (!directory.exists) return;
  for (const entry of directory.list()) {
    if (entry instanceof File && !keep(entry.name)) deleteFile(entry);
  }
}

function deleteFile(file: File) {
  try {
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[uploads] couldn't delete part file", error);
  }
}
