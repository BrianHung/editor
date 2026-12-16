import { mentionAttrsOf } from "@editor-components/mentions";
import { linkHost, mentionDOMAttrs, mentionLabel } from "#internal";
import type { NodeViewComponentProps } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef, type ReactNode } from "react";

/** Whether an icon is a picture's address rather than an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|\/|\.)/.test(icon);

/** What `MentionView` draws, and what `DateMentionView` draws for a date: a label of its own in place of the text. */
export type MentionChipProps = NodeViewComponentProps & { labelElement?: ReactNode | undefined };

/** A mention's chip, with `labelElement` (a `[data-slot=mention-label]` element) in place of its label's text when given. */
export const MentionChip = forwardRef<HTMLSpanElement, MentionChipProps>(function MentionChip({ nodeProps, children: _, labelElement, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { node } = nodeProps;
  const attrs = mentionAttrsOf(node);
  const { kind, label, icon, identifier, url } = attrs;
  // A mention of a web page waits for its title: its host meanwhile.
  const loading = kind === "link" && !label && typeof url === "string";
  const text: string = node.type.spec.leafText?.(node) ?? label;
  const shown = mentionLabel(attrs);
  const rest = identifier ? `${identifier} ${shown}` : shown;
  const prefix = text.endsWith(rest) ? text.slice(0, text.length - rest.length) : "";
  return (
    <span
      {...props}
      ref={ref}
      contentEditable={false}
      {...mentionDOMAttrs(node)}
      // A label drawn in place of its own (a date's words for today) isn't it: the HTML says what it is.
      {...(labelElement ? { "data-label": label } : null)}
      data-selected={selected ? "" : undefined}
      data-loading={loading ? "" : undefined}
    >
      {icon && (
        <span data-slot="mention-icon" aria-hidden>
          {isPicture(icon) ? <img src={icon} alt="" /> : icon}
        </span>
      )}
      {prefix && <span data-slot="mention-prefix">{prefix}</span>}
      {identifier && <span data-slot="mention-identifier">{identifier} </span>}
      {labelElement ?? <span data-slot="mention-label">{loading ? linkHost(url) : shown}</span>}
    </span>
  );
});

/** A mention reading as its plain text, `[data-node=mention]`, with its prefix, icon, identifier and label as slots. */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView(props, ref) {
  return <MentionChip {...props} ref={ref} />;
});
