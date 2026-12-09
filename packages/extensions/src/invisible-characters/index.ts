import { addEffects, defineEffect, definePlugin, effectOf } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** What an invisible character stands for, as its `data-kind`. */
export type InvisibleCharacter = "space" | "break" | "paragraph";

interface InvisibleCharactersState {
  visible: boolean;
  decorations: DecorationSet;
}

const key = new PluginKey<InvisibleCharactersState>("invisible-characters");
const setVisible = defineEffect<boolean>();

/** Whether invisible characters show. */
export const isInvisibleCharacters = (state: EditorState): boolean => !!key.getState(state)?.visible;

/** Show invisible characters, or hide them. */
export const setInvisibleCharacters =
  (visible: boolean): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(addEffects(state.tr, setVisible.of(visible)));
    return true;
  };

/** Show invisible characters when they are hidden, and hide them when they show. */
export const toggleInvisibleCharacters = (): Command => (state, dispatch) => setInvisibleCharacters(!isInvisibleCharacters(state))(state, dispatch);

/** Options for `defineInvisibleCharacters`. */
export interface InvisibleCharactersOptions {
  /** Whether they show from the start. Default true. */
  visible?: boolean;
}

const glyph = (kind: InvisibleCharacter) => () => {
  const span = document.createElement("span");
  span.dataset.slot = "editor-invisible-character";
  span.dataset.kind = kind;
  span.setAttribute("aria-hidden", "true");
  return span;
};
const breakGlyph = glyph("break");
const paragraphGlyph = glyph("paragraph");
const space = { "data-slot": "editor-invisible-character", "data-kind": "space" };

/** The decorations for one textblock at `pos`: each space, each line break, and its end. */
function decorate(block: Node, pos: number): Decoration[] {
  const decorations: Decoration[] = [];
  block.forEach((child, offset) => {
    const start = pos + 1 + offset;
    if (child.isText) {
      const text = child.text ?? "";
      for (let i = text.indexOf(" "); i >= 0; i = text.indexOf(" ", i + 1)) decorations.push(Decoration.inline(start + i, start + i + 1, space));
    } else if (child.type === block.type.schema.linebreakReplacement) {
      decorations.push(Decoration.widget(start, breakGlyph, { side: 1, key: "break", marks: [], ignoreSelection: true }));
    }
  });
  decorations.push(Decoration.widget(pos + block.nodeSize - 1, paragraphGlyph, { side: 1, key: "paragraph", marks: [], ignoreSelection: true }));
  return decorations;
}

function decorateBetween(doc: Node, from: number, to: number): Decoration[] {
  const decorations: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    decorations.push(...decorate(node, pos));
    return false;
  });
  return decorations;
}

/** The ranges of `tr.doc` its steps touched. */
function changedRanges(tr: Transaction): [number, number][] {
  const ranges: [number, number][] = [];
  tr.mapping.maps.forEach((map, i) => {
    const after = tr.mapping.slice(i + 1);
    map.forEach((_oldFrom, _oldTo, from, to) => {
      ranges.push([after.map(from, -1), after.map(to, 1)]);
    });
  });
  return ranges;
}

/** Redraw only the textblocks a transaction touched; the rest of the set is mapped. */
function update(decorations: DecorationSet, tr: Transaction): DecorationSet {
  let set = decorations.map(tr.mapping, tr.doc);
  const { doc } = tr;
  for (const [changedFrom, changedTo] of changedRanges(tr)) {
    const from = Math.max(0, changedFrom - 1);
    const to = Math.min(doc.content.size, changedTo + 1);
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return true;
      set = set.remove(set.find(pos + 1, pos + node.nodeSize - 1)).add(doc, decorate(node, pos));
      return false;
    });
  }
  return set;
}

/**
 * Shows spaces as ·, line breaks as ¬ and the end of each paragraph as ¶, as decorations: the
 * document never changes. Each is a `[data-slot="editor-invisible-character"]` with a `data-kind`
 * of `space`, `break` or `paragraph`, which `content.css` draws in
 * `--editor-invisible-characters-color`. A transaction redraws only the blocks it touched. Show and
 * hide them with `setInvisibleCharacters(visible)` or `toggleInvisibleCharacters()`.
 */
export function defineInvisibleCharacters({ visible = true }: InvisibleCharactersOptions = {}) {
  return definePlugin(
    new Plugin<InvisibleCharactersState>({
      key,
      state: {
        init: (_config, state) => ({
          visible,
          decorations: visible ? DecorationSet.create(state.doc, decorateBetween(state.doc, 0, state.doc.content.size)) : DecorationSet.empty,
        }),
        apply(tr, value) {
          const next = effectOf(tr, setVisible) ?? value.visible;
          if (!next) return next === value.visible ? value : { visible: false, decorations: DecorationSet.empty };
          if (!value.visible) return { visible: true, decorations: DecorationSet.create(tr.doc, decorateBetween(tr.doc, 0, tr.doc.content.size)) };
          return tr.docChanged ? { visible: true, decorations: update(value.decorations, tr) } : value;
        },
      },
      props: {
        decorations: (state) => key.getState(state)?.decorations,
      },
    }),
  );
}
