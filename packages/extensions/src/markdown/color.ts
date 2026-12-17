import { defineMarkdown, htmlElement, htmlTag } from "@editor-components/markdown";
import type { Mark } from "prosemirror-model";

const element = htmlElement("html_color", (tag, attrs) => tag === "mark" || (tag === "span" && ("data-color" in attrs || "data-background" in attrs)));

/** A background is a `<mark>`, which renderers highlight; text color alone is a `<span>`. */
const tagOf = (mark: Mark) => (mark.attrs.background ? "mark" : "span");

/** Options for `defineColorMarkdown`. */
export interface ColorMarkdownOptions {
  /** The background a `<mark>` from elsewhere has: `defineColor`'s `highlight`. Default `"yellow"`. */
  highlight?: string | undefined;
}

/**
 * Colors as the HTML the mark writes, without the resolved style: `<span data-color="red">` for text,
 * `<mark data-background="yellow">` for a background. A `<mark>` from elsewhere is a `highlight`
 * background. A block's color is left out.
 */
export const defineColorMarkdown = ({ highlight = "yellow" }: ColorMarkdownOptions = {}) =>
  defineMarkdown({
    marks: {
      color: {
        open: (_state, mark) => htmlTag(tagOf(mark), { "data-color": mark.attrs.color, "data-background": mark.attrs.background }),
        close: (_state, mark) => `</${tagOf(mark)}>`,
      },
    },
    tokens: {
      html_color: {
        mark: "color",
        getAttrs: (token) => ({
          color: token.attrGet("data-color"),
          background: token.attrGet("data-background") ?? (token.tag === "mark" ? highlight : null),
        }),
      },
    },
    plugins: [element],
  });
