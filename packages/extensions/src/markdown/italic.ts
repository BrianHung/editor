import { defineMarkdown, htmlElement } from "@editor-components/markdown";
import { emphasisWriter } from "./defaults";

const element = htmlElement("html_em", (tag) => tag === "em" || tag === "i");

/** Italic as `*`, `_` or `<em>`, whichever reads back where it opens (`emphasisWriter`). */
export const defineItalicMarkdown = () =>
  defineMarkdown({
    marks: { em: emphasisWriter("em", { stars: "*", underscores: "_", element: "em" }) },
    tokens: { em: { mark: "em" }, html_em: { mark: "em" } },
    plugins: [element],
  });
