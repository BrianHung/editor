import { defineNodeComponents } from "@editor-components/react";
import { MentionView } from "./view";

export { DateMentionView, defineDateMentionViews } from "./date-view";
export { type UseDatePicker, useDatePicker } from "./use-date-picker";
export { MentionView, type MentionViewProps } from "./view";

/** Mentions drawn by `MentionView`. Add with `defineMentions()`; with dates, `defineDateMentionViews()` draws them. */
export function defineMentionViews() {
  return defineNodeComponents({ mention: MentionView });
}
