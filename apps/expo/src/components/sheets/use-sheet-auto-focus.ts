import { useEffect, type RefObject } from "react";
import { Keyboard, Platform, type TextInput } from "react-native";

/** Roughly Material's sheet opening animation. */
const SHEET_OPEN_MS = 300;
/** How long the keyboard gets to appear before the one retry. */
const RETRY_MS = 600;

/**
 * Focuses a sheet's input as the sheet opens; returns the `autoFocus` to give it.
 *
 * iOS uses `autoFocus` itself. On Android that runs before the sheet's window can
 * take the keyboard, leaving the input focused with no keyboard, so focus once the
 * sheet is up, and once more if a slow device wasn't ready.
 */
export function useSheetAutoFocus(input: RefObject<TextInput | null>, enabled: boolean): boolean {
    useEffect(() => {
        if (!enabled || Platform.OS !== "android") return;
        let timer = setTimeout(() => {
            input.current?.focus();
            timer = setTimeout(() => {
                // Still focused but no keyboard: focus() is a no-op on a focused input, so blur first.
                if (Keyboard.isVisible() || !input.current?.isFocused()) return;
                input.current.blur();
                input.current.focus();
            }, RETRY_MS);
        }, SHEET_OPEN_MS);
        return () => clearTimeout(timer);
    }, [input, enabled]);

    return enabled && Platform.OS !== "android";
}
