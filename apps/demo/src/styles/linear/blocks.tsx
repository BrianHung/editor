import { Priority, defineKeymap, union, withPriority } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import {
  insertHorizontalRule,
  setChecklist,
  setCodeBlock,
  setHeading,
  setParagraph,
  toggleBlockquote,
  toggleBulletList,
  toggleOrderedList,
  wrapInCallout,
} from "@editor-components/extensions";
import { insertMathBlock } from "@editor-components/math";
import { useExtension } from "@editor-components/react";
import { insertTable } from "@editor-components/table";
import { SFChecklist } from "sf-symbols-lib/monochrome/SFChecklist";
import { SFCurlybraces } from "sf-symbols-lib/monochrome/SFCurlybraces";
import { SFFunction } from "sf-symbols-lib/monochrome/SFFunction";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMinus } from "sf-symbols-lib/monochrome/SFMinus";
import { SFQuoteOpening } from "sf-symbols-lib/monochrome/SFQuoteOpening";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { BlockMenu, BubbleToolbar, type Choice, CodeBlockButton, LinkButton, MarkButtons, QuoteButton } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/ui/page-editor";
import type { SlashItem } from "@/components/ui/slash-menu";
import { SlashMenu } from "@/components/ui/slash-menu";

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

/** The `/` menu's blocks, in Linear's order and words, with Linear's keys. */
export const LINEAR_BLOCKS: SlashItem[] = [
  { label: "Heading 1", group: "Headings", shortcut: "Mod-Alt-1", icon: H1, keywords: "h1 title", command: setHeading({ level: 1 }), node: "heading" },
  { label: "Heading 2", group: "Headings", shortcut: "Mod-Alt-2", icon: H2, keywords: "h2", command: setHeading({ level: 2 }), node: "heading" },
  { label: "Heading 3", group: "Headings", shortcut: "Mod-Alt-3", icon: H3, keywords: "h3", command: setHeading({ level: 3 }), node: "heading" },
  {
    label: "Bulleted list",
    group: "Lists",
    shortcut: "Mod-Shift-8",
    icon: SFListBullet,
    keywords: "ul unordered",
    command: toggleBulletList(),
    node: "bullet_list",
  },
  {
    label: "Numbered list",
    group: "Lists",
    shortcut: "Mod-Shift-9",
    icon: SFListNumber,
    keywords: "ol ordered",
    command: toggleOrderedList(),
    node: "ordered_list",
  },
  {
    label: "Checklist",
    group: "Lists",
    shortcut: "Mod-Shift-7",
    icon: SFChecklist,
    keywords: "todo task checkbox",
    command: setChecklist(),
    node: "checklist_item",
  },
  { label: "Blockquote", group: "Blocks", shortcut: "Alt-Shift-.", icon: SFQuoteOpening, keywords: "quote", command: toggleBlockquote(), node: "blockquote" },
  { label: "Callout", group: "Blocks", icon: SFLightbulb, keywords: "note", command: wrapInCallout(), node: "callout" },
  { label: "Code block", group: "Blocks", shortcut: "Mod-Shift-\\", icon: SFCurlybraces, keywords: "pre", command: setCodeBlock(), node: "code_block" },
  { label: "Table", group: "Blocks", icon: SFTablecells, keywords: "grid", command: insertTable({ rows: 3, columns: 3 }), node: "table" },
  {
    label: "Divider",
    group: "Blocks",
    shortcut: "Mod-Shift--",
    icon: SFMinus,
    keywords: "hr rule line",
    command: insertHorizontalRule(),
    node: "horizontal_rule",
  },
  { label: "LaTeX math block", group: "Blocks", icon: SFFunction, keywords: "equation tex katex", command: insertMathBlock(), node: "math_block" },
];

/** Backspace after a mention deletes it whole, where the basic set selects it first. */
const deleteMentionBefore: Command = (state, dispatch) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  if (before?.type.name !== "mention") return false;
  dispatch?.(state.tr.delete(selection.from - before.nodeSize, selection.from).scrollIntoView());
  return true;
};

const linearKeys = union(
  withPriority(defineKeymap({ Backspace: deleteMentionBefore }), Priority.highest),
  withPriority(
    defineKeymap({
      "Mod-Shift-9": toggleOrderedList(),
      "Mod-Shift-7": setChecklist(),
      "Alt-Shift-.": toggleBlockquote(),
      "Mod-Shift-\\": setCodeBlock(),
      "Mod-Shift--": insertHorizontalRule(),
    }),
    Priority.high,
  ),
);

/** Linear's keys, where they differ from the basic set's. Commands the schema lacks do nothing. */
export function LinearKeys() {
  useExtension(linearKeys);
  return null;
}

/** The `/` menu, Linear's: its blocks, as tall as Linear lets it grow. */
export function LinearSlashMenu() {
  return (
    <SlashMenu
      items={LINEAR_BLOCKS}
      empty={
        <span className="flex h-[22px] items-center gap-2 text-[13px] text-editor-menu-foreground">
          No results found <span className="text-editor-menu-muted">Dismiss</span>
        </span>
      }
      className="max-h-[min(var(--available-height),495px)]"
    />
  );
}

const TEXT: Choice[] = [
  { label: "Regular text", shortcut: "⌘⌥0", node: "paragraph", command: setParagraph() },
  ...[1, 2, 3].map((level) => ({
    label: `Heading ${level}`,
    content: <span className={`font-semibold leading-5 ${["", "text-[15px]", "text-[14px]", "text-[13px]"][level]}`}>{`Heading ${level}`}</span>,
    shortcut: `⌘⌥${level}`,
    node: "heading",
    attrs: { level },
    command: setHeading({ level }),
  })),
];

const LISTS: Choice[] = [
  { label: "List", icon: SFListBullet, node: "bullet_list", command: toggleBulletList() },
  { label: "Numbered list", icon: SFListNumber, node: "ordered_list", command: toggleOrderedList() },
  { label: "Checklist", icon: SFChecklist, node: "checklist_item", command: setChecklist() },
];

/** Linear's dropdowns are smaller than its `/` menu: 200px wide, 28px rows, radius 8. */
const DROPDOWN =
  "w-[200px] min-w-0 [--editor-menu-radius:8px] [--editor-menu-item-height:28px] [--editor-menu-item-padding-x:8px] [--editor-menu-item-radius:4px] [--editor-menu-font-weight:500] [--editor-menu-shortcut-gap:4px] [&_[data-slot=shortcut]_kbd]:flex [&_[data-slot=shortcut]_kbd]:size-[20px] [&_[data-slot=shortcut]_kbd]:items-center [&_[data-slot=shortcut]_kbd]:justify-center [&_[data-slot=shortcut]_kbd]:rounded-[4px] [&_[data-slot=shortcut]_kbd]:border-[0.5px] [&_[data-slot=shortcut]_kbd]:border-editor-menu-border";

/**
 * The toolbar over selected text, in Linear's order: text style, bold, italic, strikethrough,
 * underline, link, quote, inline code, code block and lists, with no lines between them.
 */
export function LinearToolbar() {
  return (
    <BubbleToolbar>
      <BlockMenu label="Text style" choices={TEXT} contentClassName={DROPDOWN} escapeTo="text" trigger={() => <span className="px-0.5 text-[13px]">Aa</span>} />
      <MarkButtons marks={["strong", "em", "strike", "underline"]} />
      <LinkButton onLink={openLink} />
      <QuoteButton title="Blockquote ⌥⇧." />
      <MarkButtons marks={["code"]} />
      <CodeBlockButton title="Code block ⌘⇧\" />
      <BlockMenu
        label="List"
        choices={LISTS}
        contentClassName={DROPDOWN}
        escapeTo="text"
        trigger={(current) => (current?.icon ? <current.icon className="size-4" /> : <SFListBullet className="size-4" />)}
      />
    </BubbleToolbar>
  );
}
