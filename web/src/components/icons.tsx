/**
 * The Cabinet's icon registry. Icons are compiled in at build time by unplugin-icons, so the
 * app works offline and ships only the glyphs it uses.
 *
 *  - Solar (duotone) for interface icons
 *  - Microsoft Fluent Emoji (flat) for personality: superpowers, loves, quirks
 *  - Iconify "logos" for real product marks (Gmail, Claude, Google)
 *
 * Agent manifests refer to icons by the short keys in PERSONA_ICONS. A new minister that needs a
 * new glyph adds its key here.
 */
import type { ComponentType, SVGProps } from "react";

import EmojiResearch from "~icons/fluent-emoji-flat/magnifying-glass-tilted-left";
import EmojiParrot from "~icons/fluent-emoji-flat/parrot";
import EmojiBullseye from "~icons/fluent-emoji-flat/bullseye";
import EmojiShield from "~icons/fluent-emoji-flat/shield";
import EmojiHeart from "~icons/fluent-emoji-flat/sparkling-heart";
import EmojiEyeRoll from "~icons/fluent-emoji-flat/face-with-rolling-eyes";
import EmojiMonocle from "~icons/fluent-emoji-flat/face-with-monocle";
import EmojiToolbox from "~icons/fluent-emoji-flat/toolbox";
import EmojiStop from "~icons/fluent-emoji-flat/stop-sign";
import EmojiRocket from "~icons/fluent-emoji-flat/rocket";

import SolarSearch from "~icons/solar/magnifer-bold-duotone";
import SolarGlobe from "~icons/solar/global-bold-duotone";
import SolarTag from "~icons/solar/tag-bold-duotone";
import SolarNotebook from "~icons/solar/notebook-bold-duotone";
import SolarInboxOut from "~icons/solar/inbox-out-bold-duotone";
import LogoGmail from "~icons/logos/google-gmail";

export type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export const PERSONA_ICONS: Record<string, Icon> = {
  research: EmojiResearch,
  voice: EmojiParrot,
  target: EmojiBullseye,
  shield: EmojiShield,
  search: SolarSearch,
  globe: SolarGlobe,
  gmail: LogoGmail,
  label: SolarTag,
  playbook: SolarNotebook,
  sent: SolarInboxOut,
};

export const SECTION_ICONS = {
  loves: EmojiHeart,
  hates: EmojiEyeRoll,
  quirks: EmojiMonocle,
  tools: EmojiToolbox,
  rules: EmojiStop,
  ready: EmojiRocket,
};

export { default as IconClose } from "~icons/solar/close-linear";
export { default as IconCheck } from "~icons/solar/check-circle-bold-duotone";
export { default as IconClock } from "~icons/solar/clock-circle-bold-duotone";
export { default as IconRestart } from "~icons/solar/restart-bold-duotone";
export { default as IconCalendar } from "~icons/solar/calendar-mark-bold-duotone";
export { default as IconCube } from "~icons/solar/box-minimalistic-bold-duotone";
export { default as IconLetter } from "~icons/solar/letter-bold-duotone";
export { default as IconPen } from "~icons/solar/pen-new-square-bold-duotone";
export { default as IconBuildings } from "~icons/solar/buildings-2-bold-duotone";
export { default as IconBook } from "~icons/solar/book-bookmark-bold-duotone";
export { default as IconPin } from "~icons/solar/map-point-bold-duotone";
export { default as IconBolt } from "~icons/solar/bolt-bold-duotone";
export { default as IconSettings } from "~icons/solar/settings-bold-duotone";
export { default as IconPlay } from "~icons/solar/play-bold";
export { default as IconInbox } from "~icons/solar/inbox-bold-duotone";
export { default as IconSun } from "~icons/solar/sun-2-bold-duotone";
export { default as IconMoon } from "~icons/solar/moon-bold-duotone";
export { default as IconUsers } from "~icons/solar/users-group-rounded-bold-duotone";
export { default as IconDoc } from "~icons/solar/document-text-bold-duotone";
export { default as IconPulse } from "~icons/solar/pulse-2-bold-duotone";
export { default as IconArchive } from "~icons/solar/archive-bold-duotone";
export { default as IconMagic } from "~icons/solar/magic-stick-3-bold-duotone";
export { default as IconSend } from "~icons/solar/plain-2-bold-duotone";
export { default as IconTrash } from "~icons/solar/trash-bin-minimalistic-bold-duotone";
export { default as IconArrowUpRight } from "~icons/solar/arrow-right-up-linear";
export { default as IconAdd } from "~icons/solar/add-circle-bold-duotone";
export { default as IconDanger } from "~icons/solar/danger-triangle-bold-duotone";
export { default as IconStop } from "~icons/solar/stop-circle-bold-duotone";
export { default as IconRefresh } from "~icons/solar/refresh-bold-duotone";
export { default as IconLink } from "~icons/solar/link-bold-duotone";
export { default as IconEye } from "~icons/solar/eye-bold-duotone";
export { default as IconStudy } from "~icons/solar/square-academic-cap-2-bold-duotone";
export { default as IconChat } from "~icons/solar/chat-round-dots-bold-duotone";
export { default as IconWidget } from "~icons/solar/widget-5-bold-duotone";
export { default as IconSearch2 } from "~icons/solar/magnifer-bold-duotone";
export { default as IconUpload } from "~icons/solar/upload-minimalistic-bold-duotone";
export { default as IconKey } from "~icons/solar/key-minimalistic-square-bold-duotone";
export { default as IconLocation } from "~icons/solar/map-point-wave-bold-duotone";
export { default as IconPaperclip } from "~icons/solar/paperclip-bold-duotone";
export { default as IconUser } from "~icons/solar/user-rounded-bold-duotone";
export { default as IconCopyDone } from "~icons/solar/copy-bold-duotone";
export { default as IconPlug } from "~icons/solar/plug-circle-bold-duotone";
export { default as IconHistory } from "~icons/solar/history-bold-duotone";
export { default as IconFlag } from "~icons/solar/flag-bold-duotone";
export { default as LogoClaude } from "~icons/logos/claude-icon";
export { default as LogoGoogle } from "~icons/logos/google-icon";
export { default as LogoGmail } from "~icons/logos/google-gmail";
