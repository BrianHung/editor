import { ld } from "../kit";

export const TEXT = ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)");
export const SECONDARY = ld("rgb(0 0 0 / 0.6)", "rgb(255 255 255 / 0.57)");
export const MUTED = SECONDARY;
export const BORDER = ld("rgb(0 0 0 / 0.12)", "rgb(255 255 255 / 0.12)");
export const HOVER = "hover:bg-(--claude-button-hover)";
export const ACCENT = "#d97757";
/** Claude sets its greeting and replies in Anthropic Serif; Literata, from Google Fonts, stands in: the closest measured match in x-height, width and stroke. */
export const SERIF = "Literata, ui-serif, Georgia, 'Times New Roman', serif";
