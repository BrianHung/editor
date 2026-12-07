import { defineMarkdown, htmlElement, htmlTag } from "@editor-components/markdown";
import { defaultMentionKinds, type MentionAttrs, type MentionKind, mentionText } from "@editor-components/mentions";

/** Options for `defineMentionsMarkdown`. */
export interface MentionsMarkdownOptions {
  /** How each kind reads as text, as `defineMentions` was given. Default `defaultMentionKinds`. */
  kinds?: Record<string, MentionKind>;
}

const OPTIONAL = ["icon", "identifier", "status", "url"] as const;

const element = htmlElement("html_mention", (tag, attrs) => tag === "span" && "data-mention" in attrs, { atom: true });

/**
 * Mentions have no Markdown, so each is the HTML it writes, with its attributes:
 * `<span data-mention data-id="u1" data-kind="person" data-label="Ada">@Ada</span>`. A renderer
 * shows the text, `@Ada`, and reading it back keeps what the mention points at.
 */
export const defineMentionsMarkdown = ({ kinds = defaultMentionKinds }: MentionsMarkdownOptions = {}) =>
  defineMarkdown({
    nodes: {
      mention: (state, node) => {
        const attrs = node.attrs as MentionAttrs;
        const data = Object.fromEntries(OPTIONAL.map((name) => [`data-${name}`, attrs[name]]));
        const open = htmlTag("span", { "data-mention": true, "data-id": attrs.id, "data-kind": attrs.kind, "data-label": attrs.label, ...data });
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
          ...Object.fromEntries(OPTIONAL.map((name) => [name, token.attrGet(`data-${name}`)])),
        }),
      },
    },
    plugins: [element],
  });
