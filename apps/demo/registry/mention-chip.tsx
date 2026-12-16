"use client";

import { defineFacet, type Extension, facetValue, Priority, union, withPriority } from "@editor-components/core";
import { type MentionAttrs, mentionAttrsOf } from "@editor-components/mentions";
import { MentionView, type MentionViewProps } from "@editor-components/mentions/react";
import { defineNodeComponents, type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { type ComponentType, forwardRef, type ReactNode } from "react";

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

/** The kinds every `defineMentionChips` names, merged, and the last fallback given. */
const chipOptions = defineFacet<MentionChipsOptions, MentionChipsOptions>({
  name: "mentionChips",
  combine: (all) => ({
    kinds: Object.assign({}, ...all.map((o) => o.kinds)),
    fallback: all.reduce<MentionChipsOptions["fallback"]>((last, o) => o.fallback ?? last, undefined),
  }),
});

const MentionChip = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionChip(props, ref) {
  const { kinds, fallback: Fallback = MentionView } = useEditorState((state) => facetValue(state, chipOptions));
  const mention = mentionAttrsOf(props.nodeProps.node);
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
});

/**
 * Mentions drawn as an app's chips: `MentionView`'s slots, with each kind's own icon and label.
 * Over the default mention views, so it goes beside `defineMentions`.
 */
export function defineMentionChips(options: MentionChipsOptions): Extension {
  return union(chipOptions.of(options), withPriority(defineNodeComponents({ mention: MentionChip }), Priority.high));
}
