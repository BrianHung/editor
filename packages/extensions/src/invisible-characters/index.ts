import {
  attributesOf,
  type Command,
  StateEffect,
  plugin,
  requestMeasure,
  changedMapping,
  changedRanges,
  setAttributes,
  skipHistory,
} from "@editor-components/core";

import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceAroundStep, ReplaceStep } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** What an invisible character stands for, as its `data-kind`. */
export type InvisibleCharacter = "space" | "break" | "paragraph";

/** A part of the document. */
interface Range {
  from: number;
  to: number;
}

interface InvisibleCharactersState {
  visible: boolean;
  /**
   * The part drawn, whether they show or not: what is on screen and as much again either side, or
   * `null`, all of it, for a short document or an editor that can't measure what is on screen.
   */
  range: Range | null;
  decorations: DecorationSet;
}

const key = new PluginKey<InvisibleCharactersState>("invisible-characters");
const setVisible = StateEffect.define<boolean>({ name: "setVisible" });
const setRange = StateEffect.define<Range | null>({
  name: "setRange",
  map: (range, mapping) => range && { from: mapping.map(range.from, -1), to: mapping.map(range.to, 1) },
});

/**
 * How much of a document is drawn before the editor has measured what is on screen, and the most
 * drawn whole: a few screens of text. A space each is a decoration and an element, so a long
 * document drawn whole costs as much again as its text.
 */
const FIRST = 10_000;
/** The least drawn either side of what is on screen, so a short scroll needs no redraw. */
const MARGIN = 2_000;

/** Whether invisible characters show. */
const isInvisibleCharacters = (state: EditorState): boolean => !!key.getState(state)?.visible;

/** Show invisible characters, or hide them. */
const setInvisibleCharacters =
  (visible: boolean): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, setVisible.of(visible))));
    return true;
  };

/** Show invisible characters when they are hidden, and hide them when they show. */
const toggleInvisibleCharacters: Command = (state, dispatch) => setInvisibleCharacters(!isInvisibleCharacters(state))(state, dispatch);

/** Options for `invisibleCharacters`. */
export interface InvisibleCharactersOptions {
  /** Whether they show from the start. Default true. */
  visible?: boolean | undefined;
}

const glyph = (kind: InvisibleCharacter) => (view: EditorView) => {
  const span = view.dom.ownerDocument.createElement("span");
  span.dataset.slot = "editor-invisible-character";
  span.dataset.kind = kind;
  span.setAttribute("aria-hidden", "true");
  span.style.cssText = "pointer-events: none; user-select: none";
  setAttributes(span, attributesOf(view.state, "editor-invisible-character", view.state.doc));
  return span;
};
const breakGlyph = glyph("break");
const paragraphGlyph = glyph("paragraph");
const space = { "data-slot": "editor-invisible-character", "data-kind": "space", style: "pointer-events: none; user-select: none" };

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

/** The decorations of every textblock in `range` of `doc`, or in all of it. */
function decorateIn(doc: Node, range: Range | null): Decoration[] {
  const decorations: Decoration[] = [];
  doc.nodesBetween(range?.from ?? 0, Math.min(range?.to ?? doc.content.size, doc.content.size), (node, pos) => {
    if (!node.isTextblock) return true;
    decorations.push(...decorate(node, pos));
    return false;
  });
  return decorations;
}

/** Whether a step can add or remove a space or a line break: marks and attributes move no text. */
const movesText = (tr: Transaction) => tr.steps.some((step) => step instanceof ReplaceStep || step instanceof ReplaceAroundStep);

/**
 * The set after `tr`: mapped, and the textblocks in `range` that its steps wrote drawn again. Mapped
 * through `changedMapping`, so another peer's keystroke that y-prosemirror brings in as the whole
 * document replaced moves the set rather than emptying it, and redraws one block.
 */
function update(decorations: DecorationSet, tr: Transaction, range: Range | null): DecorationSet {
  const { doc } = tr;
  let set = decorations.map(changedMapping(tr), doc);
  if (!movesText(tr)) return set;
  for (const changed of changedRanges([tr])) {
    const from = Math.max(range?.from ?? 0, changed.from - 1);
    const to = Math.min(range?.to ?? doc.content.size, changed.to + 1, doc.content.size);
    if (from > to) continue;
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return true;
      set = set.remove(set.find(pos + 1, pos + node.nodeSize - 1)).add(doc, decorate(node, pos));
      return false;
    });
  }
  return set;
}

/** `range` after `tr`, grown by what was typed at its ends. */
function mapRange(range: Range | null, tr: Transaction): Range | null {
  if (!range || !tr.docChanged) return range;
  const mapping = changedMapping(tr);
  return { from: mapping.map(range.from, -1), to: Math.min(mapping.map(range.to, 1), tr.doc.content.size) };
}

/**
 * The part of the document on screen: from the editor's line at the top of the window to the one at
 * its bottom. `null` when the editor has no layout to measure (a test's DOM, or the editor hidden),
 * and `undefined` when none of it is on screen.
 */
function onScreen(view: EditorView): Range | null | undefined {
  const rect = view.dom.getBoundingClientRect();
  if (!rect.height) return null;
  const top = Math.max(rect.top, 0);
  const bottom = Math.min(rect.bottom, view.dom.ownerDocument.defaultView?.innerHeight ?? rect.bottom);
  if (bottom <= top) return undefined;
  const left = rect.left + rect.width / 2;
  const from = view.posAtCoords({ left, top: top + 1 })?.pos;
  const to = view.posAtCoords({ left, top: bottom - 1 })?.pos;
  return from === undefined || to === undefined ? undefined : { from: Math.min(from, to), to: Math.max(from, to) };
}

/**
 * Follows what is on screen: after a scroll, a resize or an edit, once a frame, it measures, and when
 * the part on screen isn't all drawn, draws it and as much again either side. Only a document longer
 * than `FIRST` is ever drawn in part.
 */
function followScreen(view: EditorView) {
  const win = view.dom.ownerDocument.defaultView;
  const schedule = () =>
    requestMeasure(view, {
      key: followScreen,
      read: (view) => {
        const state = key.getState(view.state);
        if (!state?.visible) return undefined;
        const seen = onScreen(view);
        if (seen === undefined) return undefined;
        const { range } = state;
        const size = view.state.doc.content.size;
        // A short document, or one with no layout to go by, is drawn whole.
        if (seen === null || size <= FIRST) return range === null ? undefined : null;
        if (range && seen.from >= range.from && seen.to <= range.to) return undefined;
        const margin = Math.max(seen.to - seen.from, MARGIN);
        return { from: Math.max(0, seen.from - margin), to: Math.min(size, seen.to + margin) };
      },
      write: (range, view) => {
        if (range !== undefined) view.dispatch(skipHistory(StateEffect.add(view.state.tr, setRange.of(range))));
      },
    });
  win?.addEventListener("scroll", schedule, { capture: true, passive: true });
  win?.addEventListener("resize", schedule, { passive: true });
  schedule();
  return {
    update(view: EditorView, prev: EditorState) {
      if (view.state.doc !== prev.doc || isInvisibleCharacters(view.state) !== isInvisibleCharacters(prev)) schedule();
    },
    destroy() {
      win?.removeEventListener("scroll", schedule, { capture: true });
      win?.removeEventListener("resize", schedule);
    },
  };
}

/**
 * Spaces, line breaks and paragraph ends shown as ·, ¬ and ¶,
 * `[data-slot="editor-invisible-character"]` decorations with a `data-kind`.
 */
export function invisibleCharacters({ visible = true }: InvisibleCharactersOptions = {}) {
  return plugin.of(
    new Plugin<InvisibleCharactersState>({
      key,
      state: {
        init: (_config, { doc }) => {
          const range = doc.content.size > FIRST ? { from: 0, to: FIRST } : null;
          return { visible, range, decorations: visible ? DecorationSet.create(doc, decorateIn(doc, range)) : DecorationSet.empty };
        },
        apply(tr, value) {
          const visible = StateEffect.valuesOf(tr, setVisible).at(-1) ?? value.visible;
          const moved = StateEffect.valuesOf(tr, setRange).at(-1);
          const range = moved === undefined ? mapRange(value.range, tr) : moved;
          if (!visible) return value.visible || range !== value.range ? { visible, range, decorations: DecorationSet.empty } : value;
          // Shown, or another part on screen: draw it afresh.
          if (!value.visible || moved !== undefined) return { visible, range, decorations: DecorationSet.create(tr.doc, decorateIn(tr.doc, range)) };
          return tr.docChanged ? { visible, range, decorations: update(value.decorations, tr, range) } : value;
        },
      },
      view: followScreen,
      props: {
        decorations: (state) => key.getState(state)?.decorations,
      },
    }),
  );
}

/** Whether the invisible characters are shown. */
invisibleCharacters.isVisible = isInvisibleCharacters;

/** Show or hide the invisible characters: `invisibleCharacters.set(visible)`. */
invisibleCharacters.set = setInvisibleCharacters;

/** Show the invisible characters when they are hidden, and hide them when they are shown. */
invisibleCharacters.toggle = toggleInvisibleCharacters;
