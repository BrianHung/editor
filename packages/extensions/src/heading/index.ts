import { defineInputRule, defineKeymap, defineNodes, setBlockType, toggleBlockType, union } from "@editor-components/core";
import { textblockRule } from "../utils/rules";
import { nodeType } from "../utils/schema";

/** Options for `defineHeading`. */
export interface HeadingOptions {
  /**
   * How many levels are offered, by `#`s typed and ⌘⌥1…: 4 by default, as Notion offers, at most 6. Content keeps
   * every level from 1 to 6, so a pasted `<h5>` stays a level-5 heading.
   */
  levels?: number;
}

/** Make the selected textblocks headings of `level`. */
export const setHeading = (attrs: { level: number } = { level: 1 }) => setBlockType("heading", attrs);
/** Make the selected textblocks headings of `level`, or paragraphs again when they already are. */
export const toggleHeading = (attrs: { level: number } = { level: 1 }) => toggleBlockType("heading", attrs);

/** Headings, levels 1 to 6: `# ` to `#### ` as you type, ⌘⌥1 to ⌘⌥4, and `toggleHeading({ level })`. */
export function defineHeading(options: HeadingOptions = {}) {
  const levels = Math.max(1, Math.min(6, options.levels ?? 4));
  const range = Array.from({ length: levels }, (_, i) => i + 1);
  return union(
    defineNodes({
      heading: {
        attrs: { level: { default: 1, validate: "number" } },
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
        toDOM: (node) => [`h${node.attrs.level}`, 0],
      },
    }),
    defineKeymap(Object.fromEntries(range.map((level) => [`Mod-Alt-${level}`, toggleHeading({ level })]))),
    defineInputRule(({ schema }) => textblockRule(new RegExp(`^(#{1,${levels}})\\s$`), nodeType(schema, "heading"), (m) => ({ level: (m[1] ?? "").length }))),
  );
}
