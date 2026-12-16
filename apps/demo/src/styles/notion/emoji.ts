import type { EmojiKeywords } from "@editor-components/emoji";

/**
 * The faces Notion's `:` grid offers first, in its order: `:smi` fills its three rows with these.
 * The rest follow in the search engine's order.
 */
export const NOTION_EMOJI_RANK = [
  "smiley",
  "smile",
  "laughing",
  "sweat_smile",
  "blush",
  "innocent",
  "smiling_face_with_3_hearts",
  "heart_eyes",
  "smiling_face_with_tear",
  "face_with_hand_over_mouth",
  "smirk",
  "sunglasses",
  "smiling_imp",
  "smiley_cat",
  "heart_eyes_cat",
  "hugging_face",
  "smile_cat",
  "smirk_cat",
  "relaxed",
  "upside_down_face",
  "slightly_smiling_face",
  "star-struck",
  "face_with_spiral_eyes",
  "grimacing",
  "grinning",
  "grin",
  "yum",
  "face_exhaling",
  "wink",
  "kissing_smiling_eyes",
  "stuck_out_tongue",
  "stuck_out_tongue_closed_eyes",
  "stuck_out_tongue_winking_eye",
];

/** Words Notion finds faces by that the emoji data lacks. */
export const NOTION_EMOJI_KEYWORDS: EmojiKeywords = {
  wink: ["smile"],
  stuck_out_tongue: ["smile"],
  stuck_out_tongue_closed_eyes: ["smile"],
  stuck_out_tongue_winking_eye: ["smile"],
};
