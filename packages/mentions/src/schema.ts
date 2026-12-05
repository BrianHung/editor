import type { NodeSpec } from "prosemirror-model";

/** What a mention points at: an id in your app, what kind of thing it is, and the text it shows. */
export interface MentionAttrs {
  id: string;
  /** `"person"`, `"page"`, or a kind of your own. */
  kind?: "person" | "page" | (string & {});
  label: string;
}

/** How a kind of mention reads as plain text: `prefix` comes before its label. */
export interface MentionKind {
  prefix: string;
}

/** People read as `@Ada` in plain text, pages as their title. */
export const defaultMentionKinds: Record<string, MentionKind> = { person: { prefix: "@" }, page: { prefix: "" } };

/**
 * A mention: an inline atom with `id`, `kind` and `label`. In HTML it is
 * `<span data-mention data-kind data-id>label</span>`; as plain text, its kind's prefix and its label.
 */
export function mentionSpec(kinds: Record<string, MentionKind> = defaultMentionKinds): NodeSpec {
  return {
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    attrs: { id: { validate: "string" }, kind: { default: "person", validate: "string" }, label: { default: "", validate: "string" } },
    parseDOM: [
      {
        tag: "span[data-mention]",
        getAttrs: (dom) => {
          const id = dom.getAttribute("data-id");
          return id === null ? false : { id, kind: dom.getAttribute("data-kind") || "person", label: dom.textContent ?? "" };
        },
      },
    ],
    toDOM: (node) => ["span", { "data-mention": "", "data-kind": node.attrs.kind, "data-id": node.attrs.id }, node.attrs.label],
    leafText: (node) => `${kinds[node.attrs.kind]?.prefix ?? ""}${node.attrs.label}`,
  };
}
