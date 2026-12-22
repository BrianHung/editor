import { type Extension, facetValue, plugins, Prec, union } from "@editor-components/core";
import { isInCode, sameFor } from "@editor-components/core/internal";
import { Fragment, type Schema, Slice } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import type { ColorResolver, Palette } from "../color";
import { clipboardSerializer, clipboardText, type PlainText } from "./copy";
import { parsersOf, pastedBlockParsers, pastedInlineParsers, pasteSourceReaders } from "./pasted-blocks";
import { normalizePastedHTML, type TableText } from "./paste";

export type { PlainText } from "./copy";
export type { TableText } from "./paste";
export type {
  PasteSource,
  PasteSources,
  PastedBlock,
  PastedBlockParser,
  PastedBlockContext,
  PastedInlineParser,
  PasteSourceParsers,
  PasteSourceReader,
} from "./pasted-blocks";

/** Slices ProseMirror read from a paste's plain text (⌘⇧V pastes it so), which a source's blocks stay out of. */
const plainPastes = new WeakSet<Slice>();
/** A source's blocks handed back to the view as HTML, which comes back through `handlePaste` with the same event. */
const pasting = new WeakSet<Event>();

/** Which lists a schema has: flat ones when it has a node of prosemirror-flat-list's group. */
const listsOf = (schema: Schema) => (Object.values(schema.nodes).some((type) => type.isInGroup("flatList")) ? "flat" : "nested");

/**
 * Pasted blocks keep their kind: only a plain paragraph opens into the line it lands in. A heading,
 * a list or a quote first in what was pasted starts a block of its own after the line's text, as
 * Notion's paste does, rather than giving its words to that line. Part of one block (words copied
 * from a heading) is still just its words.
 */
function keepPastedBlocks(slice: Slice, schema: Schema): Slice {
  const { content, openStart, openEnd } = slice;
  if (!openStart || (openStart === 1 && content.firstChild?.type === schema.nodes.paragraph)) return slice;
  // Part of one block: a chain of only children, open at both ends, down to a textblock.
  let inside = content;
  for (let depth = 0; depth < Math.min(openStart, openEnd) && inside.childCount === 1; depth++) {
    const only = inside.firstChild;
    if (!only || only.isTextblock) return slice;
    inside = only.content;
  }
  return new Slice(closeStart(content, openStart), 0, openEnd);
}

/**
 * `content` closed at its start `depth` levels down: each node on its left edge, which may have been
 * cut through (a list whose first item was left behind, a toggle heading without its heading), gets
 * what its type needs before the rest, so the slice stays valid once it's no longer open.
 */
function closeStart(content: Fragment, depth: number): Fragment {
  const first = content.firstChild;
  if (!first || depth === 0) return content;
  const inner = closeStart(first.content, depth - 1);
  const filled = first.type.contentMatch.fillBefore(inner, true) ?? Fragment.empty;
  return content.replaceChild(0, first.copy(filled.append(inner)));
}

/** Options for `clipboard`. */
export interface ClipboardOptions {
  /**
   * How copied HTML writes colors, for apps that don't have your palette's CSS: a resolver, or a
   * palette and the scheme to write (`{ palette, scheme: "light" }`), as `colorSerializer` takes them.
   * Default: as the editor draws them, which is `var(--editor-color-…)` for a palette's names.
   */
  colors?: ColorResolver | { palette: Palette; scheme: "light" | "dark" } | undefined;
  /**
   * Copied plain text: `"blocks"`, the words, blocks a blank line apart (the default), or `"lines"`,
   * a line per block and list items with their markers (`- `, `1. `), as a message box has its text.
   */
  plainText?: PlainText | undefined;
  /**
   * How a table pasted into an editor without tables comes in: `"markdown"`, a Markdown table (the
   * default), or `"lines"`, a line per row, its cells a tab apart, as a spreadsheet copies one.
   */
  tableText?: TableText | undefined;
}

// Each part is made once for each set of options, so the feature added twice adds the same parts.

/** Copied plain text, at the lowest priority, so any other extension's (Markdown's `markdownCopy`, math's) is used instead. */
const textOut = sameFor(
  (plainText: PlainText): Extension =>
    Prec.lowest(
      plugins.of(() => new Plugin({ props: { clipboardTextSerializer: (slice, view) => clipboardText(slice, plainText, view.state.selection.$from) } })),
    ),
);
/** Pasted HTML read as blocks, and copied blocks written as HTML. */
const htmlIn = sameFor(
  (colors: ClipboardOptions["colors"], tableText: TableText): Extension =>
    plugins.of(
      ({ schema }) =>
        new Plugin({
          props: {
            transformPasted: (slice, view) => keepPastedBlocks(slice, view.state.schema),
            transformPastedHTML: (html, view) =>
              normalizePastedHTML(html, view.dom.ownerDocument, { lists: listsOf(view.state.schema), tables: !!view.state.schema.nodes.table, tableText }),
            clipboardSerializer: clipboardSerializer(schema, colors),
            handlePaste(view, event, slice) {
              const data = event.clipboardData;
              if (!data || plainPastes.has(slice) || pasting.has(event) || isInCode(view.state.selection.$from)) return false;
              const html = sourceHTML(view.state, data, view.dom.ownerDocument);
              if (!html) return false;
              pasting.add(event);
              return view.pasteHTML(html, event);
            },
          },
        }),
    ),
);
/** Plain pastes marked, last of the paste's transforms, so the slice marked is the one `handlePaste` is given. */
const plain = Prec.lowest(
  plugins.of(
    new Plugin({
      props: {
        transformPasted(slice, _view, plain) {
          if (plain) plainPastes.add(slice);
          return slice;
        },
      },
    }),
  ),
);

/**
 * Copy and paste with Word, Google Docs and other editors' HTML, keeping their lists, marks, to-dos,
 * toggles, callouts, code and tables (as text, a Markdown table or tab-separated lines, in an editor
 * without tables); pasted colors go through `colors`. An editor's own clipboard format for blocks is
 * read first by a `clipboard.sourceReaders` entry, the block-JSON format by `blockJSON` from `./clipboard/block-json`.
 */
export function clipboard({ colors, plainText = "blocks", tableText = "markdown" }: ClipboardOptions = {}) {
  return union(htmlIn(colors, tableText), textOut(plainText), plain);
}

/** The clipboard's blocks as HTML, read by the first source whose data is on it and reads. */
function sourceHTML(state: EditorState, data: DataTransfer, doc: Document): string | null {
  for (const reader of facetValue(state, pasteSourceReaders)) {
    const text = data.getData(reader.type);
    const html = text ? reader.toHTML(text, doc, state) : null;
    if (html) return html;
  }
  return null;
}

/** The readers of other editors' own clipboard formats for blocks, each its source's: `blockJSON` reads the block-JSON format. */
clipboard.sourceReaders = pasteSourceReaders;

/** Parsers of a source's blocks, each of one kind, ahead of the source's own. */
clipboard.blockParsers = pastedBlockParsers;

/** Parsers of a source's inline content, each of one kind, ahead of the source's own. */
clipboard.inlineParsers = pastedInlineParsers;

/** A source's parsers in `state`: those given to `clipboard.blockParsers` and `inlineParsers`, then its own. */
clipboard.parsersOf = parsersOf;
