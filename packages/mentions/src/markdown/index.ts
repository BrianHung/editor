import { defineMarkdown, htmlElement, htmlTag } from "@editor-components/markdown";
import { defaultMentionKinds, type MentionKind, mentionAttrsOf, mentionText } from "@editor-components/mentions";

/** Options for `defineMentionsMarkdown`. */
export interface MentionsMarkdownOptions {
  /** How each kind reads as text, as `defineMentions` was given. Default `defaultMentionKinds`. */
  kinds?: Record<string, MentionKind>;
}

const OPTIONAL = ["icon", "identifier", "status", "url", "date", "end", "timeZone", "format"] as const;

/** The `data-*` attribute an optional attribute is written as, as the node's HTML has it: `timeZone` is `data-time-zone`. */
const dataAttr = (name: string): string => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

const element = htmlElement("html_mention", (tag, attrs) => tag === "span" && attrs["data-node"] === "mention", { atom: true });

/**
 * Mentions have no Markdown, so each is the HTML it writes, with its attributes:
 * `<span data-node="mention" data-id="u1" data-kind="person" data-label="Ada">@Ada</span>`. A renderer
 * shows the text, `@Ada`, and reading it back keeps what the mention points at.
 */
export const defineMentionsMarkdown = ({ kinds = defaultMentionKinds }: MentionsMarkdownOptions = {}) =>
  defineMarkdown({
    nodes: {
      mention: (state, node) => {
        const attrs = mentionAttrsOf(node);
        const data = Object.fromEntries(OPTIONAL.map((name) => [dataAttr(name), attrs[name]]));
        const open = htmlTag("span", { "data-node": "mention", "data-id": attrs.id, "data-kind": attrs.kind, "data-label": attrs.label, ...data });
        state.text(`${open}${state.esc(mentionText(attrs, kinds))}</span>`, false);
      },
    },
    tokens: {
      html_mention: {
        node: "mention",
        getAttrs: (token) => ({
          id: token.attrGet("data-id") ?? "",
          kind: token.attrGet("data-kind") ?? "person",
          label: token.attrGet("data-label") ?? token.content,
          ...Object.fromEntries(OPTIONAL.map((name) => [name, token.attrGet(dataAttr(name))])),
        }),
      },
    },
    plugins: [element],
  });
