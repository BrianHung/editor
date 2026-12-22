import { Prec, union } from "@editor-components/core";
import { type DateMentionsOptions, dateMentions as baseDateMentions } from "@editor-components/mentions/dates";
import { DateMentionView } from "./date-view";
import { nodeComponents } from "@editor-components/core/binding";

/** `dateMentions()` from `@editor-components/mentions/dates`, drawn with React (`dateMentions.views`). */
export function dateMentions(options: DateMentionsOptions = {}) {
  return union(baseDateMentions(options), dateMentions.views);
}

/**
 * Mentions drawn by `DateMentionView`: dates relative to today, every other kind as `MentionView`
 * draws it. Above `mentions.views`, which it replaces.
 */
dateMentions.views = Prec.high(nodeComponents.of({ mention: DateMentionView }));
