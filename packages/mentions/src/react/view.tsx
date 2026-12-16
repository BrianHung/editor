import { mentionAttrsOf } from "@editor-components/mentions";
import { linkHost, mentionDOMAttrs, mentionLabel } from "#internal";
import type { NodeViewComponentProps } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef, type ReactNode } from "react";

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
      {(iconElement || icon) && (
        <span data-slot="mention-icon" aria-hidden>
          {iconElement ?? (icon && isPicture(icon) ? <img src={icon} alt="" /> : icon)}
        </span>
      )}
      {prefix && <span data-slot="mention-prefix">{prefix}</span>}
      {identifier && <span data-slot="mention-identifier">{identifier} </span>}
      {labelElement ?? <span data-slot="mention-label">{loading ? linkHost(url) : shown}</span>}
    </span>
  );
});
