import type { AndroidSymbol } from "expo-symbols";
import type { SFSymbol } from "sf-symbols-typescript";

export type PlatformIconName =
  | "flash"
  | "flashOff"
  | "flipCamera"
  | "lock"
  | "lockOpen"
  | "play"
  | "pause"
  | "save"
  | "profile"
  | "friends"
  | "eye"
  | "eyeOff"
  | "home"
  | "search"
  | "settings"
  | "logout"
  | "add"
  | "edit"
  | "delete"
  | "cancel"
  | "error"
  | "confirm"
  | "gallery"
  | "notifications"
  | "camera"
  | "grid2x2"
  | "chevronRight"
  | "chevronLeft"
  | "share"
  | "star"
  | "help"
  | "document"
  | "shield"
  | "inbox"
  | "close"
  | "more"
  | "filter"
  | "checkmark"
  | "uploaded"
  | "compose"
  | "list"
  | "link"
  | "paste"
  | "ticket"
  | "albumAdd"
  | "magnifier"
  | "cameraFill"
  | "sort"
  | "archive"
  | "clock"
  | "calendar"
  | "textformat"
  | "like"
  | "liked"
  | "comment"
  | "send"
  | "reply"
  | "copy"
  | "react"
  | "flag"
  | "move"
  | "caption"
  | "appearance"
  | "permissions"
  | "storage"
  | "plan"
  | "info"
  | "location"
  | "personAdd"
  | "personRemove"
  | "members"
  | "restore"
  | "qrcode"
  | "scan"
  | "person"
  | "history"
  | "grid3x3"
  | "grid4x4"
  | "mail";

/**
 * Icons passed to `Stack.Toolbar`, on either platform. Android draws each of these
 * to a PNG on disk (see `toolbarIcon`), so list only what a toolbar uses.
 */
export const TOOLBAR_ICON_NAMES = [
  "add",
  "albumAdd",
  "calendar",
  "camera",
  "checkmark",
  "clock",
  "close",
  "filter",
  "friends",
  "grid2x2",
  "grid3x3",
  "grid4x4",
  "history",
  "inbox",
  "info",
  "like",
  "list",
  "more",
  "move",
  "person",
  "qrcode",
  "textformat",
  "ticket",
] as const satisfies readonly PlatformIconName[];

export type ToolbarIconName = (typeof TOOLBAR_ICON_NAMES)[number];

/**
 * Icons for native slots outside `Stack.Toolbar` that need an image source on
 * Android: `MenuView` actions and `@expo/ui` icons. Each needs an XML asset in
 * `image-icon.android.ts`.
 */
export type ImageIconName = Extract<
  PlatformIconName,
  | "add"
  | "albumAdd"
  | "appearance"
  | "camera"
  | "caption"
  | "checkmark"
  | "clock"
  | "close"
  | "copy"
  | "delete"
  | "document"
  | "filter"
  | "flag"
  | "friends"
  | "grid3x3"
  | "grid4x4"
  | "help"
  | "history"
  | "like"
  | "link"
  | "logout"
  | "more"
  | "move"
  | "notifications"
  | "permissions"
  | "person"
  | "personRemove"
  | "plan"
  | "profile"
  | "qrcode"
  | "reply"
  | "save"
  | "settings"
  | "shield"
  | "star"
  | "storage"
>;


export interface PlatformIconProps {
  name: PlatformIconName;
  size?: number;
  color?: string;
}

export const iosIconMap: Record<PlatformIconName, SFSymbol> = {
  flash: "bolt",
  flashOff: "bolt.slash",
  flipCamera: "arrow.triangle.2.circlepath",
  lock: "lock.fill",
  lockOpen: "lock.open",
  play: "play.fill",
  pause: "pause.fill",
  save: "square.and.arrow.down",
  profile: "person.circle",
  friends: "person.2",
  eye: "eye.circle",
  eyeOff: "eye.slash.circle",
  home: "house.circle",
  search: "magnifyingglass.circle",
  settings: "gearshape.circle",
  logout: "rectangle.portrait.and.arrow.right",
  add: "plus",
  edit: "pencil.circle",
  delete: "trash",
  cancel: "xmark.circle",
  error: "exclamationmark.circle",
  confirm: "checkmark.circle",
  gallery: "photo.on.rectangle",
  notifications: "bell",
  camera: "camera",
  grid2x2: "square.grid.2x2",
  chevronRight: "chevron.right",
  chevronLeft: "chevron.left",
  share: "square.and.arrow.up",
  star: "star",
  help: "bubble.left",
  document: "doc.text",
  shield: "shield",
  inbox: "tray",
  close: "xmark",
  more: "ellipsis",
  filter: "line.3.horizontal.decrease",
  checkmark: "checkmark",
  uploaded: "checkmark.icloud",
  compose: "square.and.pencil",
  list: "list.bullet",
  link: "link",
  paste: "doc.on.clipboard",
  ticket: "ticket",
  albumAdd: "rectangle.stack.badge.plus",
  magnifier: "magnifyingglass",
  cameraFill: "camera.fill",
  sort: "arrow.up.arrow.down",
  archive: "archivebox",
  clock: "clock",
  calendar: "calendar",
  textformat: "textformat",
  like: "heart",
  liked: "heart.fill",
  comment: "message",
  send: "arrow.up",
  reply: "arrowshape.turn.up.left",
  copy: "doc.on.doc",
  react: "face.smiling",
  flag: "flag",
  move: "folder",
  caption: "text.bubble",
  appearance: "circle.lefthalf.filled",
  permissions: "hand.raised",
  storage: "internaldrive",
  plan: "crown",
  info: "info.circle",
  location: "mappin.and.ellipse",
  personAdd: "person.badge.plus",
  personRemove: "person.badge.minus",
  members: "person.2.badge.gearshape",
  restore: "arrow.uturn.backward",
  qrcode: "qrcode",
  scan: "qrcode.viewfinder",
  person: "person",
  history: "clock.arrow.circlepath",
  grid3x3: "square.grid.3x3",
  grid4x4: "square.grid.4x3.fill",
  mail: "envelope",
};

/**
 * Material Symbols for Android `Stack.Toolbar` items, rendered to images by
 * `toolbarIcon`. Native toolbars on Android only take image sources, and these
 * glyphs are filled shapes, so the toolbar can tint them.
 */
export const materialSymbolMap: Record<PlatformIconName, AndroidSymbol> = {
  flash: "flash_on",
  flashOff: "flash_off",
  flipCamera: "flip_camera_android",
  lock: "lock",
  lockOpen: "lock_open",
  play: "play_arrow",
  pause: "pause",
  save: "download",
  profile: "account_circle",
  friends: "group",
  eye: "visibility",
  eyeOff: "visibility_off",
  home: "home",
  search: "search",
  settings: "settings",
  logout: "logout",
  add: "add",
  edit: "edit",
  delete: "delete",
  cancel: "cancel",
  error: "error",
  confirm: "check_circle",
  gallery: "photo_library",
  notifications: "notifications",
  camera: "photo_camera",
  grid2x2: "grid_view",
  chevronRight: "chevron_right",
  chevronLeft: "chevron_left",
  share: "share",
  star: "star",
  help: "help",
  document: "description",
  shield: "shield",
  inbox: "inbox",
  close: "close",
  more: "more_horiz",
  filter: "filter_list",
  checkmark: "check",
  uploaded: "cloud_done",
  compose: "edit_square",
  list: "list",
  link: "link",
  paste: "content_paste",
  ticket: "confirmation_number",
  albumAdd: "photo_album",
  magnifier: "search",
  cameraFill: "photo_camera",
  sort: "swap_vert",
  archive: "archive",
  clock: "schedule",
  calendar: "calendar_today",
  textformat: "match_case",
  like: "favorite",
  liked: "favorite",
  comment: "chat_bubble",
  send: "arrow_upward",
  reply: "reply",
  copy: "content_copy",
  react: "add_reaction",
  flag: "flag",
  move: "drive_file_move",
  caption: "subtitles",
  appearance: "contrast",
  permissions: "back_hand",
  storage: "storage",
  plan: "workspace_premium",
  info: "info",
  location: "location_on",
  personAdd: "person_add",
  personRemove: "person_remove",
  members: "manage_accounts",
  restore: "restore",
  qrcode: "qr_code",
  scan: "qr_code_scanner",
  person: "person",
  history: "history",
  grid3x3: "grid_on",
  grid4x4: "view_comfy",
  mail: "mail",
};
