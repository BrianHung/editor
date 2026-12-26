import type { AttributeSpec, NodeSpec } from "prosemirror-model";
import { attrsReader, Command, type Extension, Facet, Prec, toggleBlockType, inputRule, isActive, nodeSpecs, sameFor } from "@editor-components/core";
import { setBlockTypeKeepingAttrs, blockType, turnInto, turnIntoRule } from "../block-types";
import { textblockRule, nodeType } from "../utils/schema";
import { markdownRule } from "@editor-components/markdown/rules";

const headingAttrs = { level: { default: 1, validate: "number" } } as const satisfies Record<string, AttributeSpec>;

const headingAttrsOf = attrsReader(headingAttrs);

/** The level of heading a run of `#`s typed makes. */
const levelOf = (match: RegExpMatchArray) => (match[1] ?? "").length;

/** Make the selected textblocks headings of `level`. */
const setHeading = (attrs: { level: number }): Command => setBlockTypeKeepingAttrs("heading", attrs);

/** Each level's toggle, made once, so its keys can be moved: `heading.toggle({ level: 4 }).keys([])`. */
const toggles = new Map<number, Command.Named>();

/** Make the selected textblocks headings of `level`, or paragraphs again when they already are: ⌘⌥1 to ⌘⌥6. */
function toggleHeading({ level }: { level: number }): Command.Named {
  let toggle = toggles.get(level);
  if (!toggle) {
    const keys = level >= 1 && level <= 6 ? [`Mod-Alt-${level}`] : [];
    toggle = Command.define({ name: `toggleHeading${level}`, keys, prec: Prec.default, fallback: toggleBlockType("heading", { level }) });
    toggles.set(level, toggle);
  }
  return toggle;
}

/** Options for `heading`. */
export interface HeadingOptions {
  /**
   * How many levels are offered, by `#`s typed and ⌘⌥1…: 4 by default, at most 6. Content keeps
   * every level from 1 to 6, so a pasted `<h5>` stays a level-5 heading.
   */
  levels?: number | undefined;
}

const DESCRIPTIONS = ["Big section heading.", "Medium section heading.", "Small section heading.", "The smallest section heading."];

const KEYWORDS: Record<number, string[]> = { 1: ["title"], 2: ["subtitle"] };

// One object for every call, so adding the feature twice adds one spec.
const headingSpecs = {
  heading: {
    attrs: headingAttrs,
    content: "inline*",
    group: "block",
    defining: true,
    parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
    toDOM: (node) => [`h${headingAttrsOf(node).level}`, 0],
  },
} satisfies Record<string, NodeSpec>;

/** Headings, levels 1 to 6: `# ` to `#### ` as you type, ⌘⌥1 to ⌘⌥4, `heading.toggle({ level })`, and a block type for each level offered (`"heading-1"`). */
export function heading(options: HeadingOptions = {}): Extension {
  return headingParts(Math.max(1, Math.min(6, options.levels ?? 4)));
}

/**
 * The highest heading level the editor offers, as `heading({ levels })` was given: the most of any
 * input, and none without `heading`. A feature with a block for each level (toggle headings)
 * offers the same ones.
 */
const maxHeadingLevel = Facet.define<number, number>({ name: "maxHeadingLevel", combine: (inputs) => Math.max(0, ...inputs) });

// Made once for each number of levels, so the feature added twice adds the same parts.
const headingParts = sameFor((levels: number): Extension => {
  const range = Array.from({ length: levels }, (_, i) => i + 1);
  const pattern = new RegExp(`^(#{1,${levels}})\\s$`);
  return [
    nodeSpecs.of(headingSpecs),
    maxHeadingLevel.of(levels),
    ...range.map((level) => toggleHeading({ level }).keyBinding),
    inputRule.compute([], ({ schema }) => textblockRule(pattern, nodeType(schema, "heading"), (m) => ({ level: levelOf(m) }))),
    turnIntoRule(pattern, (m) => turnInto(setHeading({ level: levelOf(m) }))),
    ...range.map((level) =>
      blockType.of({
        id: `heading-${level}`,
        title: `Heading ${level}`,
        description: DESCRIPTIONS[Math.min(level, DESCRIPTIONS.length) - 1],
        group: "text",
        keywords: [`h${level}`, ...(KEYWORDS[level] ?? [])],
        icon: `heading${level}`,
        markdown: "#".repeat(level),
        command: toggleHeading({ level }),
        node: "heading",
        attrs: { level },
        turnInto: turnInto(setHeading({ level })),
        active: (state) => isActive(state, "heading", { level }),
      }),
    ),
    heading.markdown,
  ];
});

/** Headings as `#` to `######`. Setext headings (underlined with `===`) read as headings too. */
heading.markdown = markdownRule.of({
  nodes: {
    heading: (state, node) => {
      state.write(`${"#".repeat(headingAttrsOf(node).level)} `);
      state.renderInline(node, false);
      state.closeBlock(node);
    },
  },
  tokens: { heading: { block: "heading", getAttrs: (token) => ({ level: Number(token.tag.slice(1)) }) } },
});

/** A heading's `level`, 1 to 6. */
heading.attrsOf = headingAttrsOf;

/** How many levels the editor offers, as `heading({ levels })` gave them: `ctx.facet(heading.maxLevel)` in a computed input. */
heading.maxLevel = maxHeadingLevel;

/** Make the selected textblocks headings of `level`: `heading.set({ level })`. */
heading.set = setHeading;

/**
 * Make the selected textblocks headings of `level`, or paragraphs again when they already are: ⌘⌥1
 * to ⌘⌥6 for the levels offered. The same named command for a level each time, so
 * `heading.toggle({ level: 1 }).keys(["Mod-Shift-1"])` moves its key.
 */
heading.toggle = toggleHeading;
