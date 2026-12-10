import { defineNodeComponents } from "@editor-components/react";
import { MentionView } from "./view";

export { type UseDatePicker, useDatePicker } from "./use-date-picker";
export { useToday } from "./use-today";
export { MentionView } from "./view";

/** Mentions drawn by `MentionView`. Add with `defineMentions()`, which says the locale dates are shown in. */
export function defineMentionViews() {
  return defineNodeComponents({ mention: MentionView });
}
