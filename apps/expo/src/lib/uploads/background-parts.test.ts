/** Background parts against a fake OS transfer service. */
type Handlers = { progress?: (e: object) => void; done?: (e: object) => void; error?: (e: object) => void };
type FakeTask = { id: string; state: string; url?: string; source?: string; handlers: Handlers; stop: jest.Mock };
const mockTasks = new Map<string, FakeTask>();
let mockExisting: FakeTask[] = [];
const mockComplete = jest.fn();
function mockMakeTask(id: string, state = "PENDING", extra: object = {}): FakeTask {
    const task: Record<string, unknown> = { id, state, handlers: {}, stop: jest.fn(async () => {}), start: jest.fn(), ...extra };
    for (const event of ["progress", "done", "error"] as const) {
        task[event] = (handler: never) => {
            (task.handlers as Handlers)[event] = handler;
            return task;
        };
    }
    return task as never;
}
jest.mock("@kesha-antonov/react-native-background-downloader", () => ({
    setConfig: jest.fn(),
    completeHandler: (id: string) => mockComplete(id),
    getExistingUploadTasks: async () => mockExisting,
    createUploadTask: ({ id, ...rest }: { id: string }) => {
        const task = mockMakeTask(id, "PENDING", rest);
        mockTasks.set(id, task);
        return task;
    },
}));

/** Part files: path → the bytes copied into them. */
const mockFiles = new Map<string, number[]>();
let mockSource: number[];
let mockFreeSpace: number;
jest.mock("expo-file-system", () => {
    class File {
        uri: string;
        constructor(...parts: (string | { uri: string })[]) {
            this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
        }
        get name() { return this.uri.split("/").pop(); }
        get exists() { return mockFiles.has(this.uri); }
        create() { mockFiles.set(this.uri, []); }
        delete() { mockFiles.delete(this.uri); }
        open() {
            const { uri } = this;
            return {
                offset: 0,
                readBytes(n: number) { return mockSource.slice(this.offset, this.offset + n); },
                writeBytes: (bytes: number[]) => { mockFiles.get(uri)!.push(...bytes); },
                close: () => {},
            };
        }
    }
    class Directory {
        uri: string;
        exists = true;
        constructor(...parts: string[]) { this.uri = parts.join("/"); }
        create() {}
        list() { return [...mockFiles.keys()].map((uri) => new File(uri)); }
    }
    return {
        File,
        Directory,
        FileMode: { ReadOnly: "r", WriteOnly: "w" },
        UploadType: { BINARY_CONTENT: 0 },
        Paths: { document: "docs", get availableDiskSpace() { return mockFreeSpace; } },
    };
});

import { File } from "expo-file-system";
import { AppState, Platform } from "react-native";
import { removeOtherParts, uploadParts } from "./background-parts";

const URLS = ["https://r2/1", "https://r2/2", "https://r2/3"];
const flush = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const task = (index: number) => mockTasks.get(`up-${index}`)!;
const succeed = (index: number) => task(index).handlers.done!({ bytesTotal: 1 });

describe("uploadParts", () => {
    const onSent = jest.fn();
    const onPartDone = jest.fn();
    const sendDirectly = jest.fn();
    const run = (indexes = [0, 1, 2]) => {
        const outcome = { state: "pending" as "pending" | "sent" | Error };
        uploadParts({
            uploadId: "up",
            file: new File("video.mov"),
            size: 25,
            partBytes: 10,
            missing: indexes.map((index) => ({ index, url: URLS[index] })),
            onSent,
            onPartDone,
            sendDirectly,
        }).then(() => (outcome.state = "sent"), (error) => (outcome.state = error));
        return outcome;
    };

    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(console, "warn").mockImplementation(() => {});
        Platform.OS = "ios";
        AppState.currentState = "active";
        mockSource = Array.from({ length: 25 }, (_, i) => i);
        mockFreeSpace = 1e12;
        mockFiles.clear();
        mockTasks.clear();
        mockExisting = [];
        [onSent, onPartDone, sendDirectly, mockComplete].forEach((mock) => mock.mockReset());
        sendDirectly.mockResolvedValue({ status: 200 });
    });
    afterEach(() => {
        Platform.OS = "ios";
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it("iOS: hands over every part up front, with the right bytes, and finishes in any order", async () => {
        const outcome = run();
        await flush(10);
        expect([...mockTasks.values()].map((t) => t.url)).toEqual(URLS);
        expect(mockFiles.get("docs/upload-parts/up-1.part") ?? [...mockFiles.values()][1]).toEqual(mockSource.slice(10, 20));
        expect([...mockFiles.values()][2]).toEqual([20, 21, 22, 23, 24]);

        succeed(2);
        succeed(0);
        await flush();
        expect(outcome.state).toBe("pending");
        succeed(1);
        await flush();
        expect(outcome.state).toBe("sent");
        expect(onSent).toHaveBeenLastCalledWith(25);
        expect(mockFiles.size).toBe(0);
        expect(mockComplete).toHaveBeenCalledTimes(3);
    });

    it("Android: sends one part at a time, copying each only when it's its turn", async () => {
        Platform.OS = "android";
        const outcome = run();
        await flush(10);
        expect(mockTasks.size).toBe(1);
        expect(mockFiles.size).toBe(1);
        for (const index of [0, 1, 2]) {
            succeed(index);
            await flush(10);
        }
        expect(outcome.state).toBe("sent");
    });

    it("iOS with little free space sends one at a time too", async () => {
        mockFreeSpace = 1000;
        run();
        await flush(10);
        expect(mockTasks.size).toBe(1);
    });

    it("counts parts the server already has as sent", async () => {
        run([2]);
        await flush(10);
        expect(onSent).toHaveBeenCalledWith(20);
        task(2).handlers.progress!({ bytesUploaded: 3 });
        expect(onSent).toHaveBeenLastCalledWith(23);
    });

    it("one failed part doesn't stop the others", async () => {
        const outcome = run();
        await flush(10);
        task(0).handlers.error!({ error: "HTTP 500", errorCode: 500 });
        await flush();
        expect(outcome.state).toBe("pending");
        succeed(1);
        succeed(2);
        await flush();
        expect(outcome.state).toEqual(new Error("HTTP 500 (500)"));
        expect(onPartDone).toHaveBeenCalledTimes(2);
    });

    it("after the app was closed: picks up parts still being sent, and doesn't resend finished ones", async () => {
        const running = mockMakeTask("up-0", "UPLOADING");
        const finished = mockMakeTask("up-1", "DONE");
        mockExisting = [running, finished];
        const outcome = run();
        await flush(10);
        expect([...mockTasks.keys()]).toEqual(["up-2"]);
        expect(finished.stop).toHaveBeenCalled();
        running.handlers.done!({ bytesTotal: 10 });
        succeed(2);
        await flush();
        expect(outcome.state).toBe("sent");
    });

    it("sends the rest directly if the OS doesn't move anything while the app is open", async () => {
        const outcome = run();
        await flush(10);
        succeed(0);
        await flush(120_000);
        expect(task(1).stop).toHaveBeenCalled();
        expect(sendDirectly.mock.calls.map(([, url]) => url)).toEqual([URLS[1], URLS[2]]);
        expect(outcome.state).toBe("sent");
    });

    it("leaves the OS alone while the app is in the background, or while bytes move", async () => {
        run();
        await flush(10);
        AppState.currentState = "background";
        await flush(600_000);
        expect(sendDirectly).not.toHaveBeenCalled();
        AppState.currentState = "active";
        for (let i = 0; i < 10; i++) {
            await flush(60_000);
            task(0).handlers.progress!({ bytesUploaded: i });
        }
        expect(sendDirectly).not.toHaveBeenCalled();
    });

    it("cleans up only parts that belong to no queued video", async () => {
        const old = mockMakeTask("gone-0", "UPLOADING");
        const kept = mockMakeTask("up-0", "UPLOADING");
        mockExisting = [old, kept];
        mockFiles.set("x/gone-0.part", []);
        mockFiles.set("x/up-0.part", []);
        await removeOtherParts(() => ["up"]);
        expect(old.stop).toHaveBeenCalled();
        expect(kept.stop).not.toHaveBeenCalled();
        expect([...mockFiles.keys()]).toEqual(["x/up-0.part"]);
    });
});
