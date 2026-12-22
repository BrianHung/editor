import { union } from "@editor-components/core";
import { mentions as baseMentions, type MentionsOptions } from "@editor-components/mentions";
import { MentionView } from "./view";
import { nodeComponents } from "@editor-components/core/binding";

/** `mentions()` from the root entry, drawn with React (`mentions.views`). */
export function mentions(options: MentionsOptions = {}) {
  return union(baseMentions(options), mentions.views);
}

/** Mentions drawn by `MentionView`. With dates, `dateMentions.views` draws them in its place. */
mentions.views = nodeComponents.of({ mention: MentionView });
