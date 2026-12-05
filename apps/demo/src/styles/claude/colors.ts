import { ld } from "../kit";

export const TEXT = ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)");
export const SECONDARY = ld("rgb(0 0 0 / 0.6)", "rgb(255 255 255 / 0.57)");
export const MUTED = SECONDARY;
export const BORDER = ld("rgb(0 0 0 / 0.12)", "rgb(255 255 255 / 0.12)");
export const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.075),rgb(255_255_255/0.075))]";
export const ACCENT = "#d97757";
/** Claude sets its greeting and replies in Anthropic Serif; Source Serif 4, from Google Fonts, stands in. */
export const SERIF = "'Source Serif 4', ui-serif, Georgia, 'Times New Roman', serif";
