import { nodeComponents, Prec, union } from "@editor-components/core";
import {
  type DateMentionsOptions,
  type DateValue,
  dateLabel,
  dateMentions as baseDateMentions,
  datePickerOf,
  dateValueOf,
  formatDateRange,
  mentionLocaleOf,
} from "@editor-components/mentions/dates";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { forwardRef } from "react";
import { useToday } from "./use-today";
import { MentionView } from "./view";
import type { Filled } from "@editor-components/core";

/**
 * A date mention's day or time, relative to today, as a `<time>`: "Today", "Tomorrow 3:00 PM",
 * "Dec 12"; a range as two, with an arrow between ("Today 3:00 PM → 4:00 PM"). On the server and
 * while the page hydrates, today and the reader's time zone aren't known, so it is the date written
 * out, as in plain text, until the next render.
 */
function RelativeDate({ value }: { value: Filled<DateValue> }) {
  const today = useToday();
  const locale = useEditorState(mentionLocaleOf);
  if (!today) return <span data-slot="mention-label">{dateLabel(value)}</span>;
  const { start, end } = formatDateRange(value, { today, locale });
  if (value.end === null || end === null) {
    return (
      <time data-slot="mention-label" dateTime={value.date}>
        {start}
      </time>
    );
  }
  return (
    <span data-slot="mention-label">
      <time dateTime={value.date}>{start}</time>
      {" → "}
      <time dateTime={value.end}>{end}</time>
    </span>
  );
}

/**
 * `MentionView`, with a date mention's label a `<time>` with the day relative to today ("Today",
 * "Tomorrow 3:00 PM", "Dec 12"), a range two with an arrow between, in its format and the locale
 * `dateMentions({ locale })` was given, which changes as the day does. A date mention is a
 * button that opens its picker, with `aria-haspopup="dialog"` and `aria-expanded`.
 */
export const DateMentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function DateMentionView(props, ref) {
  const { node, getPos } = props.nodeProps;
  const date = dateValueOf(node);
  // A date opens a picker: say so, and whether it is open, to assistive technology.
  const expanded = useEditorState((state) => !!date && datePickerOf(state)?.pos === getPos());
  if (!date) return <MentionView {...props} ref={ref} />;
  return <MentionView {...props} ref={ref} role="button" aria-haspopup="dialog" aria-expanded={expanded} labelElement={<RelativeDate value={date} />} />;
});

/** `dateMentions()` from `@editor-components/mentions/dates`, drawn with React (`dateMentions.views`). */
export function dateMentions(options: DateMentionsOptions = {}) {
  return union(baseDateMentions(options), dateMentions.views);
}

/**
 * Mentions drawn by `DateMentionView`: dates relative to today, every other kind as `MentionView`
 * draws it. Above `mentions.views`, which it replaces.
 */
dateMentions.views = Prec.high(nodeComponents.of({ mention: DateMentionView }));
