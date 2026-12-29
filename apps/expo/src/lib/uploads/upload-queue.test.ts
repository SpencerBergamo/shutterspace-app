import { ConvexError } from "convex/values";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// --- expo-file-system: a fake File whose `upload` is scripted per test -------------------
const mockUpload = jest.fn();
const mockDelete = jest.fn();
let mockFileExists = true;
/** Individual files reported missing (e.g. a purged thumbnail in the cache dir). */
const mockMissingFiles = new Set<string>();
jest.mock("expo-file-system", () => ({
  UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    get exists() {
      return mockFileExists && !mockMissingFiles.has(uri);
    },
    upload: (...args: unknown[]) => mockUpload(...args),
    delete: () => mockDelete(uri),
  })),
}));

// --- thumbnail generation (expo-image-manipulator is native) ------------------------------
const mockGenerate = jest.fn();
jest.mock("./thumbnail", () => ({
  THUMBNAIL_LONG_EDGE: 1200,
  generateThumbnail: (...args: unknown[]) => mockGenerate(...args),
}));

// --- video parts (covered by background-parts.test.ts) ----------------------------------
const mockUploadParts = jest.fn();
const mockRemoveOtherParts = jest.fn();
jest.mock("./background-parts", () => ({
  uploadParts: (...args: unknown[]) => mockUploadParts(...args),
  removeOtherParts: (...args: unknown[]) => mockRemoveOtherParts(...args),
}));

// --- expo-network: controllable connectivity ---------------------------------------------
let mockNetworkListener: ((state: object) => void) | null = null;
jest.mock("expo-network", () => ({
  getNetworkStateAsync: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: jest.fn((listener: (state: object) => void) => {
    mockNetworkListener = listener;
    return { remove: jest.fn() };
  }),
}));
const setOnline = (online: boolean) =>
  mockNetworkListener?.({ isConnected: online, isInternetReachable: online });

// --- Convex client --------------------------------------------------------------------------
const action = jest.fn();
const mutation = jest.fn();
const convex = { action, mutation } as never;

import { useMediaStore } from "@/src/store/useMediaStore";
import type { UploadAsset } from "./types";
import { getUploadProgress } from "./upload-progress";
import { OFFLINE_REASON, dismissFailedUploads, enqueueUpload, retryFailedUploads, startUploadQueue } from "./upload-queue";

/** `r2.prepareThumbnailUpload` calls carry `imageId`; the original/video prepares don't. */
const isThumbPrepare = (call: unknown[]) => "imageId" in (call[1] as object);
const prepareCalls = () => action.mock.calls.filter((c) => !isThumbPrepare(c));
const thumbPrepareCalls = () => action.mock.calls.filter(isThumbPrepare);
const isThumbUpload = (call: unknown[]) => String(call[0]).includes("/thumb/");
const originalUploads = () => mockUpload.mock.calls.filter((c) => !isThumbUpload(c));
const thumbUploads = () => mockUpload.mock.calls.filter(isThumbUpload);

/** `reports.reportUploadFailure` calls carry `final`; `createMedia` commits don't. */
const isReport = (call: unknown[]) => "final" in (call[1] as object);
const reports = () => mutation.mock.calls.filter(isReport).map((c) => c[1]);
const commits = () => mutation.mock.calls.filter((c) => !isReport(c));

const ALBUM = "album1" as never;

const image = (id = "a1"): UploadAsset => ({
  assetId: id,
  uri: `file:///cache/${id}.jpg`,
  filename: id,
  extension: "jpg",
  mimeType: "image/jpeg",
  type: "image",
  width: 1080,
  height: 1920,
  size: 1234,
});

const video = (id = "v1"): UploadAsset => ({
  assetId: id,
  uri: `file:///cache/${id}.mov`,
  filename: id,
  extension: "mov",
  mimeType: "video/quicktime",
  type: "video",
  duration: 4200,
  size: 9999,
});

const job = (id: string) => useMediaStore.getState().pendingUploads[id];
/** Let queued promises and timers run. */
const flush = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

let stop: () => void;
/** Videos whose parts the fake backend has. */
let received: Record<string, boolean>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Math, "random").mockReturnValue(0); // deterministic backoff: exp / 2
  jest.spyOn(console, "warn").mockImplementation(() => {});
  useMediaStore.setState({ pendingUploads: {} });
  mockUpload.mockReset().mockResolvedValue({ status: 200, body: "", headers: {} });
  received = {};
  mockUploadParts.mockReset().mockImplementation(async ({ uploadId }: { uploadId: string }) => {
    received[uploadId] = true;
  });
  mockRemoveOtherParts.mockReset().mockResolvedValue(undefined);
  mockDelete.mockReset();
  mockFileExists = true;
  mockMissingFiles.clear();
  mockGenerate.mockReset().mockImplementation((uri: string) =>
    Promise.resolve({ uri: uri.replace(/\.\w+$/, "-thumb.jpg"), size: 321 }),
  );
  action.mockReset().mockImplementation((_ref: unknown, args: { filename: string; imageId?: string }) =>
    Promise.resolve(
      args.imageId
        ? {
            uploadUrl: `https://r2/thumb/${args.imageId}`,
            thumbId: args.imageId.replace(/\.\w+$/, "-thumb.jpg"),
            contentType: "image/jpeg",
          }
        : !("contentType" in args)
        ? received[`up-${args.filename}`]
          ? { state: "done" }
          : {
              state: "uploading",
              uploadId: `up-${args.filename}`,
              partBytes: 5000,
              missing: [{ index: 0, url: "https://r2/p1" }, { index: 1, url: "https://r2/p2" }],
            }
        : {
            uploadUrl: `https://r2/${args.filename}`,
            imageId: `${args.filename}.jpg`,
            contentType: "image/jpeg",
          },
    ),
  );
  mutation.mockReset().mockResolvedValue(undefined);
  stop = startUploadQueue(convex);
});

afterEach(() => {
  stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test("image: presigned PUT to R2 with the signed Content-Type, commits, deletes the local file", async () => {
  enqueueUpload(ALBUM, image(), { deleteFileOnSuccess: true });
  await flush();

  expect(prepareCalls()).toHaveLength(1);
  expect(mockUpload).toHaveBeenCalledWith(
    "https://r2/a1",
    expect.objectContaining({ httpMethod: "PUT", headers: { "Content-Type": "image/jpeg" } }),
  );
  expect(mutation).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      assetId: "a1",
      identifier: { type: "image", imageId: "a1.jpg", width: 1080, height: 1920 },
      thumbnail: { thumbId: "a1-thumb.jpg", size: 321, maxEdge: 1200 },
    }),
  );
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1.jpg");
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1-thumb.jpg");
  expect(job("a1").status).toBe("success");

  await flush(3_000);
  expect(job("a1")).toBeUndefined();
});

test("video: sends the missing parts; the backend adds it to the album", async () => {
  enqueueUpload(ALBUM, video(), { deleteFileOnSuccess: true });
  await flush();

  expect(prepareCalls()[0][1]).toEqual(
    expect.objectContaining({ albumId: ALBUM, assetId: "v1", filename: "v1", size: 9999, durationMs: 4200 }),
  );
  expect(mockUploadParts).toHaveBeenCalledTimes(1);
  expect(mockUploadParts).toHaveBeenCalledWith(
    expect.objectContaining({ uploadId: "up-v1", size: 9999, partBytes: 5000, missing: expect.arrayContaining([{ index: 1, url: "https://r2/p2" }]) }),
  );
  expect(commits()).toHaveLength(0);
  expect(job("v1").status).toBe("success");
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/v1.mov");
});

test("video: finished while the app was closed, so nothing is sent again", async () => {
  received["up-v1"] = true;
  mockFileExists = false; // the local copy may be gone by then
  enqueueUpload(ALBUM, video());
  await flush();
  expect(mockUploadParts).not.toHaveBeenCalled();
  expect(job("v1").status).toBe("success");
});

test("video: waits while the backend is still finishing it", async () => {
  action.mockResolvedValueOnce({ state: "finishing" }).mockResolvedValueOnce({ state: "finishing" });
  received["up-v1"] = true;
  enqueueUpload(ALBUM, video());
  await flush();
  expect(job("v1").status).toBe("uploading");
  await flush(6_000);
  expect(job("v1").status).toBe("success");
});

test("video: drops retry, and every part that gets through restores the attempt budget", async () => {
  let tries = 0;
  mockUploadParts.mockImplementation(async ({ uploadId, onPartDone }: { uploadId: string; onPartDone: () => void }) => {
    onPartDone();
    if (++tries <= 12) throw new Error("The network connection was lost.");
    received[uploadId] = true;
  });
  enqueueUpload(ALBUM, video());
  await flush(60_000);
  expect(tries).toBe(13);
  expect(job("v1")?.status ?? "removed").not.toBe("error");
});

test("video: parts that never reach the server count as a failure instead of looping", async () => {
  mockUploadParts.mockResolvedValue(undefined);
  enqueueUpload(ALBUM, video());
  await flush();
  expect(mockUploadParts).toHaveBeenCalledTimes(1);
  expect(job("v1")).toMatchObject({ status: "waiting", retryCount: 1 });
});

test("video: a job saved mid-upload by an older build starts over", async () => {
  stop();
  enqueueUpload(ALBUM, video());
  useMediaStore.getState().patchPendingUpload("v1", {
    stage: "upload",
    target: { kind: "stream", url: "https://old", uid: "old", expiresAt: Date.now() + 60_000 } as never,
  });
  stop = startUploadQueue(convex);
  await flush();
  expect(mockUploadParts).toHaveBeenCalledTimes(1);
  expect(job("v1").status).toBe("success");
});

test("video: one an older build already sent to Stream only gets its row", async () => {
  stop();
  enqueueUpload(ALBUM, video());
  const identifier = { type: "video" as const, videoUid: "old-uid", duration: 4200 };
  useMediaStore.getState().patchPendingUpload("v1", { stage: "commit", identifier });
  stop = startUploadQueue(convex);
  await flush();
  expect(mockUploadParts).not.toHaveBeenCalled();
  expect(commits()[0][1].identifier).toEqual(identifier);
});

test("video: progress is kept while waiting to retry and cleared once done", async () => {
  mockUploadParts.mockImplementationOnce(async ({ onSent, size }: { onSent: (n: number) => void; size: number }) => {
    onSent(size * 0.425);
    throw new Error("The network connection was lost.");
  });
  enqueueUpload(ALBUM, video());
  await flush(0);
  expect(getUploadProgress("v1")).toBe(42);
  await flush(5_000);
  expect(getUploadProgress("v1")).toBeUndefined();
});

test("a long video doesn't hold up photos, and several videos run together on iOS", async () => {
  let finishAll!: () => void;
  mockUploadParts.mockReturnValue(new Promise<void>((_, reject) => (finishAll = () => reject(new Error("over")))));
  for (const id of ["v1", "v2", "v3", "v4"]) enqueueUpload(ALBUM, video(id));
  enqueueUpload(ALBUM, image());
  await flush();
  expect(commits().map((c) => c[1].assetId)).toEqual(["a1"]);
  expect(mockUploadParts).toHaveBeenCalledTimes(3);
  stop();
  finishAll();
  await flush();
});

test("dismissing a failed video cleans up its parts, keeping those of other videos", async () => {
  for (const [id, status] of [["d1", "error"], ["d2", "uploading"]] as const) {
    stop();
    enqueueUpload(ALBUM, video(id));
    useMediaStore.getState().patchPendingUpload(id, { status, target: { kind: "parts", uploadId: `up-${id}` } });
  }
  dismissFailedUploads(["d1"]);
  expect(mockRemoveOtherParts.mock.lastCall![0]()).toEqual(["up-d2"]);
});

test("network drop during transfer: backs off, then retries the same signed URL", async () => {
  mockUpload.mockRejectedValueOnce(new Error("The network connection was lost."));
  enqueueUpload(ALBUM, image());
  await flush();

  expect(job("a1")).toMatchObject({ status: "waiting", stage: "upload", retryCount: 1 });
  expect(commits()).toHaveLength(0);

  await flush(1_000); // attempt 1 backoff = 2s * 0.5
  expect(job("a1").status).toBe("success");
  expect(prepareCalls()).toHaveLength(1); // target reused, not re-prepared
  expect(originalUploads()).toHaveLength(2);
});

test("rejected/expired upload URL (4xx): fetches a fresh target", async () => {
  mockUpload.mockResolvedValueOnce({ status: 403, body: "SignatureDoesNotMatch", headers: {} });
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "prepare" });

  await flush(1_000);
  expect(prepareCalls()).toHaveLength(2);
  expect(job("a1").status).toBe("success");
});

test("5xx from storage retries against the same URL", async () => {
  mockUpload.mockResolvedValueOnce({ status: 503, body: "", headers: {} });
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "upload" });

  await flush(1_000);
  expect(prepareCalls()).toHaveLength(1);
  expect(job("a1").status).toBe("success");
});

test("commit failure retries only the commit (no re-upload)", async () => {
  mutation.mockRejectedValueOnce(new Error("Connection lost while action was in flight"));
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "commit" });

  await flush(1_000);
  expect(originalUploads()).toHaveLength(1);
  expect(commits()).toHaveLength(2);
  expect(job("a1").status).toBe("success");
});

test("application errors (e.g. archived album) fail without auto-retry; manual retry works", async () => {
  action.mockRejectedValueOnce(new ConvexError("Album is archived"));
  enqueueUpload(ALBUM, image());
  await flush(60_000);

  expect(job("a1")).toMatchObject({ status: "error", error: "Album is archived" });
  expect(prepareCalls()).toHaveLength(1);

  retryFailedUploads();
  await flush();
  expect(job("a1").status).toBe("success");
});

test("missing local file is a permanent failure", async () => {
  mockFileExists = false;
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "error" });
  expect(mockUpload).not.toHaveBeenCalled();
});

test("offline: parks jobs, resumes immediately when connectivity returns", async () => {
  await flush(); // initial network state resolved
  setOnline(false);
  enqueueUpload(ALBUM, image());
  await flush();

  expect(job("a1")).toMatchObject({ status: "waiting", error: OFFLINE_REASON });
  expect(action).not.toHaveBeenCalled();

  setOnline(true);
  await flush();
  expect(job("a1").status).toBe("success");
});

test("gives up after the attempt budget and waits for a manual retry", async () => {
  mockUpload.mockRejectedValue(new Error("Network request failed"));
  enqueueUpload(ALBUM, image());
  await flush(10 * 60_000);

  expect(job("a1")).toMatchObject({ status: "error", retryCount: 8 });
});

test("jobs persisted before a restart resume from their checkpoint", async () => {
  stop();
  useMediaStore.setState({
    pendingUploads: {
      a1: {
        assetId: "a1",
        albumId: ALBUM,
        uri: "file:///cache/a1.jpg",
        filename: "a1",
        type: "image",
        width: 1080,
        height: 1920,
        timestamp: 1,
        status: "uploading",
        retryCount: 0,
        asset: image(),
        stage: "commit",
        identifier: { type: "image", imageId: "a1.jpg", width: 1080, height: 1920 },
      },
    },
  });
  stop = startUploadQueue(convex);
  await flush();

  expect(action).not.toHaveBeenCalled();
  expect(mockUpload).not.toHaveBeenCalled();
  expect(commits()).toHaveLength(1);
  expect(job("a1").status).toBe("success");
});

test("sends the exact size and the server's canonical Content-Type (part of the R2 signature)", async () => {
  enqueueUpload(ALBUM, { ...image(), mimeType: "image/jpg" });
  await flush();

  expect(action).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ incomingSize: 1234 }));
  expect(mockUpload).toHaveBeenCalledWith(
    "https://r2/a1",
    expect.objectContaining({ headers: { "Content-Type": "image/jpeg" } }),
  );
  // Status is server-decided; the client no longer sends it.
  expect(commits()[0][1]).not.toHaveProperty("status");
});

// ---------------------------------------------------------------------------
// Grid thumbnails (#11)
// ---------------------------------------------------------------------------

describe("thumbnail step", () => {
  test("generates a thumbnail, signs it for its exact size, PUTs it, and commits it", async () => {
    enqueueUpload(ALBUM, image());
    await flush();

    expect(mockGenerate).toHaveBeenCalledWith("file:///cache/a1.jpg");
    expect(thumbPrepareCalls()).toHaveLength(1);
    expect(thumbPrepareCalls()[0][1]).toEqual({ albumId: ALBUM, imageId: "a1.jpg", incomingSize: 321 });
    expect(thumbUploads()).toHaveLength(1);
    expect(thumbUploads()[0]).toEqual([
      "https://r2/thumb/a1.jpg",
      expect.objectContaining({ httpMethod: "PUT", headers: { "Content-Type": "image/jpeg" } }),
    ]);
    // Original first, then the thumbnail, then the commit.
    expect(isThumbUpload(mockUpload.mock.calls[0])).toBe(false);
    expect(commits()[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321, maxEdge: 1200 });
    expect(job("a1").status).toBe("success");
  });

  test("videos skip the thumbnail step", async () => {
    enqueueUpload(ALBUM, video());
    await flush();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(thumbPrepareCalls()).toHaveLength(0);
    expect(job("v1").status).toBe("success");
  });

  test("transient thumbnail failure resumes at the thumbnail step, reusing the file and signed URL", async () => {
    mockUpload
      .mockResolvedValueOnce({ status: 200, body: "", headers: {} }) // original
      .mockResolvedValueOnce({ status: 503, body: "", headers: {} }); // thumbnail
    enqueueUpload(ALBUM, image());
    await flush();

    expect(job("a1")).toMatchObject({ status: "waiting", stage: "thumbnail" });
    expect(job("a1").thumbnail).toMatchObject({ attempts: 1, size: 321 });
    expect(commits()).toHaveLength(0);

    await flush(1_000);
    expect(job("a1").status).toBe("success");
    expect(originalUploads()).toHaveLength(1); // never re-uploads the original
    expect(prepareCalls()).toHaveLength(1);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(thumbPrepareCalls()).toHaveLength(1);
    expect(thumbUploads()).toHaveLength(2);
    expect(commits()[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321, maxEdge: 1200 });
  });

  test("a refused thumbnail signature re-signs only the thumbnail", async () => {
    mockUpload
      .mockResolvedValueOnce({ status: 200, body: "", headers: {} })
      .mockResolvedValueOnce({ status: 403, body: "SignatureDoesNotMatch", headers: {} });
    enqueueUpload(ALBUM, image());
    await flush();
    expect(job("a1")).toMatchObject({ status: "waiting", stage: "thumbnail" });
    expect(job("a1").thumbnail?.target).toBeUndefined();

    await flush(1_000);
    expect(job("a1").status).toBe("success");
    expect(prepareCalls()).toHaveLength(1);
    expect(thumbPrepareCalls()).toHaveLength(2);
    expect(originalUploads()).toHaveLength(1);
  });

  test("a permanent thumbnail error (e.g. rejected by the backend) commits the original without a thumbnail", async () => {
    action.mockImplementation((_ref: unknown, args: { filename: string; imageId?: string }) =>
      args.imageId
        ? Promise.reject(new ConvexError("Image already committed"))
        : Promise.resolve({ uploadUrl: `https://r2/${args.filename}`, imageId: `${args.filename}.jpg`, contentType: "image/jpeg" }),
    );
    enqueueUpload(ALBUM, image());
    await flush();

    expect(job("a1").status).toBe("success");
    expect(commits()[0][1].thumbnail).toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1-thumb.jpg"); // generated file cleaned up
  });

  test("gives up on the thumbnail after its own attempt budget, keeping the original", async () => {
    mockGenerate.mockRejectedValue(new Error("Could not decode image"));
    enqueueUpload(ALBUM, image());
    await flush(60_000);

    expect(mockGenerate).toHaveBeenCalledTimes(3);
    expect(job("a1")).toBeUndefined(); // succeeded, then dropped after the success linger
    expect(originalUploads()).toHaveLength(1);
    expect(commits()).toHaveLength(1);
    expect(commits()[0][1].thumbnail).toBeUndefined();
  });

  const persistedAtThumbnail = (thumbnail: object) => ({
    a1: {
      assetId: "a1",
      albumId: ALBUM,
      uri: "file:///cache/a1.jpg",
      filename: "a1",
      type: "image" as const,
      width: 1080,
      height: 1920,
      timestamp: 1,
      status: "uploading" as const,
      retryCount: 1,
      asset: image(),
      stage: "thumbnail" as const,
      identifier: { type: "image" as const, imageId: "a1.jpg", width: 1080, height: 1920 },
      thumbnail,
    },
  });

  test("after a restart, reuses a still-present thumbnail file and unexpired signed URL", async () => {
    stop();
    useMediaStore.setState({
      pendingUploads: persistedAtThumbnail({
        uri: "file:///cache/a1-thumb.jpg",
        size: 321,
        target: { url: "https://r2/thumb/a1.jpg", thumbId: "a1-thumb.jpg", contentType: "image/jpeg", expiresAt: Date.now() + 60_000 },
      }),
    });
    stop = startUploadQueue(convex);
    await flush();

    expect(mockGenerate).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(originalUploads()).toHaveLength(0);
    expect(thumbUploads()).toHaveLength(1);
    expect(commits()[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
  });

  test("after a restart, regenerates a purged thumbnail and re-signs for its new size", async () => {
    mockMissingFiles.add("file:///cache/old-thumb.jpg");
    stop();
    useMediaStore.setState({
      pendingUploads: persistedAtThumbnail({
        uri: "file:///cache/old-thumb.jpg",
        size: 999,
        target: { url: "https://r2/thumb/a1.jpg?old", thumbId: "a1-thumb.jpg", contentType: "image/jpeg", expiresAt: Date.now() + 60_000 },
      }),
    });
    stop = startUploadQueue(convex);
    await flush();

    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(thumbPrepareCalls()).toHaveLength(1);
    expect(thumbPrepareCalls()[0][1]).toMatchObject({ imageId: "a1.jpg", incomingSize: 321 });
    expect(thumbUploads()[0][0]).toBe("https://r2/thumb/a1.jpg");
    expect(prepareCalls()).toHaveLength(0);
    expect(job("a1").status).toBe("success");
  });

  test("a job already past the thumbnail step commits without redoing it", async () => {
    stop();
    useMediaStore.setState({
      pendingUploads: {
        a1: {
          ...persistedAtThumbnail({ uploaded: { thumbId: "a1-thumb.jpg", size: 321 } }).a1,
          stage: "commit",
        },
      },
    });
    stop = startUploadQueue(convex);
    await flush();

    expect(mockGenerate).not.toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(commits()[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
  });
});

describe("stalled transfers", () => {
  /** Never settles, like a transfer iOS has parked; ignores the abort signal too. */
  const hang = () => new Promise(() => {});

  test("uploads use a foreground session", async () => {
    enqueueUpload(ALBUM, image());
    await flush();
    for (const call of mockUpload.mock.calls) expect(call[1]).toMatchObject({ sessionType: "foreground" });
  });

  test("no progress for 60s: cancels, reports and retries, without blocking the next job", async () => {
    mockUpload.mockImplementationOnce(hang);
    enqueueUpload(ALBUM, image("a1"));
    enqueueUpload(ALBUM, image("a2"));
    await flush(59_000);
    expect(job("a1")).toMatchObject({ status: "uploading", stage: "upload" });

    await flush(1_000);
    expect(mockUpload.mock.calls[0][1].signal.aborted).toBe(true);
    expect(job("a1")).toMatchObject({ status: "waiting", retryCount: 1 });
    expect(job("a2").status).toBe("success");
    expect(reports()).toEqual([
      expect.objectContaining({ stage: "upload", final: false, attempts: 1, error: expect.stringContaining("stalled") }),
    ]);

    await flush(1_000);
    expect(job("a1").status).toBe("success");
  });

  test("a slow transfer that keeps progressing isn't cancelled", async () => {
    let finish!: (r: object) => void;
    mockUpload.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    enqueueUpload(ALBUM, image());
    await flush();
    for (let i = 0; i < 4; i++) {
      await flush(50_000);
      mockUpload.mock.calls[0][1].onProgress({ bytesSent: i, totalBytes: 10 });
    }
    finish({ status: 200 });
    await flush();
    expect(job("a1").status).toBe("success");
  });

  test("a timer that fires late after a suspension starts over instead of cancelling", async () => {
    mockUpload.mockImplementationOnce(hang);
    enqueueUpload(ALBUM, image());
    await flush(1_000);
    jest.setSystemTime(Date.now() + 10 * 60_000); // suspended for 10 minutes
    await flush(59_000);
    expect(mockUpload.mock.calls[0][1].signal.aborted).toBe(false);
    await flush(60_000);
    expect(mockUpload.mock.calls[0][1].signal.aborted).toBe(true);
  });
});

describe("failure reports", () => {
  test("a permanent failure is reported once, with URLs stripped", async () => {
    action.mockRejectedValueOnce(new ConvexError("Can't read file:///var/mobile/IMG_1.PNG now"));
    enqueueUpload(ALBUM, image());
    await flush();
    expect(reports()).toEqual([
      expect.objectContaining({ albumId: ALBUM, stage: "prepare", final: true, error: "Can't read <url> now" }),
    ]);
  });

  test("giving up reports the first and last failure only", async () => {
    mockUpload.mockRejectedValue(new Error("boom"));
    enqueueUpload(ALBUM, image());
    await flush(10 * 60_000);
    expect(job("a1").status).toBe("error");
    expect(reports().map((r) => [r.final, r.attempts])).toEqual([[false, 1], [true, 8]]);
  });

  test("a failing report doesn't affect the upload", async () => {
    mockUpload.mockRejectedValueOnce(new Error("boom"));
    mutation.mockRejectedValueOnce(new Error("Could not find public function"));
    enqueueUpload(ALBUM, image());
    await flush(1_000);
    expect(job("a1").status).toBe("success");
  });
});
