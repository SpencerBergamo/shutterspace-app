import type { api } from "@shutterspace/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

export type MediaComment = NonNullable<FunctionReturnType<typeof api.comment.getMediaComments>>[number];

export interface CommentRow {
    comment: MediaComment;
    isReply: boolean;
}

/**
 * Flatten comments (oldest first) into display order: each top-level comment
 * followed by its replies (one level of threading, ADR-0004). Replies whose
 * parent is missing are dropped; the backend deletes them with their parent.
 */
export function threadComments(comments: readonly MediaComment[]): CommentRow[] {
    const replies = new Map<string, MediaComment[]>();
    for (const comment of comments) {
        if (!comment.parentCommentId) continue;
        const list = replies.get(comment.parentCommentId) ?? [];
        list.push(comment);
        replies.set(comment.parentCommentId, list);
    }

    const rows: CommentRow[] = [];
    for (const comment of comments) {
        if (comment.parentCommentId) continue;
        rows.push({ comment, isReply: false });
        for (const reply of replies.get(comment._id) ?? []) {
            rows.push({ comment: reply, isReply: true });
        }
    }
    return rows;
}

/** "1 like", "12 comments"; empty string for zero. */
export function countLabel(count: number, singular: string, plural = `${singular}s`): string {
    if (count <= 0) return "";
    return `${count} ${count === 1 ? singular : plural}`;
}
