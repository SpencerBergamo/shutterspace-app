import { ConvexError } from "convex/values";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// --- expo-file-system: a fake File whose `upload` is scripted per test -------------------
const mockUpload = jest.fn();
const mockDelete = jest.fn();
let mockFileExists = true;
jest.mock("expo-file-system", () => ({
  UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    get exists() {
      return mockFileExists;
    },
    upload: (...args: unknown[]) => mockUpload(...args),
    delete: () => mockDelete(uri),
  })),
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
  action.mockReset().mockImplementation((_ref: unknown, args: { filename: string }) =>
    Promise.resolve(
      !("contentType" in args)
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

  expect(action).toHaveBeenCalledTimes(1);
  expect(mockUpload).toHaveBeenCalledWith(
    "https://r2/a1",
    expect.objectContaining({ httpMethod: "PUT", headers: { "Content-Type": "image/jpeg" } }),
  );
  expect(mutation).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      assetId: "a1",
      identifier: { type: "image", imageId: "a1.jpg", width: 1080, height: 1920 },
    }),
  );
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1.jpg");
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
  expect(action).toHaveBeenCalledTimes(1); // target reused, not re-prepared
  expect(mockUpload).toHaveBeenCalledTimes(2);
});

test("rejected/expired upload URL (4xx): fetches a fresh target", async () => {
  mockUpload.mockResolvedValueOnce({ status: 403, body: "SignatureDoesNotMatch", headers: {} });
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "prepare" });

  await flush(1_000);
  expect(action).toHaveBeenCalledTimes(2);
  expect(job("a1").status).toBe("success");
});

test("5xx from storage retries against the same URL", async () => {
  mockUpload.mockResolvedValueOnce({ status: 503, body: "", headers: {} });
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "upload" });

  await flush(1_000);
  expect(action).toHaveBeenCalledTimes(1);
  expect(job("a1").status).toBe("success");
});

test("commit failure retries only the commit (no re-upload)", async () => {
  mutation.mockRejectedValueOnce(new Error("Connection lost while action was in flight"));
  enqueueUpload(ALBUM, image());
  await flush();
  expect(job("a1")).toMatchObject({ status: "waiting", stage: "commit" });

  await flush(1_000);
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mutation).toHaveBeenCalledTimes(2);
  expect(job("a1").status).toBe("success");
});

test("application errors (e.g. archived album) fail without auto-retry; manual retry works", async () => {
  action.mockRejectedValueOnce(new ConvexError("Album is archived"));
  enqueueUpload(ALBUM, image());
  await flush(60_000);

  expect(job("a1")).toMatchObject({ status: "error", error: "Album is archived" });
  expect(action).toHaveBeenCalledTimes(1);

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
