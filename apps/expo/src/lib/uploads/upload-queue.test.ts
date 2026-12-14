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
  generateThumbnail: (...args: unknown[]) => mockGenerate(...args),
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
import { OFFLINE_REASON, enqueueUpload, retryFailedUploads, startUploadQueue } from "./upload-queue";

/** `r2.prepareThumbnailUpload` calls carry `imageId`; the original/video prepares don't. */
const isThumbPrepare = (call: unknown[]) => "imageId" in (call[1] as object);
const prepareCalls = () => action.mock.calls.filter((c) => !isThumbPrepare(c));
const thumbPrepareCalls = () => action.mock.calls.filter(isThumbPrepare);
const isThumbUpload = (call: unknown[]) => String(call[0]).includes("/thumb/");
const originalUploads = () => mockUpload.mock.calls.filter((c) => !isThumbUpload(c));
const thumbUploads = () => mockUpload.mock.calls.filter(isThumbUpload);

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

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Math, "random").mockReturnValue(0); // deterministic backoff: exp / 2
  jest.spyOn(console, "warn").mockImplementation(() => {});
  useMediaStore.setState({ pendingUploads: {} });
  mockUpload.mockReset().mockResolvedValue({ status: 200, body: "", headers: {} });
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
        ? { uploadURL: `https://upload.stream/${args.filename}`, uid: `uid-${args.filename}` }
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
      thumbnail: { thumbId: "a1-thumb.jpg", size: 321 },
    }),
  );
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1.jpg");
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1-thumb.jpg");
  expect(job("a1").status).toBe("success");

  await flush(3_000);
  expect(job("a1")).toBeUndefined();
});

test("video: multipart POST to Stream, commits with the Stream uid", async () => {
  enqueueUpload(ALBUM, video());
  await flush();

  expect(mockUpload).toHaveBeenCalledWith(
    "https://upload.stream/v1",
    expect.objectContaining({ httpMethod: "POST", fieldName: "file", mimeType: "video/quicktime" }),
  );
  expect(mutation).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      identifier: expect.objectContaining({ type: "video", videoUid: "uid-v1", duration: 4200 }),
    }),
  );
});

test("network drop during transfer: backs off, then retries the same signed URL", async () => {
  mockUpload.mockRejectedValueOnce(new Error("The network connection was lost."));
  enqueueUpload(ALBUM, image());
  await flush();

  expect(job("a1")).toMatchObject({ status: "waiting", stage: "upload", retryCount: 1 });
  expect(mutation).not.toHaveBeenCalled();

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
  expect(mutation).toHaveBeenCalledTimes(2);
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
  expect(mutation).toHaveBeenCalledTimes(1);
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
  expect(mutation.mock.calls[0][1]).not.toHaveProperty("status");
});

// ---------------------------------------------------------------------------
// Grid thumbnails (#11)
// ---------------------------------------------------------------------------

describe("thumbnail step", () => {
  test("generates a thumbnail, signs it for its exact size, PUTs it, and commits it", async () => {
    enqueueUpload(ALBUM, image());
    await flush();

    expect(mockGenerate).toHaveBeenCalledWith("file:///cache/a1.jpg", 1080, 1920);
    expect(thumbPrepareCalls()).toHaveLength(1);
    expect(thumbPrepareCalls()[0][1]).toEqual({ albumId: ALBUM, imageId: "a1.jpg", incomingSize: 321 });
    expect(thumbUploads()).toHaveLength(1);
    expect(thumbUploads()[0]).toEqual([
      "https://r2/thumb/a1.jpg",
      expect.objectContaining({ httpMethod: "PUT", headers: { "Content-Type": "image/jpeg" } }),
    ]);
    // Original first, then the thumbnail, then the commit.
    expect(isThumbUpload(mockUpload.mock.calls[0])).toBe(false);
    expect(mutation.mock.calls[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
    expect(job("a1").status).toBe("success");
  });

  test("videos skip the thumbnail step", async () => {
    enqueueUpload(ALBUM, video());
    await flush();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(thumbPrepareCalls()).toHaveLength(0);
    expect(mutation.mock.calls[0][1].thumbnail).toBeUndefined();
  });

  test("transient thumbnail failure resumes at the thumbnail step, reusing the file and signed URL", async () => {
    mockUpload
      .mockResolvedValueOnce({ status: 200, body: "", headers: {} }) // original
      .mockResolvedValueOnce({ status: 503, body: "", headers: {} }); // thumbnail
    enqueueUpload(ALBUM, image());
    await flush();

    expect(job("a1")).toMatchObject({ status: "waiting", stage: "thumbnail" });
    expect(job("a1").thumbnail).toMatchObject({ attempts: 1, size: 321 });
    expect(mutation).not.toHaveBeenCalled();

    await flush(1_000);
    expect(job("a1").status).toBe("success");
    expect(originalUploads()).toHaveLength(1); // never re-uploads the original
    expect(prepareCalls()).toHaveLength(1);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(thumbPrepareCalls()).toHaveLength(1);
    expect(thumbUploads()).toHaveLength(2);
    expect(mutation.mock.calls[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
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

  test("a permanent thumbnail error (e.g. quota) commits the original without a thumbnail", async () => {
    action.mockImplementation((_ref: unknown, args: { filename: string; imageId?: string }) =>
      args.imageId
        ? Promise.reject(new ConvexError("Storage limit reached"))
        : Promise.resolve({ uploadUrl: `https://r2/${args.filename}`, imageId: `${args.filename}.jpg`, contentType: "image/jpeg" }),
    );
    enqueueUpload(ALBUM, image());
    await flush();

    expect(job("a1").status).toBe("success");
    expect(mutation.mock.calls[0][1].thumbnail).toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1-thumb.jpg"); // generated file cleaned up
  });

  test("gives up on the thumbnail after its own attempt budget, keeping the original", async () => {
    mockGenerate.mockRejectedValue(new Error("Could not decode image"));
    enqueueUpload(ALBUM, image());
    await flush(60_000);

    expect(mockGenerate).toHaveBeenCalledTimes(3);
    expect(job("a1")).toBeUndefined(); // succeeded, then dropped after the success linger
    expect(originalUploads()).toHaveLength(1);
    expect(mutation).toHaveBeenCalledTimes(1);
    expect(mutation.mock.calls[0][1].thumbnail).toBeUndefined();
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
    expect(mutation.mock.calls[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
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
    expect(mutation.mock.calls[0][1].thumbnail).toEqual({ thumbId: "a1-thumb.jpg", size: 321 });
  });
});
