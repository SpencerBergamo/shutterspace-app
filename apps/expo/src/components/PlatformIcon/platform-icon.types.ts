import type { AndroidSymbol } from "expo-symbols";
import {
  Grid3x3,
  History,
  UserPlus,
  UserMinus,
  UserCog,
  Undo2,
  Info,
  MapPin,
  Flag,
  FolderInput,
  MessageSquareText,
  Smile,
  ArrowUp,
  Bell,
  Camera,
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Heart,
  Home,
  Images,
  Inbox,
  ListFilter,
  Download,
  Ellipsis,
  Lock,
  LockOpen,
  MessageCircle,
  LayoutGrid,
  LogOut,
  Pause,
  Pencil,
  Reply,
  Play,
  Plus,
  Search,
  Settings,
  Share2,
  Shield,
  SquarePen,
  Star,
  SwitchCamera,
  Trash2,
  User,
  Users,
  X,
  XCircle,
  Zap,
  ZapOff,
  Archive,
  ArrowUpDown,
  ClipboardPaste,
  ImagePlus,
  Link,
  List,
  Ticket,
  Clock,
  Calendar,
  Type,
  SunMoon,
  Hand,
  HardDrive,
  Crown,
  QrCode,
  ScanQrCode,
  type LucideIcon,
  CloudUpload,
} from "lucide-react-native";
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
  | "grid4x4";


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
  comment: "bubble.right",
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
};

export const androidIconMap: Record<PlatformIconName, LucideIcon> = {
  flash: Zap,
  flashOff: ZapOff,
  flipCamera: SwitchCamera,
  lock: Lock,
  lockOpen: LockOpen,
  play: Play,
  pause: Pause,
  save: Download,
  profile: User,
  friends: Users,
  eye: Eye,
  eyeOff: EyeOff,
  home: Home,
  search: Search,
  settings: Settings,
  logout: LogOut,
  add: Plus,
  edit: Pencil,
  delete: Trash2,
  cancel: XCircle,
  confirm: CheckCircle,
  gallery: Images,
  notifications: Bell,
  camera: Camera,
  grid2x2: LayoutGrid,
  chevronRight: ChevronRight,
  chevronLeft: ChevronLeft,
  share: Share2,
  star: Star,
  help: HelpCircle,
  document: FileText,
  shield: Shield,
  inbox: Inbox,
  close: X,
  more: Ellipsis,
  filter: ListFilter,
  checkmark: Check,
  uploaded: CloudUpload,
  compose: SquarePen,
  list: List,
  link: Link,
  paste: ClipboardPaste,
  ticket: Ticket,
  albumAdd: ImagePlus,
  magnifier: Search,
  cameraFill: Camera,
  sort: ArrowUpDown,
  archive: Archive,
  clock: Clock,
  calendar: Calendar,
  textformat: Type,
  like: Heart,
  liked: Heart,
  comment: MessageCircle,
  send: ArrowUp,
  reply: Reply,
  copy: Copy,
  react: Smile,
  flag: Flag,
  move: FolderInput,
  caption: MessageSquareText,
  appearance: SunMoon,
  permissions: Hand,
  storage: HardDrive,
  plan: Crown,
  info: Info,
  location: MapPin,
  personAdd: UserPlus,
  personRemove: UserMinus,
  members: UserCog,
  restore: Undo2,
  qrcode: QrCode,
  scan: ScanQrCode,
  person: User,
  history: History,
  grid3x3: Grid3x3,
  grid4x4: Grid3x3,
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
  albumAdd: "library_add",
  magnifier: "search",
  cameraFill: "photo_camera",
  sort: "swap_vert",
  archive: "archive",
  clock: "schedule",
  calendar: "calendar_today",
  textformat: "text_fields",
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
};
