import { markdownRules, htmlElement } from "@editor-components/markdown";
import { delimiterWriter } from "./defaults";

const element = htmlElement("html_s", (tag) => /^(s|del|strike)$/.test(tag));

/** Strikethrough as GitHub's `~~`, or `<s>` where that wouldn't read back (`delimiterWriter`). */
export const defineStrikeMarkdown = () =>
  markdownRules.of({
    marks: { strike: delimiterWriter({ delimiter: "~~", element: "s" }) },
    tokens: { s: { mark: "strike" }, html_s: { mark: "strike" } },
    plugins: [element],
  });
