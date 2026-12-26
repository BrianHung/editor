import { Command, Facet, nodeAttr, Prec, type Extension } from "@editor-components/core";
import type { Node, NodeType } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";

const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

const isAlignment = (value: unknown): value is Alignment => ALIGNMENTS.some((alignment) => alignment === value);

/** A textblock's alignment, or null at the start, as text reads, and for a block that takes none. */
const alignmentOf = (node: Node): Alignment | null => (isAlignment(node.attrs.align) ? node.attrs.align : null);

/** Options for `textAlign`. */
export interface TextAlignOptions {
  /** The textblocks that can be aligned. Default paragraphs and headings. */
  types?: readonly string[] | undefined;
}

/** The node types `textAlign` gives an alignment, by name: another node's `align` (an image's) is its own. */
const alignedType = Facet.define<readonly string[], ReadonlySet<string>>({ name: "alignedType", combine: (inputs) => new Set(inputs.flat()) });

/**
 * Align the selected textblocks, or put them back to the start with null. Where they are aligned so
 * already it still applies, dispatching nothing, so its keys (⌘⇧R) never reach the browser.
 */
const alignTo =
  (align: Alignment | null): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const aligned = alignedType.get(state);
    let applies = false;
    const changed: number[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return true;
      if (aligned.has(node.type.name)) {
        applies = true;
        if (alignmentOf(node) !== align) changed.push(pos);
      }
      return false;
    });
    if (!applies) return false;
    if (dispatch && changed.length) {
      const tr = state.tr;
      for (const pos of changed) tr.setNodeAttribute(pos, "align", align);
      dispatch(tr);
    }
    return true;
  };

const KEYS: Record<Alignment, string> = { left: "Mod-Shift-l", center: "Mod-Shift-e", right: "Mod-Shift-r", justify: "Mod-Shift-j" };

/** One named command per alignment, made when first asked for, so `textAlign.set("right")` is always the same value. */
const named = new Map<Alignment | null, Command.Named>();

/** The named command that aligns the selected textblocks so (⌘⇧L, ⌘⇧E, ⌘⇧R, ⌘⇧J), or with null puts them back, on no key. */
function setTextAlign(align: Alignment | null): Command.Named {
  let command = named.get(align);
  if (!command) {
    const name = align ? `align${align[0]?.toUpperCase()}${align.slice(1)}` : "clearTextAlign";
    command = Command.define({ name, keys: align ? [KEYS[align]] : [], prec: Prec.default, fallback: alignTo(align) });
    named.set(align, command);
  }
  return command;
}

/** The alignment of the textblock the selection starts in: null for the start, as text reads. */
const textAlignOf = (state: EditorState): Alignment | null => alignmentOf(state.selection.$from.parent);

/**
 * Left, center, right and justified paragraphs and headings: an `align` attribute, written as
 * `text-align`. ⌘⇧L, ⌘⇧E, ⌘⇧R and ⌘⇧J set it, and `textAlign.set(null)` clears it.
 */
export function textAlign({ types = ["paragraph", "heading"] }: TextAlignOptions = {}): Extension {
  return [
    alignedType.of(types),
    nodeAttr.of({
      type: (type: NodeType) => types.includes(type.name),
      attr: "align",
      default: null,
      toDOM: (value) => (isAlignment(value) ? { style: `text-align: ${value}` } : null),
      parseDOM: (dom) => (isAlignment(dom.style.textAlign) ? dom.style.textAlign : null),
    }),
    ...ALIGNMENTS.map((align) => setTextAlign(align).keyBinding),
  ];
}

/**
 * Align the selected textblocks, or put them back to the start with null: a named command for each,
 * so `textAlign.set("center").keys(["Mod-Alt-e"])` moves its key.
 */
textAlign.set = setTextAlign;

/** The alignment of the textblock the selection starts in: null for the start, as text reads. */
textAlign.alignmentOf = textAlignOf;
