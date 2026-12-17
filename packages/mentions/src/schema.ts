import { attrsReader, type Filled } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import type { AttributeSpec, Node, NodeSpec, NodeType } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { dataAttr, OPTIONAL } from "./attrs";

/**
 * The mention node type, when a mention can take the place of `from`–`to`: both in one textblock
 * that takes mentions and isn't code. Null otherwise, or in a schema without mentions.
 */
export function mentionTypeFor(state: EditorState, from: number, to = from): NodeType | null {
  const type = state.schema.nodes.mention;
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!type || !$from.sameParent($to) || isInCode($from)) return null;
  return $from.parent.canReplaceWith($from.index(), $to.indexAfter(), type) ? type : null;
}

const optional = { default: null, validate: "string|null" } as const satisfies AttributeSpec;

const mentionAttrs = {
  id: { validate: "string" },
  kind: { default: "person", validate: "string" },
  label: { default: "", validate: "string" },
  icon: optional,
  identifier: optional,
  status: optional,
  url: optional,
  date: optional,
  end: optional,
  timeZone: optional,
  format: optional,
} as const satisfies Record<"id" | "kind" | "label" | (typeof OPTIONAL)[number], AttributeSpec>;

/** A mention's attributes, typed. */
export const mentionAttrsOf: (node: Node) => Filled<MentionAttrs> = attrsReader(mentionAttrs);

/**
 * What a mention points at: an id in your app, what kind of thing it is, and the text it shows. The
 * kind is any string: a person, a page, an issue, a channel, or a kind of your own.
 */
export interface MentionAttrs {
  id: string;
  /** `"person"` (the default), `"group"`, `"page"`, `"issue"`, `"project"`, `"channel"`, `"date"`, `"link"` (a web page), or a kind of your own. */
  kind?: "person" | "group" | "page" | "issue" | "project" | "channel" | "date" | "link" | (string & {}) | undefined;
  label: string;
  /** An emoji, or a picture's URL, shown before the label. */
  icon?: string | null | undefined;
  /** A short reference shown before the label, such as an issue's `ENG-123`. */
  identifier?: string | null | undefined;
  /** A state for styling, such as an issue's `"done"`. Not shown as text. */
  status?: string | null | undefined;
  /** Where the mentioned thing lives. */
  url?: string | null | undefined;
  /** A date mention's day or time, as ISO 8601 (`2026-12-10`, `2026-12-10T15:00-08:00`), which it shows relative to today. */
  date?: string | null | undefined;
  /** The end of a date mention's range, of the same kind as `date`. */
  end?: string | null | undefined;
  /** The time zone a date mention's times are shown in (`"Asia/Tokyo"`); null for the reader's. */
  timeZone?: string | null | undefined;
  /** How a date mention writes its days (`DateFormat`); null for relative to today. */
  format?: string | null | undefined;
}

/** How a kind of mention reads as plain text: `prefix` comes before its label. */
export interface MentionKind {
  prefix: string;
}

/** People, groups and dates read as `@Ada`, channels as `#general`, and everything else as its label. */
export const defaultMentionKinds: Record<string, MentionKind> = {
  person: { prefix: "@" },
  group: { prefix: "@" },
  date: { prefix: "@" },
  channel: { prefix: "#" },
  page: { prefix: "" },
  issue: { prefix: "" },
  project: { prefix: "" },
  link: { prefix: "" },
};

/** The words a mention shows: its label, or its `url` while it has none (a page's title not yet known). */
export const mentionLabel = (attrs: MentionAttrs): string => attrs.label || attrs.url || "";

/** What a mention of `kind` starts with (`@`), or nothing for a kind `kinds` doesn't have. */
const prefixOf = (kinds: Record<string, MentionKind>, kind: string) => (Object.hasOwn(kinds, kind) ? (kinds[kind]?.prefix ?? "") : "");

/**
 * A mention's plain text: its kind's prefix, its identifier if it has one, and its label, or its
 * `url` without one (`@Ada`, `#general`, `ENG-123 Menus open at the caret`).
 */
export function mentionText(attrs: MentionAttrs, kinds: Record<string, MentionKind> = defaultMentionKinds): string {
  return `${prefixOf(kinds, attrs.kind ?? "person")}${attrs.identifier ? `${attrs.identifier} ` : ""}${mentionLabel(attrs)}`;
}

/** Options for `mentionSpec`. */
export interface MentionSpecOptions {
  /** How each kind reads as plain text. Defaults to `defaultMentionKinds`. */
  kinds?: Record<string, MentionKind> | undefined;
  /** Whether a mention can be the selected node. Default true. */
  selectable?: boolean | undefined;
}

/** A mention's attributes as its HTML has them, which `toDOM` and the React view both write so a copy keeps them. */
export function mentionDOMAttrs(node: Node): Record<string, string> {
  const mention = mentionAttrsOf(node);
  const attrs: Record<string, string> = { "data-node": "mention", "data-kind": mention.kind, "data-id": mention.id };
  for (const name of OPTIONAL) {
    const value = mention[name];
    if (value !== null) attrs[dataAttr(name)] = value;
  }
  // No label of its own: what shows (a link's address) isn't one, so the HTML says it is empty.
  if (!mention.label) attrs["data-label"] = "";
  return attrs;
}

/**
 * A mention: an inline atom with `id`, `kind`, `label`, and optionally `icon`, `identifier`,
 * `status`, `url` and a date's `date`, `end`, `timeZone` and `format`. In HTML it is `<span data-node="mention" data-kind data-id>@<span data-slot="mention-label">label</span></span>`, with
 * `data-icon`, `data-identifier`, `data-status`, `data-url`, `data-date`, `data-end`, `data-time-zone` and `data-format` when set, and
 * an empty `data-label` when it has no label and shows its address; as plain text, `@label`.
 * The `@` is its kind's prefix.
 */
export function mentionSpec({ kinds = defaultMentionKinds, selectable = true }: MentionSpecOptions = {}): NodeSpec {
  const text = (attrs: MentionAttrs) => mentionText(attrs, kinds);
  return {
    group: "inline",
    inline: true,
    atom: true,
    selectable,
    attrs: mentionAttrs,
    parseDOM: [
      {
        tag: "span[data-node=mention]",
        getAttrs: (dom) => {
          const id = dom.getAttribute("data-id");
          if (id === null) return false;
          const kind = dom.getAttribute("data-kind") || "person";
          const optional = Object.fromEntries(OPTIONAL.map((name) => [name, dom.getAttribute(dataAttr(name))]));
          const before = `${prefixOf(kinds, kind)}${optional.identifier ? `${optional.identifier} ` : ""}`;
          const shown = dom.querySelector("[data-slot=mention-label]")?.textContent ?? dom.textContent ?? "";
          // A label given as an attribute is the label; one shown in place of none (a link's address) says so.
          const label = dom.getAttribute("data-label") ?? (before && shown.startsWith(before) ? shown.slice(before.length) : shown);
          return { id, kind, label, ...optional };
        },
      },
    ],
    toDOM: (node) => {
      const attrs = mentionDOMAttrs(node);
      // The label in its own `[data-slot=mention-label]`, as `MentionView` draws it, for a hover card to read without the prefix.
      const mention = mentionAttrsOf(node);
      const label = mentionLabel(mention);
      const before = text(mention).slice(0, -label.length || undefined);
      const labelled = ["span", { "data-slot": "mention-label" }, label];
      return before ? ["span", attrs, before, labelled] : ["span", attrs, labelled];
    },
    leafText: (node) => text(mentionAttrsOf(node)),
  };
}
