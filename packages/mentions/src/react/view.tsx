import {
  type DateValue,
  dateLabel,
  datePickerOf,
  dateValueOf,
  formatDateRange,
  linkHost,
  mentionAttrsOf,
  mentionLabel,
  mentionLocaleOf,
} from "@editor-components/mentions";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";
import { useToday } from "./use-today";

/** Whether an icon is a picture's address rather than an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|\/|\.)/.test(icon);

/**
 * A date mention's day or time, relative to today, as a `<time>`: "Today", "Tomorrow 3:00 PM",
 * "Dec 12"; a range as two, with an arrow between ("Today 3:00 PM → 4:00 PM"). On the server and
 * while the page hydrates, today and the reader's time zone aren't known, so it is the date written
 * out, as in plain text, until the next render.
 */
function RelativeDate({ value }: { value: Required<DateValue> }) {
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
 * A mention, reading as its plain text (`@Ada Lovelace`, `ENG-123 Menus open at the caret`).
 * Unstyled: `[data-node=mention]`, with `data-kind`, `data-id`, `data-status` when set,
 * `data-selected` while it is the selected node, and `data-loading` while a mention of a web page
 * (`kind: "link"`) waits for its title, showing its address's host. Inside it, its prefix (`@`) is
 * `[data-slot=mention-prefix]`, its icon `[data-slot=mention-icon]` (an emoji, or an `<img>` for a URL), its
 * identifier `[data-slot=mention-identifier]` and its label `[data-slot=mention-label]`. A date mention's label
 * is a `<time>` with the day relative to today ("Today", "Tomorrow 3:00 PM", "Dec 12"), a range two
 * with an arrow between, in its format and the locale
 * `defineMentions({ locale })` was given, which changes as the day does; the mention is a button that
 * opens its picker, with `aria-haspopup="dialog"` and `aria-expanded`.
 */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView({ nodeProps, children: _, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { node, getPos } = nodeProps;
  const { id, kind, label, icon, identifier, status, url } = node.attrs;
  // A mention of a web page waits for its title: its host meanwhile.
  const loading = kind === "link" && !label && typeof url === "string";
  const date = kind === "date" ? dateValueOf(node) : null;
  // A date opens a picker: say so, and whether it is open, to assistive technology.
  const expanded = useEditorState((state) => !!date && datePickerOf(state)?.pos === getPos());
  const text: string = node.type.spec.leafText?.(node) ?? label;
  const shown = mentionLabel(mentionAttrsOf(node));
  const rest = identifier ? `${identifier} ${shown}` : shown;
  const prefix = text.endsWith(rest) ? text.slice(0, text.length - rest.length) : "";
  return (
    <span
      {...props}
      ref={ref}
      contentEditable={false}
      data-node="mention"
      data-kind={kind}
      data-id={id}
      data-status={status ?? undefined}
      data-selected={selected ? "" : undefined}
      data-loading={loading ? "" : undefined}
      {...(date && { role: "button", "aria-haspopup": "dialog", "aria-expanded": expanded })}
    >
      {icon && (
        <span data-slot="mention-icon" aria-hidden>
          {isPicture(icon) ? <img src={icon} alt="" /> : icon}
        </span>
      )}
      {prefix && <span data-slot="mention-prefix">{prefix}</span>}
      {identifier && <span data-slot="mention-identifier">{identifier} </span>}
      {date ? <RelativeDate value={date} /> : <span data-slot="mention-label">{loading ? linkHost(url) : label}</span>}
    </span>
  );
});
