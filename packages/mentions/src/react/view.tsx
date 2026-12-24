import { dateLabel, formatDateRange } from "@editor-components/mentions/dates/format";
import { mentions } from "@editor-components/mentions";
import { linkHost, mentionDOMAttrs, mentionLabel } from "#internal";
import { joinProps, type NodeViewComponentProps, useEditorState, useNodeAttributes, useNodeParts } from "@editor-components/react";
import { useIsNodeSelected, useNodePos } from "@handlewithcare/react-prosemirror";
import { forwardRef, type ReactNode } from "react";
import { type ResolvedDateValue, dateMentions } from "@editor-components/mentions/dates";
import { useToday } from "./use-date-picker";

/** Whether an icon is a picture's address rather than an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|\/|\.)/.test(icon);

/** A mention's node view props, and an app's own parts in place of those its attributes give. */
export type MentionViewProps = NodeViewComponentProps & {
  /** In place of the `icon` attribute's emoji or picture: an app's icon for the mention's kind. */
  iconElement?: ReactNode | undefined;
  /** A `[data-slot=mention-label]` element in place of the label's text: a date's words for today, a link's site. */
  labelElement?: ReactNode | undefined;
};

/**
 * A mention reading as its plain text, `[data-node=mention]`, with its prefix, icon, identifier and
 * label as slots; `iconElement` and `labelElement` draw an app's own.
 */
export const MentionView = forwardRef<HTMLSpanElement, MentionViewProps>(function MentionView(
  { nodeProps, children: _, iconElement, labelElement, ...props },
  ref,
) {
  const selected = useIsNodeSelected();
  const { node } = nodeProps;
  const attrs = mentions.attrsOf(node);
  const { kind, label, icon, identifier, url } = attrs;
  // A mention of a web page waits for its title: its host meanwhile.
  const loading = kind === "link" && !label && typeof url === "string";
  const text: string = node.type.spec.leafText?.(node) ?? label;
  const shown = mentionLabel(attrs);
  const rest = identifier ? `${identifier} ${shown}` : shown;
  const prefix = text.endsWith(rest) ? text.slice(0, text.length - rest.length) : "";
  const part = useNodeParts(node);
  return (
    <span
      // One unit on its line: a mention never breaks across two.
      {...joinProps({ ...props, style: { ...props.style, whiteSpace: "nowrap" } }, useNodeAttributes("mention", node))}
      ref={ref}
      contentEditable={false}
      {...mentionDOMAttrs(node)}
      // A label drawn in place of its own (a date's words for today) isn't it: the HTML says what it is.
      {...(labelElement ? { "data-label": label } : null)}
      data-selected={selected ? "" : undefined}
      data-loading={loading ? "" : undefined}
    >
      {(iconElement || icon) && (
        <span {...part("mention-icon")} aria-hidden>
          {iconElement ?? (icon && isPicture(icon) ? <img src={icon} alt="" /> : icon)}
        </span>
      )}
      {prefix && <span {...part("mention-prefix")}>{prefix}</span>}
      {identifier && <span {...part("mention-identifier")}>{identifier} </span>}
      {labelElement ?? <span {...part("mention-label")}>{loading ? linkHost(url) : shown}</span>}
    </span>
  );
});

/**
 * A date mention's day or time, relative to today, as a `<time>`: "Today", "Tomorrow 3:00 PM",
 * "Dec 12"; a range as two, with an arrow between ("Today 3:00 PM → 4:00 PM"). On the server and
 * while the page hydrates, today and the reader's time zone aren't known, so it is the date written
 * out, as in plain text, until the next render.
 */
function RelativeDate({ value }: { value: ResolvedDateValue }) {
  const today = useToday();
  const locale = useEditorState(dateMentions.localeOf);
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
  const { node } = props.nodeProps;
  const date = dateMentions.dateOf(node);
  const pos = useNodePos();
  // A date opens a picker: say so, and whether it is open, to assistive technology.
  const expanded = useEditorState((state) => !!date && dateMentions.pickerOf(state)?.pos === pos);
  if (!date) return <MentionView {...props} ref={ref} />;
  return <MentionView {...props} ref={ref} role="button" aria-haspopup="dialog" aria-expanded={expanded} labelElement={<RelativeDate value={date} />} />;
});
