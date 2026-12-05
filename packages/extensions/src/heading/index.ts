import { defineInputRule, defineKeymap, defineNodes, setBlockType, toggleBlockType, union } from "@editor-components/core";
import { textblockRule } from "../utils/rules";

/** Options for `defineHeading`. */
export interface HeadingOptions {
  /** How many levels are offered, by `#`s typed and ⌘⌥1…: 3 as Notion has, at most 6. */
  levels?: number;
}

/** Make the selected textblocks headings of `level`. */
export const setHeading = (attrs: { level: number } = { level: 1 }) => setBlockType("heading", attrs);
/** Make the selected textblocks headings of `level`, or paragraphs again when they already are. */
export const toggleHeading = (attrs: { level: number } = { level: 1 }) => toggleBlockType("heading", attrs);

/** Headings: `# ` to `### ` as you type, ⌘⌥1 to ⌘⌥3, and `toggleHeading({ level })`. */
export function defineHeading(options: HeadingOptions = {}) {
  const levels = Math.max(1, Math.min(6, options.levels ?? 3));
  const range = Array.from({ length: levels }, (_, i) => i + 1);
  return union(
    defineNodes({
      heading: {
        attrs: { level: { default: 1, validate: "number" } },
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level: Math.min(level, levels) } })),
        toDOM: (node) => [`h${node.attrs.level}`, 0],
      },
    }),
    defineKeymap(Object.fromEntries(range.map((level) => [`Mod-Alt-${level}`, toggleHeading({ level })]))),
    defineInputRule(({ schema }) => textblockRule(new RegExp(`^(#{1,${levels}})\\s$`), schema.nodes.heading!, (m) => ({ level: m[1]!.length }))),
  );
}
