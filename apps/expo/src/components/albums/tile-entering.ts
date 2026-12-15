import { ReduceMotion, withDelay, withSpring, withTiming } from "react-native-reanimated";

const STAGGER_MS = 35;
const MAX_DELAY_MS = 280;

/**
 * Entrance for an album tile after the layout changes. `wave` is the tile's
 * row + column, so tiles ripple in diagonally from the top-left. Grid tiles
 * scale up into place; list rows slide in from the left. Honors the system
 * Reduce Motion setting.
 */
export function tileEntering(wave: number, isGrid: boolean) {
    const delay = Math.min(wave * STAGGER_MS, MAX_DELAY_MS);
    const fromScale = isGrid ? 0.88 : 0.97;
    const fromX = isGrid ? 0 : -18;
    const fromY = isGrid ? 14 : 0;

    return () => {
        "worklet";
        const spring = { damping: 18, stiffness: 200, mass: 0.8, reduceMotion: ReduceMotion.System };
        return {
            initialValues: {
                opacity: 0,
                transform: [{ translateX: fromX }, { translateY: fromY }, { scale: fromScale }],
            },
            animations: {
                opacity: withDelay(
                    delay,
                    withTiming(1, { duration: 220, reduceMotion: ReduceMotion.System }),
                    ReduceMotion.System,
                ),
                transform: [
                    { translateX: withDelay(delay, withSpring(0, spring), ReduceMotion.System) },
                    { translateY: withDelay(delay, withSpring(0, spring), ReduceMotion.System) },
                    { scale: withDelay(delay, withSpring(1, spring), ReduceMotion.System) },
                ],
            },
        };
    };
}
