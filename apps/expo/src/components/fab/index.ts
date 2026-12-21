/**
 * A floating action button for a screen's main action. `fab.ios.tsx` draws a
 * SwiftUI glass circle, `fab.android.tsx` a Material FAB; `fab.tsx` is the web
 * stub and the file TypeScript checks call sites against.
 */
export { Fab } from "./fab";
export type { FabProps } from "./fab.types";
export { useFabClearance } from "./use-fab-clearance";
