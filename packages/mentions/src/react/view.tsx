import { mentionAttrsOf, mentionLabel } from "@editor-components/mentions";
import { linkHost } from "#internal";
import type { NodeViewComponentProps } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef, type ReactNode } from "react";

/** Whether an icon is a picture's address rather than an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|\/|\.)/.test(icon);

/** What `MentionView` draws, and what `DateMentionView` draws for a date: a label of its own in place of the text. */
export type MentionChipProps = NodeViewComponentProps & { labelElement?: ReactNode };

/** A mention's chip, with `labelElement` (a `[data-slot=mention-label]` element) in place of its label's text when given. */
export const MentionChip = forwardRef<HTMLSpanElement, MentionChipProps>(function MentionChip({ nodeProps, children: _, labelElement, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { node } = nodeProps;
  const { id, kind, label, icon, identifier, status, url } = node.attrs;
  // A mention of a web page waits for its title: its host meanwhile.
  const loading = kind === "link" && !label && typeof url === "string";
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
    >
      {icon && (
        <span data-slot="mention-icon" aria-hidden>
          {isPicture(icon) ? <img src={icon} alt="" /> : icon}
        </span>
      )}
      {prefix && <span data-slot="mention-prefix">{prefix}</span>}
      {identifier && <span data-slot="mention-identifier">{identifier} </span>}
      {labelElement ?? <span data-slot="mention-label">{loading ? linkHost(url) : label}</span>}
    </span>
  );
});

/**
 * A mention, reading as its plain text (`@Ada Lovelace`, `ENG-123 Menus open at the caret`).
 * Unstyled: `[data-node=mention]`, with `data-kind`, `data-id`, `data-status` when set,
 * `data-selected` while it is the selected node, and `data-loading` while a mention of a web page
 * (`kind: "link"`) waits for its title, showing its address's host. Inside it, its prefix (`@`) is
 * `[data-slot=mention-prefix]`, its icon `[data-slot=mention-icon]` (an emoji, or an `<img>` for a URL), its
 * identifier `[data-slot=mention-identifier]` and its label `[data-slot=mention-label]`. A date mention
 * shows its date written out, as in plain text; `DateMentionView` shows it relative to today.
 */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView(props, ref) {
  return <MentionChip {...props} ref={ref} />;
});
