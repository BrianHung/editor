import { union, Prec } from "@editor-components/core";
import { mentions as baseMentions, type MentionsOptions } from "@editor-components/mentions";
import { MentionView } from "./view";
import { nodeComponents } from "@editor-components/core/binding";
import { type DateMentionsOptions, dateMentions as baseDateMentions } from "@editor-components/mentions/dates";
import { DateMentionView } from "./date-view";

/** `mentions()` from the root entry, drawn with React (`mentions.views`). */
export function mentions(options: MentionsOptions = {}) {
  return union(baseMentions(options), mentions.views);
}

/** Mentions drawn by `MentionView`. With dates, `dateMentions.views` draws them in its place. */
mentions.views = nodeComponents.of({ mention: MentionView });

/** `dateMentions()` from `@editor-components/mentions/dates`, drawn with React (`dateMentions.views`). */
export function dateMentions(options: DateMentionsOptions = {}) {
  return union(baseDateMentions(options), dateMentions.views);
}

/**
 * Mentions drawn by `DateMentionView`: dates relative to today, every other kind as `MentionView`
 * draws it. Above `mentions.views`, which it replaces.
 */
dateMentions.views = Prec.high(nodeComponents.of({ mention: DateMentionView }));
