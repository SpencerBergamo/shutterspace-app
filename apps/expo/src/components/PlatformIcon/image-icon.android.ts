import type { ImageIconName } from "@/src/components/PlatformIcon/platform-icon.types";
import type { ImageSourcePropType } from "react-native";

/**
 * The `materialSymbolMap` symbols as vector drawables. In an Android-only file so
 * they stay out of the iOS bundle; Metro needs each path written out.
 */
const drawables: Record<ImageIconName, number> = {
  add: require("@expo/material-symbols/add.xml"),
  albumAdd: require("@expo/material-symbols/photo_album.xml"),
  appearance: require("@expo/material-symbols/contrast.xml"),
  camera: require("@expo/material-symbols/photo_camera.xml"),
  caption: require("@expo/material-symbols/subtitles.xml"),
  checkmark: require("@expo/material-symbols/check.xml"),
  clock: require("@expo/material-symbols/schedule.xml"),
  close: require("@expo/material-symbols/close.xml"),
  copy: require("@expo/material-symbols/content_copy.xml"),
  delete: require("@expo/material-symbols/delete.xml"),
  document: require("@expo/material-symbols/description.xml"),
  filter: require("@expo/material-symbols/filter_list.xml"),
  flag: require("@expo/material-symbols/flag.xml"),
  friends: require("@expo/material-symbols/group.xml"),
  grid3x3: require("@expo/material-symbols/grid_on.xml"),
  grid4x4: require("@expo/material-symbols/view_comfy.xml"),
  help: require("@expo/material-symbols/help.xml"),
  history: require("@expo/material-symbols/history.xml"),
  like: require("@expo/material-symbols/favorite.xml"),
  link: require("@expo/material-symbols/link.xml"),
  logout: require("@expo/material-symbols/logout.xml"),
  more: require("@expo/material-symbols/more_horiz.xml"),
  move: require("@expo/material-symbols/drive_file_move.xml"),
  notifications: require("@expo/material-symbols/notifications.xml"),
  permissions: require("@expo/material-symbols/back_hand.xml"),
  person: require("@expo/material-symbols/person.xml"),
  personRemove: require("@expo/material-symbols/person_remove.xml"),
  plan: require("@expo/material-symbols/workspace_premium.xml"),
  profile: require("@expo/material-symbols/account_circle.xml"),
  qrcode: require("@expo/material-symbols/qr_code.xml"),
  reply: require("@expo/material-symbols/reply.xml"),
  save: require("@expo/material-symbols/download.xml"),
  settings: require("@expo/material-symbols/settings.xml"),
  shield: require("@expo/material-symbols/shield.xml"),
  star: require("@expo/material-symbols/star.xml"),
  storage: require("@expo/material-symbols/storage.xml"),
};

/** Android version of `imageIcon`; see `image-icon.ts`. */
export function imageIcon(name: ImageIconName): ImageSourcePropType {
  return drawables[name];
}
