import { act } from "@testing-library/react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

import { useAlbumPreferences } from "./useAlbumPreferences";

describe("useAlbumPreferences", () => {
    beforeEach(() => {
        useAlbumPreferences.setState({ layout: "grid3", views: {} });
    });

    it("keeps a filter per album", () => {
        act(() => useAlbumPreferences.getState().setView("a1", "mine"));
        expect(useAlbumPreferences.getState().views).toEqual({ a1: "mine" });
        expect(useAlbumPreferences.getState().views.a2).toBeUndefined();
    });

    it("persists only the layout", () => {
        const options = useAlbumPreferences.persist.getOptions();
        const persisted = options.partialize!({ ...useAlbumPreferences.getState(), layout: "grid4", views: { a1: "oldest" } });
        expect(persisted).toEqual({ layout: "grid4" });
    });

    it("ignores a stored layout this build doesn't know", () => {
        const options = useAlbumPreferences.persist.getOptions();
        const current = useAlbumPreferences.getState();
        expect(options.merge!({ layout: "list" }, current).layout).toBe("grid3");
        expect(options.merge!({ layout: "grid4" }, current).layout).toBe("grid4");
    });
});
