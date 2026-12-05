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
import { SuggestionMenu, useEditorState } from "@editor-components/react";
import { insertMathBlock, insertMathInline } from "@editor-components/math";
import { insertTable } from "@editor-components/table";
import {
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  type LucideIcon,
  Minus,
  Quote,
  Radical,
  Sigma,
  StickyNote,
  Table,
  Type,
} from "lucide-react";
import type { Command } from "prosemirror-state";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

export interface SlashItem {
  label: string;
  description?: string;
  icon: LucideIcon;
  /** Other words it is found by. */
  keywords?: string;
  /** What it does: any ProseMirror command. */
  command: Command;
  /** The node it makes; the item shows only when the editor's schema has it. */
  node?: string;
}

/** Notion's basic blocks. */
export const basicBlocks: SlashItem[] = [
  { label: "Text", description: "Just start writing with plain text.", icon: Type, keywords: "paragraph", command: setParagraph(), node: "paragraph" },
  { label: "Heading 1", description: "Big section heading.", icon: Heading1, keywords: "h1 title", command: setHeading({ level: 1 }), node: "heading" },
  { label: "Heading 2", description: "Medium section heading.", icon: Heading2, keywords: "h2 subtitle", command: setHeading({ level: 2 }), node: "heading" },
  { label: "Heading 3", description: "Small section heading.", icon: Heading3, keywords: "h3", command: setHeading({ level: 3 }), node: "heading" },
  {
    label: "Bulleted list",
    description: "Create a simple bulleted list.",
    icon: List,
    keywords: "ul unordered",
    command: toggleBulletList(),
    node: "bullet_list",
  },
  {
    label: "Numbered list",
    description: "Create a list with numbering.",
    icon: ListOrdered,
    keywords: "ol ordered",
    command: toggleOrderedList(),
    node: "ordered_list",
  },
  {
    label: "To-do list",
    description: "Track tasks with a to-do list.",
    icon: ListChecks,
    keywords: "todo checkbox task",
    command: setChecklist(),
    node: "checklist_item",
  },
  { label: "Quote", description: "Capture a quote.", icon: Quote, keywords: "blockquote", command: toggleBlockquote(), node: "blockquote" },
  { label: "Code", description: "Capture a code snippet.", icon: Code, keywords: "codeblock pre", command: setCodeBlock(), node: "code_block" },
  { label: "Callout", description: "Make writing stand out.", icon: StickyNote, keywords: "note aside", command: wrapInCallout(), node: "callout" },
  { label: "Divider", description: "Visually divide blocks.", icon: Minus, keywords: "hr rule line", command: insertHorizontalRule(), node: "horizontal_rule" },
  {
    label: "Block equation",
    description: "Display a standalone equation.",
    icon: Sigma,
    keywords: "math tex latex katex",
    command: insertMathBlock(),
    node: "math_block",
  },
  {
    label: "Inline equation",
    description: "Insert an equation in a line.",
    icon: Radical,
    keywords: "math tex latex katex",
    command: insertMathInline(),
    node: "math_inline",
  },
  { label: "Table", description: "Add a simple table.", icon: Table, keywords: "grid", command: insertTable({ rows: 3, columns: 3 }), node: "table" },
];

const text = (item: SlashItem) => `${item.label} ${item.keywords ?? ""}`;

/**
 * The `/` menu. Needs `defineTrigger({ chars: { "/": "slash" } })` in the editor. Offers only the
 * blocks the editor's schema has, so a message box without tables never shows "Table". Styled by
 * the --editor-menu-* tokens.
 */
export function SlashMenu({ items = basicBlocks, className }: { items?: SlashItem[]; className?: string }) {
  const schema = useEditorState((state) => state.schema);
  const offered = useMemo(() => items.filter((item) => !item.node || item.node in schema.nodes), [items, schema]);
  return (
    <SuggestionMenu.Root kind="slash" items={offered} itemToString={text} onSelect={(item, view) => item.command(view.state, view.dispatch, view)}>
      <SuggestionMenu.Popup
        className={cn(
          "z-50 flex max-h-[min(var(--available-height),22rem)] w-(--editor-menu-width) flex-col overflow-y-auto overscroll-contain p-(--editor-menu-padding)",
          "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
          className,
        )}
      >
        {(results: SlashItem[]) => (
          <>
            <div className="px-2 pt-1.5 pb-1 text-editor-menu-muted text-xs">Basic blocks</div>
            {results.map((item) => (
              <SuggestionMenu.Item
                key={item.label}
                item={item}
                className="flex cursor-default select-none items-center gap-2.5 rounded-editor-menu-item px-2 py-1 data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
              >
                <span className="flex size-(--editor-menu-icon-size) flex-none items-center justify-center rounded-editor-menu-icon border border-editor-menu-icon-border bg-editor-menu-icon-background">
                  <item.icon className="size-[1.1rem]" strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-(length:--editor-menu-font-size)">{item.label}</span>
                  {item.description && <span className="truncate text-editor-menu-muted text-xs">{item.description}</span>}
                </span>
              </SuggestionMenu.Item>
            ))}
            <SuggestionMenu.Empty className="px-2 py-1.5 text-editor-menu-muted text-sm">No results</SuggestionMenu.Empty>
          </>
        )}
      </SuggestionMenu.Popup>
    </SuggestionMenu.Root>
  );
}
