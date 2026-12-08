import { defineNodeComponents } from "@editor-components/react";
import { MentionView } from "./view";

export { MentionView } from "./view";

/** Mentions drawn by `MentionView`. Add with `defineMentions()`. */
export function defineMentionViews() {
  return defineNodeComponents({ mention: MentionView });
}
