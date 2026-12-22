// The marks prosemirror-suggest-changes records suggestions with, and what reads them.
import { attrsReader } from "@editor-components/core";
import { modification } from "@handlewithcare/prosemirror-suggest-changes";
import type { Mark, MarkSpec, Node, ResolvedPos } from "prosemirror-model";

export const KINDS = ["insertion", "deletion", "modification"] as const;

/** What a suggestion's mark does: puts content in, takes it out, or changes a node's attributes or marks. */
export type SuggestionKind = (typeof KINDS)[number];

/** Whether a mark's name is a suggestion's. */
export const isSuggestionKind = (name: string): name is SuggestionKind => KINDS.some((kind) => kind === name);

/** The attributes of prosemirror-suggest-changes' marks, as its schema declares them. */
export const suggestionAttrsOf = attrsReader({
  // Its `suggestionIdValidate`, which it doesn't export.
  id: { validate: "number|string" },
  type: { default: "", validate: "string" },
  attrName: { default: null, validate: "string|null" },
  previousValue: { default: null },
  newValue: { default: null },
});

/** A suggestion mark's id, or undefined without a mark. */
export const suggestionIdOf = (mark: Mark | undefined): string | number | undefined => mark && suggestionAttrsOf(mark).id;

/** What prosemirror-suggest-changes marks an inserted or deleted break between blocks with. */
export const BREAK = "\u200B";

/** Whether `node` is text only marking breaks. */
export const isBreak = (node: Node) => !!node.text && [...node.text].every((char) => char === BREAK);

/** Whether `node` is a block suggested for deletion. */
export const isStruck = (node: Node) => !node.isInline && node.marks.some((mark) => mark.type.name === "deletion");

/** Whether `$pos` is inside a block suggested for deletion. */
export function isInStruck($pos: ResolvedPos): boolean {
  for (let depth = $pos.depth; depth > 0; depth--) if (isStruck($pos.node(depth))) return true;
  return false;
}

/** `spec` read before other marks' rules for its tags: a suggestion's `<del>` is not a strikethrough's. */
export const first = ({ parseDOM, ...spec }: MarkSpec): MarkSpec =>
  parseDOM ? { ...spec, parseDOM: parseDOM.map((rule) => ({ priority: 60, ...rule })) } : spec;

/** A JSON value from the DOM, or null when it isn't one. */
function jsonOf(text: string | undefined): unknown {
  try {
    return text === undefined ? null : JSON.parse(text);
  } catch {
    // Pasted HTML can carry an attribute that isn't JSON: the suggestion reads it as absent.
    return null;
  }
}

/**
 * prosemirror-suggest-changes' modification, with every attribute written to the DOM and read
 * back: the library writes the values as JSON but reads them as text, and leaves `attrName` out, so
 * a suggested Turn into or attribute in saved HTML couldn't be rejected.
 */
export const modificationSpec: MarkSpec = {
  ...modification,
  toDOM: (mark, inline) => {
    const { id, type, attrName, previousValue, newValue } = suggestionAttrsOf(mark);
    return [
      inline ? "span" : "div",
      {
        "data-type": "modification",
        "data-id": JSON.stringify(id),
        "data-mod-type": type,
        "data-mod-attr": attrName ?? undefined,
        "data-mod-prev-val": JSON.stringify(previousValue),
        "data-mod-new-val": JSON.stringify(newValue),
      },
      0,
    ];
  },
  parseDOM: ["span", "div"].map((tag) => ({
    tag: `${tag}[data-type=modification]`,
    priority: 60,
    getAttrs: (dom: HTMLElement) =>
      dom.dataset.id
        ? {
            id: jsonOf(dom.dataset.id),
            type: dom.dataset.modType,
            attrName: dom.dataset.modAttr ?? null,
            previousValue: jsonOf(dom.dataset.modPrevVal),
            newValue: jsonOf(dom.dataset.modNewVal),
          }
        : false,
  })),
};
