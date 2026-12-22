"use client";

import { type Extension, Facet, facetValue, Prec, union } from "@editor-components/core";
import { nodeComponents } from "@editor-components/core/binding";
import { type MentionAttrs, mentions } from "@editor-components/mentions";
import { MentionView, type MentionViewProps } from "@editor-components/mentions/react";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import type { ComponentType, ReactNode, Ref } from "react";

/** How a kind of mention is drawn: its icon, and a label in place of its own, each from its attributes. */
export interface MentionChipKind {
  icon?: ((mention: MentionAttrs) => ReactNode) | undefined;
  label?: ((mention: MentionAttrs) => ReactNode) | undefined;
}

export interface MentionChipsOptions {
  /** An app's kinds, by name: `{ issue: { icon: ({ status }) => <StatusIcon status={status} /> } }`. */
  kinds: Readonly<Record<string, MentionChipKind>>;
  /** What draws every other kind, a person's or a date's. Default `MentionView`. */
  fallback?: ComponentType<MentionViewProps> | undefined;
}

/** The kinds every `mentionChips` names, merged, and the last fallback given. */
const chipOptions = Facet.define<MentionChipsOptions, MentionChipsOptions>({
  name: "mentionChips",
  combine: (all) => ({
    kinds: Object.assign({}, ...all.map((o) => o.kinds)),
    fallback: all.reduce<MentionChipsOptions["fallback"]>((last, o) => o.fallback ?? last, undefined),
  }),
});

function MentionChip({ ref, ...props }: NodeViewComponentProps & { ref?: Ref<HTMLSpanElement> | undefined }) {
  const { kinds, fallback: Fallback = MentionView } = useEditorState((state) => facetValue(state, chipOptions));
  const mention = mentions.attrsOf(props.nodeProps.node);
  const kind = kinds[mention.kind];
  if (!kind) return <Fallback {...props} ref={ref} />;
  const label = kind.label?.(mention);
  return (
    <MentionView
      {...props}
      ref={ref}
      iconElement={kind.icon?.(mention)}
      labelElement={label === undefined ? undefined : <span data-slot="mention-label">{label}</span>}
    />
  );
}

/**
 * Mentions drawn as an app's chips: `MentionView`'s slots, with each kind's own icon and label.
 * At the highest precedence, so it replaces `mentions`' view and `dateMentions`' (itself high)
 * wherever it goes.
 */
export function mentionChips(options: MentionChipsOptions): Extension {
  return union(chipOptions.of(options), Prec.highest(nodeComponents.of({ mention: MentionChip })));
}
