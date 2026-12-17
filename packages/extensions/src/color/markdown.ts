import { markdownRules, htmlElement, htmlTag } from "@editor-components/markdown/rules";
import type { Mark } from "prosemirror-model";
import type { ColorOptions } from "./index";
import { colorAttrsOf } from "./resolve";

const element = htmlElement("html_color", (tag, attrs) => tag === "mark" || (tag === "span" && ("data-color" in attrs || "data-background" in attrs)));

/** A background is a `<mark>`, which renderers highlight; text color alone is a `<span>`. */
const tagOf = (mark: Mark) => (colorAttrsOf(mark).background ? "mark" : "span");

/**
 * Colors as the HTML the mark writes, without the resolved style: `<span data-color="red">` for text,
 * `<mark data-background="yellow">` for a background. A `<mark>` from elsewhere is a `highlight`
 * background, `color`'s. A block's color is left out.
 */
export const colorMarkdown = ({ highlight = "yellow" }: Pick<ColorOptions, "highlight"> = {}) =>
  markdownRules.of({
    marks: {
      color: {
        open: (_state, mark) => htmlTag(tagOf(mark), { "data-color": colorAttrsOf(mark).color, "data-background": colorAttrsOf(mark).background }),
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
