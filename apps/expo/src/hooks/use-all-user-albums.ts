import { api } from "@shutterspace/backend/convex/_generated/api";
import { useQuery } from "convex/react";

/**
 * Every album the user hosts or is an active member of, in one live query.
 *
 * The home screen sorts and searches client-side, so it needs the whole list:
 * sorting or searching only the pages loaded so far from `queryUserAlbums`
 * would silently skip albums further down. The server already reads every
 * album to build each page, so this costs no extra reads.
 */
export function useAllUserAlbums() {
    return useQuery(api.albums.getUserAlbums);
}
