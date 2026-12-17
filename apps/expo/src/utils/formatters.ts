export function formatAlbumDate(creationTime: number): string {
    const date = new Date(creationTime);
    const currentYear = new Date().getFullYear();
    const dateYear = date.getFullYear();
    const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' };

    if (dateYear !== currentYear) {
        options.year = 'numeric';
    }

    return date.toLocaleDateString('en-US', options);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Compact "time ago" for album activity: "Just now", "5m ago", "3h ago",
 * "Yesterday", "4d ago", then a calendar date once it's over a week old.
 */
export function formatRelativeTime(timestamp: number, now: number = Date.now()): string {
    const elapsed = Math.max(0, now - timestamp);

    if (elapsed < MINUTE) return "Just now";
    if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
    if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const daysAgo = Math.ceil((startOfToday.getTime() - timestamp) / DAY);

    if (daysAgo <= 1) return "Yesterday";
    if (daysAgo < 7) return `${daysAgo}d ago`;
    return formatAlbumDate(timestamp);
}

export function formatVideoDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * When a photo or video was taken, for the media viewer: the time of day if it
 * was today ("3:42 PM"), otherwise the date ("December 12", with the year when
 * it isn't this year).
 */
export function formatMediaTimestamp(timestamp: number, now: number = Date.now()): string {
    const date = new Date(timestamp);
    const today = new Date(now);
    const sameDay =
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate();
    if (sameDay) return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' };
    if (date.getFullYear() !== today.getFullYear()) options.year = 'numeric';
    return date.toLocaleDateString('en-US', options);
}
