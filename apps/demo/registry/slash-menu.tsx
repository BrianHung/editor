"use client";

import type { Editor as EditorInstance } from "@editor-components/core";
import { SuggestionMenu } from "editor-components";
import { Code, Heading1, Heading2, Heading3, List, ListChecks, ListOrdered, type LucideIcon, Minus, Quote, StickyNote, Table, Type } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SlashItem {
  label: string;
  description?: string;
  icon: LucideIcon;
  /** Other words it is found by. */
  keywords?: string;
  run: (editor: EditorInstance) => unknown;
}

/** Notion's basic blocks. Each runs a command from the extensions; one the editor lacks does nothing. */
export const basicBlocks: SlashItem[] = [
  { label: "Text", description: "Just start writing with plain text.", icon: Type, keywords: "paragraph", run: (e) => e.commands.setParagraph?.() },
  { label: "Heading 1", description: "Big section heading.", icon: Heading1, keywords: "h1 title", run: (e) => e.commands.setHeading?.({ level: 1 }) },
  { label: "Heading 2", description: "Medium section heading.", icon: Heading2, keywords: "h2 subtitle", run: (e) => e.commands.setHeading?.({ level: 2 }) },
  { label: "Heading 3", description: "Small section heading.", icon: Heading3, keywords: "h3", run: (e) => e.commands.setHeading?.({ level: 3 }) },
  { label: "Bulleted list", description: "Create a simple bulleted list.", icon: List, keywords: "ul unordered", run: (e) => e.commands.toggleBulletList?.() },
  {
    label: "Numbered list",
    description: "Create a list with numbering.",
    icon: ListOrdered,
    keywords: "ol ordered",
    run: (e) => e.commands.toggleOrderedList?.(),
  },
  {
    label: "To-do list",
    description: "Track tasks with a to-do list.",
    icon: ListChecks,
    keywords: "todo checkbox task",
    run: (e) => e.commands.setChecklist?.(),
  },
  { label: "Quote", description: "Capture a quote.", icon: Quote, keywords: "blockquote", run: (e) => e.commands.toggleBlockquote?.() },
  { label: "Code", description: "Capture a code snippet.", icon: Code, keywords: "codeblock pre", run: (e) => e.commands.setCodeBlock?.() },
  { label: "Callout", description: "Make writing stand out.", icon: StickyNote, keywords: "note aside", run: (e) => e.commands.wrapInCallout?.() },
  { label: "Divider", description: "Visually divide blocks.", icon: Minus, keywords: "hr rule line", run: (e) => e.commands.insertHorizontalRule?.() },
  { label: "Table", description: "Add a simple table.", icon: Table, keywords: "grid", run: (e) => e.commands.insertTable?.({ rows: 3, columns: 3 }) },
];

const text = (item: SlashItem) => `${item.label} ${item.keywords ?? ""}`;

/**
 * The `/` menu. Needs `defineTrigger({ chars: { "/": "slash" } })` in the editor. Its look comes from
 * the --menu-* tokens: --menu-bg, --menu-radius, --menu-shadow, --menu-highlight, --menu-icon-bg.
 */
export function SlashMenu({ items = basicBlocks, className }: { items?: SlashItem[]; className?: string }) {
  return (
    <SuggestionMenu.Root kind="slash" items={items} itemToString={text} onSelect={(item, editor) => item.run(editor)}>
      <SuggestionMenu.Popup
        className={cn(
          "z-50 flex max-h-[min(var(--available-height),22rem)] w-(--menu-width,20rem) flex-col overflow-y-auto overscroll-contain p-(--menu-padding,0.25rem)",
          "rounded-(--menu-radius,0.5rem) border-(--menu-border,var(--color-border)) border bg-(--menu-bg,var(--color-popover)) text-(--menu-text,var(--color-popover-foreground)) shadow-(--menu-shadow,var(--shadow-lg))",
          className,
        )}
      >
        {(results: SlashItem[]) => (
          <>
            <div className="px-2 pt-1.5 pb-1 text-(--menu-muted,var(--color-muted-foreground)) text-xs">Basic blocks</div>
            {results.map((item) => (
              <SuggestionMenu.Item
                key={item.label}
                item={item}
                className="flex cursor-default select-none items-center gap-2.5 rounded-(--menu-item-radius,0.375rem) px-2 py-1 data-highlighted:bg-(--menu-highlight,var(--color-accent)) data-highlighted:text-(--menu-highlight-text,inherit)"
              >
                <span className="flex size-(--menu-icon-size,2.5rem) flex-none items-center justify-center rounded-(--menu-icon-radius,0.375rem) border border-(--menu-icon-border,var(--color-border)) bg-(--menu-icon-bg,var(--color-background))">
                  <item.icon className="size-[1.1rem]" strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-(length:--menu-text-size,0.875rem)">{item.label}</span>
                  {item.description && <span className="truncate text-(--menu-muted,var(--color-muted-foreground)) text-xs">{item.description}</span>}
                </span>
              </SuggestionMenu.Item>
            ))}
            <SuggestionMenu.Empty className="px-2 py-1.5 text-(--menu-muted,var(--color-muted-foreground)) text-sm">No results</SuggestionMenu.Empty>
          </>
        )}
      </SuggestionMenu.Popup>
    </SuggestionMenu.Root>
  );
}
