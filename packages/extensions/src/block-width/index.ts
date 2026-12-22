import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { type Command, type Extension, Facet, facetValue, nodeAttr, plugin, union } from "@editor-components/core";
import { changedMapping, changedRanges, editorError } from "@editor-components/core/internal";

/**
 * How wide a block sits on a page, past its text column: `"wide"`, a little wider than the text, or
 * `"full"`, across the page. A block in the column has none. The DOM gets it as `data-layout`, which a
 * page's layout reads (a block outside a page stays in its column).
 */
export type BlockWidth = "wide" | "full";

const widthsAll: readonly BlockWidth[] = ["wide", "full"];

const isBlockWidth = (value: unknown): value is BlockWidth => value === "wide" || value === "full";

const blockWidthOf = (node: Node): BlockWidth | null => (isBlockWidth(node.attrs.layout) ? node.attrs.layout : null);

/** `data-layout` for a block's DOM, or nothing in the column. */
const blockWidthAttrs = (width: unknown): Record<string, string> => (isBlockWidth(width) ? { "data-layout": width } : {});

/** The node types that take a width, and which widths each takes. */
type WidthInput = { type: string; widths: readonly BlockWidth[] };
const blockWidthFacet: Facet<WidthInput> = Facet.define<WidthInput>({
  name: "blockWidth",
  enables: (self) =>
    plugin.compute([self], (ctx) => {
      const types = new Set(ctx.facet(self).map((w) => w.type));
      // The attribute goes on the node view's own element too, whatever draws it: a decoration.
      const decoration = (node: Node, pos: number) => {
        const width = types.has(node.type.name) ? blockWidthOf(node) : null;
        return width ? Decoration.node(pos, pos + node.nodeSize, { "data-layout": width }) : null;
      };
      const decorate = (doc: Node) => {
        const decorations: Decoration[] = [];
        doc.forEach((node, pos) => {
          const found = decoration(node, pos);
          if (found) decorations.push(found);
        });
        return DecorationSet.create(doc, decorations);
      };
      const key = new PluginKey<DecorationSet>("blockWidth");
      return new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => decorate(state.doc),
          // Mapped (through `changedMapping`, so a whole-document replace keeps the rest), and the
          // top-level blocks the edit wrote decorated again.
          apply(tr, set) {
            if (!tr.docChanged) return set;
            set = set.map(changedMapping(tr), tr.doc);
            for (const { from, to } of changedRanges([tr])) {
              const add: Decoration[] = [];
              let start = from;
              let end = to;
              tr.doc.nodesBetween(from, to, (node, pos) => {
                start = Math.min(start, pos);
                end = Math.max(end, pos + node.nodeSize);
                const found = decoration(node, pos);
                if (found) add.push(found);
                return false;
              });
              set = set.remove(set.find(start, end).filter((d) => d.from >= start && d.to <= end)).add(tr.doc, add);
            }
            return set;
          },
        },
        props: { decorations: (state) => key.getState(state) },
      });
    }),
});

/** Options for `blockWidth`. */
export interface BlockWidthOptions {
  /** The node type that takes a width. */
  type: string;
  /** The widths it takes. Default both. */
  widths?: readonly BlockWidth[] | undefined;
}

/**
 * Lets a top-level block of `type` sit wider than the page's text column: a `layout` attribute,
 * `null` (the column), `"wide"` or `"full"`, written and read as `data-layout`. Each package declares
 * its own blocks' widths; `blockWidth.set` changes one.
 */
export function blockWidth({ type, widths = widthsAll }: BlockWidthOptions): Extension {
  return union(
    blockWidthFacet.of({ type, widths }),
    nodeAttr.of({
      type,
      attr: "layout",
      default: null,
      validate: (value: unknown) => {
        if (value !== null && !(isBlockWidth(value) && widths.includes(value)))
          throw editorError("extensions/invalid-block-width", `A ${type} can't be ${String(value)} wide`, { kind: RangeError });
      },
      toDOM: (value) => blockWidthAttrs(value),
      parseDOM: (dom) => {
        const value = dom.getAttribute("data-layout");
        return isBlockWidth(value) && widths.includes(value) ? value : null;
      },
    }),
  );
}

/** Whether `node` can take `width`: null always, and a width its type's `blockWidth` lists. */
const takesWidth = (state: EditorState, node: Node, width: BlockWidth | null) =>
  width === null || facetValue(state, blockWidthFacet).some((input) => input.type === node.type.name && input.widths.includes(width));

/** The top-level block the selection is in, or that it selects. */
function selectedBlock({ selection }: EditorState): number | null {
  const { $from } = selection;
  return $from.depth ? $from.before(1) : selection instanceof NodeSelection ? selection.from : null;
}

const setBlockWidth =
  (width: BlockWidth | null, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? selectedBlock(state);
    if (at === null) return false;
    const node = state.doc.nodeAt(at);
    if (!node || !("layout" in node.attrs) || state.doc.resolve(at).depth !== 0) return false;
    if (blockWidthOf(node) === width || !takesWidth(state, node, width)) return false;
    dispatch?.(state.tr.setNodeAttribute(at, "layout", width));
    return true;
  };

/** How wide a block sits past the text column, or null in the column (or for a block that takes no width). */
blockWidth.widthOf = blockWidthOf;

/**
 * Set the width of the top-level block at `pos`, the selection's by default, or put it back in the
 * column with null. Fails where the block takes no such width or has it already.
 */
blockWidth.set = setBlockWidth;
