import { startUploadQueue } from "@/src/lib/uploads/upload-queue";
import { useConvex, useConvexAuth } from "convex/react";
import { useEffect } from "react";

/**
 * Runs the persistent media upload queue while the user is signed in.
 * Mount once at the app root, inside the Convex provider.
 */
export function useUploadQueueRunner() {
  const convex = useConvex();
  const { isAuthenticated } = useConvexAuth();

  useEffect(() => {
    if (!isAuthenticated) return;
    return startUploadQueue(convex);
  }, [convex, isAuthenticated]);
}
