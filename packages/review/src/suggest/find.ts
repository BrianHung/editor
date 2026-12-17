// The suggestions in a document, kept as it changes.
import { changedMapping, changedRanges } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { isSuggestionKind, type SuggestionKind, suggestionAttrsOf } from "./marks";

/**
 * A suggestion in the document: its id, what it does, and the range it covers (all its pieces, end
 * to end). It puts content in, takes it out, replaces it, or only formats it: a mark or an attribute
 * changed, or the same text taken out and put back otherwise marked or in other blocks.
 */
export interface Suggestion {
  id: string;
  kind: "insert" | "delete" | "replace" | "format";
  from: number;
  to: number;
}

/**
 * A node carrying a suggestion's mark: its range, and the id as the mark stores it (a number for
 * ids made by default elsewhere, else the string).
 */
interface Piece {
  id: string;
  stored: string | number;
  kind: SuggestionKind;
  from: number;
  to: number;
  text: string;
}

/** The suggestions in a document: each node carrying a suggestion's mark, and the suggestions they make up. */
interface Found {
  pieces: readonly Piece[];
  suggestions: readonly Suggestion[];
}

/** The pieces of the nodes in `from`–`to` of `doc`, and of those around it. */
function piecesIn(doc: Node, from: number, to: number): Piece[] {
  const out: Piece[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    for (const mark of node.marks) {
      const kind = mark.type.name;
      if (isSuggestionKind(kind))
        out.push({
          id: String(suggestionAttrsOf(mark).id),
          stored: suggestionAttrsOf(mark).id,
          kind,
          from: pos,
          to: pos + node.nodeSize,
          text: node.textContent,
        });
    }
  });
  return out;
}

/** The suggestions the pieces make up, each covering all its pieces end to end, in document order. */
function suggestionsOf(pieces: readonly Piece[]): Suggestion[] {
  const found = new Map<string, { id: string; from: number; to: number; text: Record<SuggestionKind, string | null> }>();
  for (const { id, kind, from, to, text } of pieces) {
    const seen = found.get(id) ?? { id, from, to, text: { insertion: null, deletion: null, modification: null } };
    seen.from = Math.min(seen.from, from);
    seen.to = Math.max(seen.to, to);
    seen.text[kind] = (seen.text[kind] ?? "") + text;
    found.set(id, seen);
  }
  return [...found.values()]
    .map(({ id, from, to, text: { insertion, deletion } }): Suggestion => {
      const kind =
        insertion === null ? (deletion === null ? "format" : "delete") : deletion === null ? "insert" : insertion === deletion ? "format" : "replace";
      return { id, kind, from, to };
    })
    .sort((a, b) => a.from - b.from);
}

const found = (pieces: Piece[]): Found => ({ pieces: pieces.sort((a, b) => a.from - b.from), suggestions: suggestionsOf(pieces) });

/**
 * The suggestions after an edit: the pieces outside the top-level blocks it wrote are mapped, and
 * those blocks looked at again, so typing costs the blocks it touched, not the document.
 */
function refind(prev: Found, tr: Transaction): Found {
  const { doc } = tr;
  const blocks = changedRanges([tr]).map(({ from, to }) => {
    const $from = doc.resolve(from);
    const $to = doc.resolve(to);
    return { from: $from.posAtIndex($from.index(0), 0), to: $to.posAtIndex($to.indexAfter(0), 0) };
  });
  if (!blocks.length) return prev;
  const mapping = changedMapping(tr);
  const inBlocks = (p: { from: number; to: number }) => blocks.some((b) => p.from < b.to && p.to > b.from);
  const pieces = prev.pieces.map((p) => ({ ...p, from: mapping.map(p.from, 1), to: mapping.map(p.to, -1) })).filter((p) => p.from < p.to && !inBlocks(p));
  for (const block of blocks) if (block.from < block.to) pieces.push(...piecesIn(doc, block.from, block.to));
  // Blocks that overlap find the same nodes twice.
  const unique = new Map(pieces.map((p) => [`${p.from}:${p.to}:${p.kind}:${p.id}`, p]));
  return found([...unique.values()]);
}

const key = new PluginKey<Found>("suggestions");

/** Keeps the suggestions in the document, found again only where an edit wrote. */
export const suggestionsPlugin = () =>
  new Plugin<Found>({
    key,
    state: {
      init: (_, { doc }) => found(piecesIn(doc, 0, doc.content.size)),
      apply: (tr, prev) => (tr.docChanged ? refind(prev, tr) : prev),
    },
  });

/** The suggestions in the document, in document order. */
export function suggestionsIn(state: EditorState): readonly Suggestion[] {
  return key.getState(state)?.suggestions ?? [];
}

/** The suggestion's id as its marks store it (a number for ids made by default elsewhere, else the string), or null when none has it. */
export const storedId = (state: EditorState, id: string): string | number | null => key.getState(state)?.pieces.find((p) => p.id === id)?.stored ?? null;
