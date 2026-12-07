import { defineMarkdown, htmlElement } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

const br = htmlElement("html_br", (tag) => tag === "br");

/** Line breaks as a backslash at the end of the line; `<br>` and two trailing spaces read as one too. */
export const defineHardBreakMarkdown = () =>
  defineMarkdown({
    nodes: { hard_break: defaultMarkdownSerializer.nodes.hard_break! },
    tokens: { hardbreak: { node: "hard_break" }, html_br: { node: "hard_break" } },
    plugins: [br],
  });
