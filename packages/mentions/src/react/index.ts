import { nodeComponents } from "@editor-components/core";
import { MentionView } from "./view";

export { DateMentionView, defineDateMentionViews } from "./date-view";
export { type UseDatePicker, useDatePicker } from "./use-date-picker";
export { MentionView, type MentionViewProps } from "./view";

/** Mentions drawn by `MentionView`. Add with `mentions()`; with dates, `defineDateMentionViews()` draws them. */
export function defineMentionViews() {
  return nodeComponents.of({ mention: MentionView });
}
