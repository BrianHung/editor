import type { Palette } from "@editor-components/extensions/color";
import type { StyleId } from "./style";
import { palette as chatgpt } from "./chatgpt/palette";
import { palette as claude } from "./claude/palette";
import { palette as linear } from "./linear/palette";
import { palette as notion } from "./notion/palette";
import { palette as slack } from "./slack/palette";

/** Each style's colors for text and backgrounds, from its own folder. */
export const PALETTES: Record<StyleId, Palette> = { notion, linear, slack, claude, chatgpt };
