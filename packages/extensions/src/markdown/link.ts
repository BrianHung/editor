import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Links as `[text](href "title")`, or `<href>` when the text is the address. Bare addresses read as links, as on GitHub. */
export const defineLinkMarkdown = () =>
  defineMarkdown({
    marks: { link: defaultMarkdownSerializer.marks.link! },
    tokens: { link: { mark: "link", getAttrs: (token) => ({ href: token.attrGet("href"), title: token.attrGet("title") || null }) } },
  });
