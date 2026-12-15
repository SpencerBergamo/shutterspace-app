import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Safety net for videos whose per-upload status poll ran out (see lib/streamStatus.ts).
crons.interval("reconcile pending videos", { hours: 1 }, internal.cloudflare.reconcilePendingVideos, {});

export default crons;
