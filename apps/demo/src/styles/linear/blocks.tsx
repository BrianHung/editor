import { Priority, defineKeymap, withPriority } from "@editor-components/core";
import { setCodeBlock } from "@editor-components/code-block";
import { toggleBlockquote } from "@editor-components/extensions/blockquote";
import { setChecklist } from "@editor-components/extensions/checklist";
import { insertHorizontalRule } from "@editor-components/extensions/horizontal-rule";
import { toggleOrderedList } from "@editor-components/extensions/list";
import { useExtension } from "@editor-components/react";
import { SFChecklist } from "sf-symbols-lib/monochrome/SFChecklist";
import { SFCurlybraces } from "sf-symbols-lib/monochrome/SFCurlybraces";
import { SFFunction } from "sf-symbols-lib/monochrome/SFFunction";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMinus } from "sf-symbols-lib/monochrome/SFMinus";
import { SFQuoteOpening } from "sf-symbols-lib/monochrome/SFQuoteOpening";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { type BlockLooks, LIST_TYPES } from "@/components/ui/block-types";
import type { EditorIcon } from "@/components/ui/editor-icons";
import { BlockMenu, BubbleToolbar, CodeBlockButton, LinkButton, MarkButtons, QuoteButton } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/page-editor";

/** A heading's glyph, H with its level below: type, not an icon. */
function HeadingGlyph({ level, className }: { level: number; className?: string }) {
  return (
    <span className={`flex items-baseline justify-center font-semibold text-[12px] leading-none ${className ?? ""}`}>
      H<span className="text-[7px]">{level}</span>
    </span>
  );
}
const H1 = ({ className }: { className?: string }) => <HeadingGlyph level={1} className={className} />;
const H2 = ({ className }: { className?: string }) => <HeadingGlyph level={2} className={className} />;
const H3 = ({ className }: { className?: string }) => <HeadingGlyph level={3} className={className} />;

/** How Linear's `/` menu says a block type: its words, icon, keys and group. */
export interface LinearBlock {
  label: string;
  icon: EditorIcon;
  keys?: string;
  keywords: string[];
  group: "Headings" | "Lists" | "Blocks";
}

/** The `/` menu's block types, in Linear's order and words, with Linear's keys. */
export const LINEAR_BLOCKS: Readonly<Record<string, LinearBlock>> = {
  "heading-1": { label: "Heading 1", group: "Headings", keys: "Mod-Alt-1", icon: H1, keywords: ["h1", "title"] },
  "heading-2": { label: "Heading 2", group: "Headings", keys: "Mod-Alt-2", icon: H2, keywords: ["h2"] },
  "heading-3": { label: "Heading 3", group: "Headings", keys: "Mod-Alt-3", icon: H3, keywords: ["h3"] },
  "bulleted-list": { label: "Bulleted list", group: "Lists", keys: "Mod-Shift-8", icon: SFListBullet, keywords: ["ul", "unordered"] },
  "numbered-list": { label: "Numbered list", group: "Lists", keys: "Mod-Shift-9", icon: SFListNumber, keywords: ["ol", "ordered"] },
  "to-do-list": { label: "Checklist", group: "Lists", keys: "Mod-Shift-7", icon: SFChecklist, keywords: ["todo", "task", "checkbox"] },
  quote: { label: "Blockquote", group: "Blocks", keys: "Alt-Shift-.", icon: SFQuoteOpening, keywords: ["quote"] },
  callout: { label: "Callout", group: "Blocks", icon: SFLightbulb, keywords: ["note"] },
  code: { label: "Code block", group: "Blocks", keys: "Mod-Shift-\\", icon: SFCurlybraces, keywords: ["pre"] },
  table: { label: "Table", group: "Blocks", icon: SFTablecells, keywords: ["grid"] },
  divider: { label: "Divider", group: "Blocks", keys: "Mod-Shift--", icon: SFMinus, keywords: ["hr", "rule", "line"] },
  "math-block": { label: "LaTeX math block", group: "Blocks", icon: SFFunction, keywords: ["equation", "tex", "katex"] },
};

const linearKeys = withPriority(
  defineKeymap({
    "Mod-Shift-9": toggleOrderedList(),
    "Mod-Shift-7": setChecklist(),
    "Alt-Shift-.": toggleBlockquote(),
    "Mod-Shift-\\": setCodeBlock(),
    "Mod-Shift--": insertHorizontalRule(),
  }),
  Priority.high,
);

/** Linear's keys, where they differ from the basic set's. Commands the schema lacks do nothing. */
export function LinearKeys() {
  useExtension(linearKeys);
  return null;
}

/** Text and headings 1 to 3, Linear's, in its words and keys, with no icons. */
const TEXT = ["text", "heading-1", "heading-2", "heading-3"];
const TEXT_LOOKS: BlockLooks = {
  text: { label: "Regular text", shortcut: "⌘⌥0", icon: undefined },
  ...Object.fromEntries(
    [1, 2, 3].map((level) => [
      `heading-${level}`,
      {
        content: <span className={`font-semibold leading-5 ${["", "text-[15px]", "text-[14px]", "text-[13px]"][level]}`}>{`Heading ${level}`}</span>,
        shortcut: `⌘⌥${level}`,
        icon: undefined,
      },
    ]),
  ),
};

/** Lists in Linear's words, with its icons. */
const LIST_LOOKS: BlockLooks = {
  "bulleted-list": { label: "List", icon: SFListBullet },
  "numbered-list": { label: "Numbered list", icon: SFListNumber },
  "to-do-list": { label: "Checklist", icon: SFChecklist },
};

/** Linear's dropdowns are smaller than its `/` menu: 200px wide, 28px rows, radius 8. */
const DROPDOWN =
  "w-[200px] min-w-0 [--editor-menu-radius:8px] [--editor-menu-item-height:28px] [--editor-menu-item-padding-x:8px] [--editor-menu-item-radius:4px] [--editor-menu-font-weight:500] [--editor-menu-shortcut-gap:4px] [&_[data-slot=shortcut]_kbd]:flex [&_[data-slot=shortcut]_kbd]:size-[20px] [&_[data-slot=shortcut]_kbd]:items-center [&_[data-slot=shortcut]_kbd]:justify-center [&_[data-slot=shortcut]_kbd]:rounded-[4px] [&_[data-slot=shortcut]_kbd]:border-[0.5px] [&_[data-slot=shortcut]_kbd]:border-editor-menu-border";

/**
 * The toolbar centred over selected text, as Linear's is, in Linear's order: text style, bold, italic, strikethrough,
 * underline, link, quote, inline code, code block and lists, with no lines between them.
 */
export function LinearToolbar() {
  return (
    <BubbleToolbar placement="above">
      <BlockMenu label="Text style" ids={TEXT} looks={TEXT_LOOKS} contentClassName={DROPDOWN} trigger={() => <span className="px-0.5 text-[13px]">Aa</span>} />
      <MarkButtons marks={["strong", "em", "strike", "underline"]} />
      <LinkButton onLink={openLink} />
      <QuoteButton title="Blockquote ⌥⇧." />
      <MarkButtons marks={["code"]} />
      <CodeBlockButton title="Code block ⌘⇧\" />
      <BlockMenu
        label="List"
        ids={LIST_TYPES}
        looks={LIST_LOOKS}
        contentClassName={DROPDOWN}
        trigger={(current) => (current?.icon ? <current.icon className="size-4" /> : <SFListBullet className="size-4" />)}
      />
    </BubbleToolbar>
  );
}
