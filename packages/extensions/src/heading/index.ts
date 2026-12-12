import type { Command } from "prosemirror-state";
import { defineInputRule, defineKeymap, defineNodes, isActive, setBlockType, toggleBlockType, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import { orAlready } from "../block-types/turn-into";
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
export const setHeading = (attrs: { level: number }): Command => setBlockType("heading", attrs);
/** Make the selected textblocks headings of `level`, or paragraphs again when they already are. */
export const toggleHeading = (attrs: { level: number }): Command => toggleBlockType("heading", attrs);

const DESCRIPTIONS = ["Big section heading.", "Medium section heading.", "Small section heading.", "The smallest section heading."];
const KEYWORDS: Record<number, string[]> = { 1: ["title"], 2: ["subtitle"] };

/** Headings, levels 1 to 6: `# ` to `#### ` as you type, ⌘⌥1 to ⌘⌥4, `toggleHeading({ level })`, and a block type for each level offered (`"heading-1"`). */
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
    ...range.map((level) =>
      blockTypes.of({
        id: `heading-${level}`,
        title: `Heading ${level}`,
        description: DESCRIPTIONS[Math.min(level, DESCRIPTIONS.length) - 1],
        group: "text",
        keywords: [`h${level}`, ...(KEYWORDS[level] ?? [])],
        icon: `heading${level}`,
        markdown: "#".repeat(level),
        keys: `Mod-Alt-${level}`,
        node: "heading",
        attrs: { level },
        turnInto: turnInto(orAlready(setHeading({ level }), (state) => isActive(state, "heading", { level }))),
        isActive: (state) => isActive(state, "heading", { level }),
      }),
    ),
  );
}
