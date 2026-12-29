/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as albumMembers from "../albumMembers.js";
import type * as albums from "../albums.js";
import type * as cloudflare from "../cloudflare.js";
import type * as comment from "../comment.js";
import type * as crons from "../crons.js";
import type * as crypto from "../crypto.js";
import type * as firebaseAdmin from "../firebaseAdmin.js";
import type * as friendships from "../friendships.js";
import type * as http from "../http.js";
import type * as inviteCodes from "../inviteCodes.js";
import type * as lib_accountDeletion from "../lib/accountDeletion.js";
import type * as lib_albumCover from "../lib/albumCover.js";
import type * as lib_albumLifecycle from "../lib/albumLifecycle.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_dates from "../lib/dates.js";
import type * as lib_friendships from "../lib/friendships.js";
import type * as lib_insertMedia from "../lib/insertMedia.js";
import type * as lib_mediaAssets from "../lib/mediaAssets.js";
import type * as lib_mediaById from "../lib/mediaById.js";
import type * as lib_mediaDelivery from "../lib/mediaDelivery.js";
import type * as lib_mediaPagination from "../lib/mediaPagination.js";
import type * as lib_mediaSocial from "../lib/mediaSocial.js";
import type * as lib_notifications from "../lib/notifications.js";
import type * as lib_publicCover from "../lib/publicCover.js";
import type * as lib_publicCoverSync from "../lib/publicCoverSync.js";
import type * as lib_selectMediaForDelivery from "../lib/selectMediaForDelivery.js";
import type * as lib_storage from "../lib/storage.js";
import type * as lib_streamStatus from "../lib/streamStatus.js";
import type * as lib_streamWebhook from "../lib/streamWebhook.js";
import type * as lib_thumbnailBackfill from "../lib/thumbnailBackfill.js";
import type * as lib_uploadPolicy from "../lib/uploadPolicy.js";
import type * as lib_videoUpload from "../lib/videoUpload.js";
import type * as media from "../media.js";
import type * as mediaDelivery from "../mediaDelivery.js";
import type * as mediaDetails from "../mediaDetails.js";
import type * as memberData from "../memberData.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as profile from "../profile.js";
import type * as r2 from "../r2.js";
import type * as reactions from "../reactions.js";
import type * as reports from "../reports.js";
import type * as shareCodes from "../shareCodes.js";
import type * as thumbnailBackfill from "../thumbnailBackfill.js";
import type * as videoUploadRows from "../videoUploadRows.js";
import type * as videoUploads from "../videoUploads.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  albumMembers: typeof albumMembers;
  albums: typeof albums;
  cloudflare: typeof cloudflare;
  comment: typeof comment;
  crons: typeof crons;
  crypto: typeof crypto;
  firebaseAdmin: typeof firebaseAdmin;
  friendships: typeof friendships;
  http: typeof http;
  inviteCodes: typeof inviteCodes;
  "lib/accountDeletion": typeof lib_accountDeletion;
  "lib/albumCover": typeof lib_albumCover;
  "lib/albumLifecycle": typeof lib_albumLifecycle;
  "lib/auth": typeof lib_auth;
  "lib/dates": typeof lib_dates;
  "lib/friendships": typeof lib_friendships;
  "lib/insertMedia": typeof lib_insertMedia;
  "lib/mediaAssets": typeof lib_mediaAssets;
  "lib/mediaById": typeof lib_mediaById;
  "lib/mediaDelivery": typeof lib_mediaDelivery;
  "lib/mediaPagination": typeof lib_mediaPagination;
  "lib/mediaSocial": typeof lib_mediaSocial;
  "lib/notifications": typeof lib_notifications;
  "lib/publicCover": typeof lib_publicCover;
  "lib/publicCoverSync": typeof lib_publicCoverSync;
  "lib/selectMediaForDelivery": typeof lib_selectMediaForDelivery;
  "lib/storage": typeof lib_storage;
  "lib/streamStatus": typeof lib_streamStatus;
  "lib/streamWebhook": typeof lib_streamWebhook;
  "lib/thumbnailBackfill": typeof lib_thumbnailBackfill;
  "lib/uploadPolicy": typeof lib_uploadPolicy;
  "lib/videoUpload": typeof lib_videoUpload;
  media: typeof media;
  mediaDelivery: typeof mediaDelivery;
  mediaDetails: typeof mediaDetails;
  memberData: typeof memberData;
  migrations: typeof migrations;
  notifications: typeof notifications;
  profile: typeof profile;
  r2: typeof r2;
  reactions: typeof reactions;
  reports: typeof reports;
  shareCodes: typeof shareCodes;
  thumbnailBackfill: typeof thumbnailBackfill;
  videoUploadRows: typeof videoUploadRows;
  videoUploads: typeof videoUploads;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
