import { clampTranslate, contentPointAt, translateToHold } from "./zoom-transform";

const SIZE = 300;
/** Where a content point lands on screen, from the container's leading edge. */
const screenPosition = (point: number, translate: number, scale: number) =>
    SIZE / 2 + translate + point * scale;

describe("zooming about a touch point", () => {
    it.each([0, 40, 150, 260, 300])("keeps the content under a touch at %d in place from 1x", (touch) => {
        const point = contentPointAt(touch, 0, 1, SIZE);
        const translate = translateToHold(point, touch, 2, SIZE);
        expect(screenPosition(point, translate, 2)).toBeCloseTo(touch);
    });

    it("keeps the content in place when already zoomed and panned", () => {
        const point = contentPointAt(200, 60, 2, SIZE);
        const translate = translateToHold(point, 200, 3, SIZE);
        expect(screenPosition(point, translate, 3)).toBeCloseTo(200);
    });

    it("follows the fingers when the focal point moves", () => {
        const point = contentPointAt(150, 0, 2, SIZE);
        expect(translateToHold(point, 180, 2, SIZE)).toBeCloseTo(30);
    });

    it("never pulls the content's edge inside the container when zooming out", () => {
        // Panned fully to the leading edge at 3x, then zoomed out about the far side.
        const point = contentPointAt(300, 300, 3, SIZE);
        expect(translateToHold(point, 300, 1.5, SIZE)).toBe(75);
    });
});

describe("clampTranslate", () => {
    it("limits panning to the content's edges", () => {
        expect(clampTranslate(500, 2, SIZE)).toBe(150);
        expect(clampTranslate(-500, 2, SIZE)).toBe(-150);
        expect(clampTranslate(20, 2, SIZE)).toBe(20);
    });

    it("centres content that isn't zoomed in", () => {
        expect(clampTranslate(50, 1, SIZE)).toBeCloseTo(0);
        expect(clampTranslate(50, 0.5, SIZE)).toBeCloseTo(0);
    });
});
