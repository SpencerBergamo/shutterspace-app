import { formatMediaTimestamp, formatRelativeTime } from "./formatters";

describe("formatRelativeTime", () => {
    // Local noon on a Wednesday, so day math doesn't straddle midnight.
    const now = new Date(2026, 5, 17, 12, 0, 0).getTime();
    const minutes = (n: number) => now - n * 60_000;
    const hours = (n: number) => minutes(n * 60);

    it.each([
        [now, "Just now"],
        [now + 5_000, "Just now"],
        [minutes(0.5), "Just now"],
        [minutes(5), "5m ago"],
        [minutes(59), "59m ago"],
        [hours(1), "1h ago"],
        [hours(23), "23h ago"],
        [hours(25), "Yesterday"],
        [hours(24 * 3), "3d ago"],
        [hours(24 * 6), "6d ago"],
    ])("%p → %s", (timestamp, expected) => {
        expect(formatRelativeTime(timestamp, now)).toBe(expected);
    });

    it("falls back to a calendar date after a week", () => {
        const result = formatRelativeTime(hours(24 * 10), now);
        expect(result).toMatch(/June 7/);
    });
});

describe("formatMediaTimestamp", () => {
    const now = new Date(2026, 11, 17, 18, 0, 0).getTime();

    it("shows the time of day for today", () => {
        expect(formatMediaTimestamp(new Date(2026, 11, 17, 15, 42).getTime(), now)).toBe("3:42 PM");
        expect(formatMediaTimestamp(new Date(2026, 11, 17, 0, 5).getTime(), now)).toBe("12:05 AM");
    });

    it("shows the date for earlier days this year", () => {
        expect(formatMediaTimestamp(new Date(2026, 11, 16, 23, 59).getTime(), now)).toBe("December 16");
    });

    it("adds the year for other years", () => {
        expect(formatMediaTimestamp(new Date(2025, 6, 4, 12, 0).getTime(), now)).toBe("July 4, 2025");
    });
});
