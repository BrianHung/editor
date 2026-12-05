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
 * `<span data-mention data-kind data-id>@label</span>`; as plain text, `@label`. The `@` is its
 * kind's prefix.
 */
export function mentionSpec(kinds: Record<string, MentionKind> = defaultMentionKinds, { selectable = true }: { selectable?: boolean } = {}): NodeSpec {
  const text = (kind: string, label: string) => `${kinds[kind]?.prefix ?? ""}${label}`;
  return {
    group: "inline",
    inline: true,
    atom: true,
    selectable,
    attrs: { id: { validate: "string" }, kind: { default: "person", validate: "string" }, label: { default: "", validate: "string" } },
    parseDOM: [
      {
        tag: "span[data-mention]",
        getAttrs: (dom) => {
          const id = dom.getAttribute("data-id");
          if (id === null) return false;
          const kind = dom.getAttribute("data-kind") || "person";
          const prefix = kinds[kind]?.prefix ?? "";
          const shown = dom.textContent ?? "";
          return { id, kind, label: prefix && shown.startsWith(prefix) ? shown.slice(prefix.length) : shown };
        },
      },
    ],
    toDOM: (node) => ["span", { "data-mention": "", "data-kind": node.attrs.kind, "data-id": node.attrs.id }, text(node.attrs.kind, node.attrs.label)],
    leafText: (node) => text(node.attrs.kind, node.attrs.label),
  };
}
