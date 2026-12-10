import { dateLabel, datePickerOf, formatDate, mentionAttrsOf, mentionLocaleOf } from "@editor-components/mentions";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";
import { useToday } from "./use-today";

/** Whether an icon is a picture's address rather than an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|\/|\.)/.test(icon);

/**
 * A date mention's day, relative to today, as a `<time>`: "Today", "Tomorrow", "Dec 12". On the
 * server and while the page hydrates, today isn't known (the server's time zone isn't the reader's),
 * so it is the day written out, as in plain text, until the next render.
 */
function RelativeDate({ date }: { date: string }) {
  const today = useToday();
  const locale = useEditorState(mentionLocaleOf);
  return (
    <time data-mention-label="" dateTime={date}>
      {today ? formatDate(date, { today, locale }) : dateLabel(date)}
    </time>
  );
}

/**
 * A mention, reading as its plain text (`@Ada Lovelace`, `ENG-123 Menus open at the caret`).
 * Unstyled: `[data-mention]`, with `data-kind`, `data-id`, `data-status` when set, and
 * `data-selected` while it is the selected node. Inside it, its prefix (`@`) is
 * `[data-mention-prefix]`, its icon `[data-mention-icon]` (an emoji, or an `<img>` for a URL), its
 * identifier `[data-mention-identifier]` and its label `[data-mention-label]`. A date mention's label
 * is a `<time>` with the day relative to today ("Today", "Tomorrow", "Dec 12"), in the locale
 * `defineMentions({ locale })` was given, which changes as the day does; the mention is a button that
 * opens its picker, with `aria-haspopup="dialog"` and `aria-expanded`.
 */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView({ nodeProps, children: _, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { node, getPos } = nodeProps;
  const { id, kind, label, icon, identifier, status } = node.attrs;
  const date = kind === "date" ? mentionAttrsOf(node).date : null;
  // A date opens a picker: say so, and whether it is open, to assistive technology.
  const expanded = useEditorState((state) => !!date && datePickerOf(state)?.pos === getPos());
  const text: string = node.type.spec.leafText?.(node) ?? label;
  const rest = identifier ? `${identifier} ${label}` : label;
  const prefix = text.endsWith(rest) ? text.slice(0, text.length - rest.length) : "";
  return (
    <span
      {...props}
      ref={ref}
      contentEditable={false}
      data-mention=""
      data-kind={kind}
      data-id={id}
      data-status={status ?? undefined}
      data-selected={selected ? "" : undefined}
      {...(date && { role: "button", "aria-haspopup": "dialog", "aria-expanded": expanded })}
    >
      {icon && (
        <span data-mention-icon="" aria-hidden>
          {isPicture(icon) ? <img src={icon} alt="" /> : icon}
        </span>
      )}
      {prefix && <span data-mention-prefix="">{prefix}</span>}
      {identifier && <span data-mention-identifier="">{identifier} </span>}
      {date ? <RelativeDate date={date} /> : <span data-mention-label="">{label}</span>}
    </span>
  );
});
