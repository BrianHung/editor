"use client";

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
import { SuggestionMenu, useEditorState, useSuggestionMenu } from "@editor-components/react";
import { insertImage } from "@editor-components/image";
import { insertMathBlock, insertMathInline } from "@editor-components/math";
import { insertTable } from "@editor-components/table";
import { Code, Heading1, Image, Heading2, Heading3, List, ListChecks, ListOrdered, Minus, Quote, Radical, Sigma, StickyNote, Table, Type } from "lucide-react";
import type { Command } from "prosemirror-state";
import { type ComponentType, Fragment, type ReactNode, useMemo } from "react";
import { SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";

export interface SlashItem {
  label: string;
  /** The heading it is listed under: "Headings", "Lists". Groups show in the order their first item comes. */
  group: string;
  description?: string;
  /** The keys that do the same, as ProseMirror writes them (`Mod-Alt-1`); shown as ⌘⌥1 where a style shows shortcuts. */
  shortcut?: string;
  /** A Lucide icon, or any component that takes a `className`. */
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  /** Other words it is found by. */
  keywords?: string;
  /** What it does: any ProseMirror command. */
  command: Command;
  /** The node it makes; the item shows only when the editor's schema has it. */
  node?: string;
}

/** The basic blocks: text, headings, lists, to-dos, quote, code, callout, divider, equations, a table and an image. */
export const basicBlocks: SlashItem[] = [
  {
    label: "Text",
    group: "Headings",
    shortcut: "Mod-Alt-0",
    description: "Just start writing with plain text.",
    icon: Type,
    keywords: "paragraph",
    command: setParagraph(),
    node: "paragraph",
  },
  {
    label: "Heading 1",
    group: "Headings",
    shortcut: "Mod-Alt-1",
    description: "Big section heading.",
    icon: Heading1,
    keywords: "h1 title",
    command: setHeading({ level: 1 }),
    node: "heading",
  },
  {
    label: "Heading 2",
    group: "Headings",
    shortcut: "Mod-Alt-2",
    description: "Medium section heading.",
    icon: Heading2,
    keywords: "h2 subtitle",
    command: setHeading({ level: 2 }),
    node: "heading",
  },
  {
    label: "Heading 3",
    group: "Headings",
    shortcut: "Mod-Alt-3",
    description: "Small section heading.",
    icon: Heading3,
    keywords: "h3",
    command: setHeading({ level: 3 }),
    node: "heading",
  },
  {
    label: "Bulleted list",
    group: "Lists",
    shortcut: "Mod-Shift-8",
    description: "Create a simple bulleted list.",
    icon: List,
    keywords: "ul unordered",
    command: toggleBulletList(),
    node: "bullet_list",
  },
  {
    label: "Numbered list",
    group: "Lists",
    shortcut: "Mod-Shift-7",
    description: "Create a list with numbering.",
    icon: ListOrdered,
    keywords: "ol ordered",
    command: toggleOrderedList(),
    node: "ordered_list",
  },
  {
    label: "To-do list",
    group: "Lists",
    description: "Track tasks with a to-do list.",
    icon: ListChecks,
    keywords: "todo checkbox task",
    command: setChecklist(),
    node: "checklist_item",
  },
  {
    label: "Quote",
    group: "Blocks",
    shortcut: "Mod-Shift-9",
    description: "Capture a quote.",
    icon: Quote,
    keywords: "blockquote",
    command: toggleBlockquote(),
    node: "blockquote",
  },
  {
    label: "Code",
    group: "Blocks",
    shortcut: "Mod-Alt-c",
    description: "Capture a code snippet.",
    icon: Code,
    keywords: "codeblock pre",
    command: setCodeBlock(),
    node: "code_block",
  },
  {
    label: "Callout",
    group: "Blocks",
    description: "Make writing stand out.",
    icon: StickyNote,
    keywords: "note aside",
    command: wrapInCallout(),
    node: "callout",
  },
  {
    label: "Divider",
    group: "Blocks",
    description: "Visually divide blocks.",
    icon: Minus,
    keywords: "hr rule line",
    command: insertHorizontalRule(),
    node: "horizontal_rule",
  },
  {
    label: "Block equation",
    group: "Math",
    description: "Display a standalone equation.",
    icon: Sigma,
    keywords: "math tex latex katex",
    command: insertMathBlock(),
    node: "math_block",
  },
  {
    label: "Inline equation",
    group: "Math",
    shortcut: "Mod-Shift-e",
    description: "Insert an equation in a line.",
    icon: Radical,
    keywords: "math tex latex katex",
    command: insertMathInline(),
    node: "math_inline",
  },
  {
    label: "Table",
    group: "Blocks",
    description: "Add a simple table.",
    icon: Table,
    keywords: "grid",
    command: insertTable({ rows: 3, columns: 3 }),
    node: "table",
  },
  {
    label: "Image",
    group: "Media",
    description: "Upload or embed with a link.",
    icon: Image,
    keywords: "picture photo img figure",
    command: insertImage(),
    node: "image_block",
  },
];

const text = (item: SlashItem) => `${item.label} ${item.keywords ?? ""}`;

const SYMBOLS: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", Ctrl: "⌃" };

/** `Mod-Alt-1` as a Mac writes it: ⌘⌥1. */
const keysOf = (shortcut: string) =>
  shortcut
    .split("-")
    .map((key) => SYMBOLS[key] ?? key.toUpperCase())
    .join("");

/** The items under their groups, the groups in the order their best match comes. */
function grouped(items: SlashItem[]): [string, SlashItem[]][] {
  const groups = new Map<string, SlashItem[]>();
  for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
  return [...groups];
}

/**
 * The `/` menu. Needs `defineTrigger({ chars: { "/": "slash" } })` in the editor. Offers only the
 * blocks the editor's schema has, so a message box without tables never shows "Table". Styled by
 * the --editor-menu-* tokens.
 */
export function SlashMenu({
  items = basicBlocks,
  empty = "No results",
  className,
}: {
  items?: SlashItem[];
  /** What shows when nothing matches; Enter then closes the menu and keeps the text. */
  empty?: ReactNode;
  className?: string;
}) {
  const schema = useEditorState((state) => state.schema);
  const offered = useMemo(() => items.filter((item) => !item.node || item.node in schema.nodes), [items, schema]);
  return (
    <SuggestionPopover
      menu={useSuggestionMenu({ kind: "slash", items: offered, itemToString: text, onSelect: (item, view) => item.command(view.state, view.dispatch, view) })}
      aria-label="Blocks"
      className={className}
    >
      {(results: SlashItem[]) => (
        <>
          {grouped(results).map(([group, items], i) => (
            <Fragment key={group}>
              {i > 0 && (
                <SuggestionMenu.Separator className="-mx-(--editor-menu-padding) my-(--editor-menu-separator-margin) h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator [display:var(--editor-menu-separator-display)]" />
              )}
              <SuggestionMenu.Group id={group}>
                <SuggestionMenu.GroupLabel className="px-(--editor-menu-item-padding-x) pt-1.5 pb-1 font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-editor-menu-muted [display:var(--editor-menu-group-label-display)]">
                  {group}
                </SuggestionMenu.GroupLabel>
                {items.map((item) => (
                  <SuggestionMenu.Item key={item.label} item={item} textValue={item.label} className={suggestionItem}>
                    <span className="flex size-(--editor-menu-icon-size) flex-none items-center justify-center rounded-editor-menu-icon border border-editor-menu-icon-border bg-editor-menu-icon-background text-editor-menu-icon-foreground">
                      <item.icon className="size-(--editor-menu-icon-glyph-size)" strokeWidth={1.75} />
                    </span>
                    {/* The description goes under the label (block), after it (inline) or nowhere (none), as the style says. */}
                    <span className="min-w-0 flex-1 truncate">
                      <span>{item.label}</span>
                      {item.description && (
                        <>
                          {" "}
                          <span className="truncate text-editor-menu-muted text-xs [display:var(--editor-menu-description-display)]">{item.description}</span>
                        </>
                      )}
                    </span>
                    {item.shortcut && (
                      <kbd
                        data-slot="shortcut"
                        className="ml-auto flex-none font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted tracking-[0.2em] [display:var(--editor-menu-shortcut-display)]"
                      >
                        {keysOf(item.shortcut)}
                      </kbd>
                    )}
                  </SuggestionMenu.Item>
                ))}
              </SuggestionMenu.Group>
            </Fragment>
          ))}
          <SuggestionMenu.Empty className="px-(--editor-menu-item-padding-x) py-1.5 text-editor-menu-muted text-sm">{empty}</SuggestionMenu.Empty>
        </>
      )}
    </SuggestionPopover>
  );
}
