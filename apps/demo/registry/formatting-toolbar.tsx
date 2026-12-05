"use client";

import { BubbleMenu, Toolbar } from "@editor-components/react";
import { Bold, Code, Italic, type LucideIcon, Strikethrough, Underline } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const MARKS: { mark: string; label: string; icon: LucideIcon; keys: string }[] = [
  { mark: "strong", label: "Bold", icon: Bold, keys: "⌘B" },
  { mark: "em", label: "Italic", icon: Italic, keys: "⌘I" },
  { mark: "underline", label: "Underline", icon: Underline, keys: "⌘U" },
  { mark: "strike", label: "Strikethrough", icon: Strikethrough, keys: "⌘⇧S" },
  { mark: "code", label: "Code", icon: Code, keys: "⌘E" },
];

const button =
  "inline-flex size-(--editor-toolbar-button-size) items-center justify-center rounded-editor-toolbar-button text-editor-toolbar-foreground outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 data-active:text-editor-toolbar-active";

/** Buttons for the marks the editor has. Pass `marks` to choose and order them. */
export function MarkButtons({ marks = MARKS.map((m) => m.mark) }: { marks?: string[] }) {
  return marks.map((name) => {
    const m = MARKS.find((x) => x.mark === name);
    if (!m) return null;
    return (
      <Toolbar.Mark key={m.mark} mark={m.mark} aria-label={m.label} title={`${m.label} ${m.keys}`} className={button}>
        <m.icon className="size-(--editor-toolbar-icon-size)" strokeWidth={2} />
      </Toolbar.Mark>
    );
  });
}

/** A formatting row, for above a message box (Slack) or anywhere. */
export function FormattingToolbar({ className, children, marks }: { className?: string; children?: ReactNode; marks?: string[] }) {
  return (
    <Toolbar.Root aria-label="Formatting" className={cn("flex items-center gap-(--editor-toolbar-gap)", className)}>
      <MarkButtons marks={marks} />
      {children}
    </Toolbar.Root>
  );
}

/** The same row floating over selected text, as Notion and Linear have it. */
export function BubbleToolbar({ className, marks }: { className?: string; marks?: string[] }) {
  return (
    <BubbleMenu className="z-50">
      <FormattingToolbar
        marks={marks}
        className={cn(
          "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-(--editor-menu-padding) text-editor-menu-foreground shadow-editor-menu",
          className,
        )}
      />
    </BubbleMenu>
  );
}
