import {
  materialSymbolMap,
  TOOLBAR_ICON_NAMES,
} from "@/src/components/PlatformIcon/platform-icon.types";
import { renderHook, waitFor } from "@testing-library/react-native";

const mockDisk = new Set<string>();
const mockDraw = jest.fn();

jest.mock("expo-symbols", () => ({
  unstable_getMaterialSymbolSourceAsync: (...args: unknown[]) =>
    mockDraw(...args),
}));

jest.mock("expo-file-system", () => {
  const join = (parts: (string | { uri: string })[]) =>
    parts.map((part) => (typeof part === "string" ? part : part.uri)).join("/");
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    async move(to: File) {
      mockDisk.delete(this.uri);
      mockDisk.add(to.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: "file:///documents" } } };
});

/** A fresh copy of the module, as after an app launch or a hot reload. */
function load(): typeof import("./toolbar-icon") {
  let loaded: typeof import("./toolbar-icon");
  // Keep one React, so hooks work in the reloaded module.
  const react = jest.requireActual("react");
  jest.isolateModules(() => {
    jest.doMock("react", () => react);
    jest.doMock("react-native", () => ({
      Platform: { OS: "android" },
      PixelRatio: { get: () => 3 },
    }));
    loaded = require("./toolbar-icon");
  });
  return loaded!;
}

const uriOf = (icon: unknown) => (icon as { uri: string }).uri;

beforeEach(() => {
  mockDisk.clear();
  mockDraw.mockReset();
  mockDraw.mockImplementation(async (symbol: string) => {
    const uri = `file:///cache/${symbol}.png`;
    mockDisk.add(uri);
    return { uri };
  });
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("Android toolbar icons", () => {
  it("draws icons into documents, then reuses them on the next launch", async () => {
    const first = load();
    const { result } = await renderHook(() => first.useToolbarIconsReady());
    await waitFor(() => expect(result.current).toBe(true));

    const uri = uriOf(first.toolbarIcon("albumAdd"));
    expect(uri).toBe("file:///documents/toolbar-icons-v1/photo_album@3x.png");
    expect(mockDisk.has(uri)).toBe(true);
    expect([...mockDisk].some((file) => file.startsWith("file:///cache"))).toBe(
      false,
    );

    mockDraw.mockClear();
    const second = load();
    const relaunch = await renderHook(() => second.useToolbarIconsReady());
    expect(relaunch.result.current).toBe(true);
    expect(mockDraw).not.toHaveBeenCalled();
  });

  it("draws toolbar icons, not ones only screens use", async () => {
    const icons = load();
    const { result } = await renderHook(() => icons.useToolbarIconsReady());
    await waitFor(() => expect(result.current).toBe(true));

    const drawn = mockDraw.mock.calls.map(([symbol]) => symbol);
    expect(drawn).toContain(materialSymbolMap.filter);
    expect(drawn).not.toContain(materialSymbolMap.flash);
    expect(drawn).toHaveLength(TOOLBAR_ICON_NAMES.length);
  });

  it("redraws only what is missing", async () => {
    const first = load();
    const { result } = await renderHook(() => first.useToolbarIconsReady());
    await waitFor(() => expect(result.current).toBe(true));
    const uri = uriOf(first.toolbarIcon("inbox"));
    mockDisk.delete(uri);
    mockDraw.mockClear();

    const second = load();
    const relaunch = await renderHook(() => second.useToolbarIconsReady());
    await waitFor(() => expect(relaunch.result.current).toBe(true));
    expect(mockDraw).toHaveBeenCalledTimes(1);
    expect(mockDisk.has(uri)).toBe(true);
  });

  it("retries a failed draw", async () => {
    mockDraw.mockRejectedValueOnce(new Error("font not loaded"));
    const icons = load();
    const { result } = await renderHook(() => icons.useToolbarIconsReady());
    await waitFor(() => expect(result.current).toBe(true));
    expect(mockDisk.has(uriOf(icons.toolbarIcon("add")))).toBe(true);
  });

  it("still opens the app when nothing can be drawn", async () => {
    mockDraw.mockRejectedValue(new Error("font not loaded"));
    const icons = load();
    const { result } = await renderHook(() => icons.useToolbarIconsReady());
    await waitFor(() => expect(result.current).toBe(true));
  });
});
