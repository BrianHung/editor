import { defineCommands, defineInputRule, defineKeymap, defineNodes, setBlockType, toggleBlockType, union } from "@editor-components/core";
import { textblockRule } from "../utils/rules";

export interface HeadingOptions {
  /** The levels offered, by `#`s typed and ⌘⌥1…: 1 to 3, as Notion has. */
  levels?: number;
}

/** Headings: `# ` to `### ` as you type, ⌘⌥1 to ⌘⌥3, and `toggleHeading({ level })`. */
export function defineHeading({ levels = 3 }: HeadingOptions = {}) {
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
    defineCommands({
      setHeading: (attrs: { level: number } = { level: 1 }) => setBlockType("heading", attrs),
      toggleHeading: (attrs: { level: number } = { level: 1 }) => toggleBlockType("heading", attrs),
    }),
    defineKeymap(Object.fromEntries(range.map((level) => [`Mod-Alt-${level}`, toggleBlockType("heading", { level })]))),
    defineInputRule(({ schema }) => textblockRule(new RegExp(`^(#{1,${levels}})\\s$`), schema.nodes.heading!, (m) => ({ level: m[1]!.length }))),
  );
}
