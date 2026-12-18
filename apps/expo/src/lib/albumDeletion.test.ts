import {
    daysUntilDeletion,
    deletionCountdownLabel,
    formatDeletionDate,
    isAlbumPendingDeletion,
} from "./albumDeletion";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 18, 12);

describe("isAlbumPendingDeletion", () => {
    it("is true for trashed albums, including legacy isDeleted ones", () => {
        expect(isAlbumPendingDeletion({ status: "trashed" })).toBe(true);
        expect(isAlbumPendingDeletion({ isDeleted: true })).toBe(true);
    });

    it("is false for active and archived albums", () => {
        expect(isAlbumPendingDeletion({ status: "active" })).toBe(false);
        expect(isAlbumPendingDeletion({ status: "archived" })).toBe(false);
    });
});

describe("daysUntilDeletion", () => {
    it("rounds partial days up", () => {
        expect(daysUntilDeletion({ status: "trashed", deletionScheduledAt: NOW + 29.5 * DAY }, NOW)).toBe(30);
    });

    it("never goes below one, even when the purge is overdue", () => {
        expect(daysUntilDeletion({ status: "trashed", deletionScheduledAt: NOW - DAY }, NOW)).toBe(1);
    });

    it("is null when the album isn't trashed or has no date", () => {
        expect(daysUntilDeletion({ status: "active", deletionScheduledAt: NOW + DAY }, NOW)).toBeNull();
        expect(daysUntilDeletion({ status: "trashed" }, NOW)).toBeNull();
    });
});

describe("deletionCountdownLabel", () => {
    it("counts down in days", () => {
        expect(deletionCountdownLabel({ status: "trashed", deletionScheduledAt: NOW + 12 * DAY }, NOW)).toBe("Deletes in 12 days");
        expect(deletionCountdownLabel({ status: "trashed", deletionScheduledAt: NOW + 3_600_000 }, NOW)).toBe("Deletes tomorrow");
    });

    it("falls back when there's no date", () => {
        expect(deletionCountdownLabel({ status: "trashed" }, NOW)).toBe("Deleting soon");
    });
});

describe("formatDeletionDate", () => {
    it("is null for albums that aren't scheduled", () => {
        expect(formatDeletionDate({ status: "active" }, NOW)).toBeNull();
    });

    it("adds the year only when it differs", () => {
        const sameYear = formatDeletionDate({ status: "trashed", deletionScheduledAt: Date.UTC(2026, 11, 20, 12) }, NOW);
        const nextYear = formatDeletionDate({ status: "trashed", deletionScheduledAt: Date.UTC(2027, 0, 17, 12) }, NOW);
        expect(sameYear).not.toMatch(/2026/);
        expect(nextYear).toMatch(/2027/);
    });
});
