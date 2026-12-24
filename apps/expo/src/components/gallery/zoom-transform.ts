/**
 * Zoom math for the media viewer. Content is scaled about the centre of its container and
 * then translated, so on each axis: `screen = translate + scale * content`, with every
 * position measured from the container's centre.
 */

/** Keeps the scaled content covering its container; centred when it isn't zoomed in. */
export function clampTranslate(translate: number, scale: number, size: number): number {
    "worklet";
    const max = Math.max(0, (size * (scale - 1)) / 2);
    return Math.min(max, Math.max(-max, translate));
}

/** The content position (from centre) currently under `touch` (from the container's leading edge). */
export function contentPointAt(touch: number, translate: number, scale: number, size: number): number {
    "worklet";
    return (touch - size / 2 - translate) / scale;
}

/** The translation that puts `contentPoint` under `touch` at `scale`, within the pan limits. */
export function translateToHold(contentPoint: number, touch: number, scale: number, size: number): number {
    "worklet";
    return clampTranslate(touch - size / 2 - contentPoint * scale, scale, size);
}
