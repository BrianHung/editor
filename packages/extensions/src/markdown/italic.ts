import { markdownRules, htmlElement } from "@editor-components/markdown";
import { delimiterWriter } from "./defaults";

const element = htmlElement("html_em", (tag) => tag === "em" || tag === "i");

/** Italic as `*`, `_` or `<em>`, whichever reads back where it opens (`delimiterWriter`). */
export const defineItalicMarkdown = () =>
  markdownRules.of({
    marks: { em: delimiterWriter({ delimiter: "*", underscores: "_", element: "em" }) },
    tokens: { em: { mark: "em" }, html_em: { mark: "em" } },
    plugins: [element],
  });
