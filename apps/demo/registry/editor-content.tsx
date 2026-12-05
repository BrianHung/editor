"use client";

import { Editor, type EditorContentProps } from "editor-components";
import { cn } from "@/lib/utils";

/*
 * The text's look, as Tailwind classes on the editable element. Every value is a token with a
 * default, so a look (Notion, Linear, Slack…) is a handful of CSS variables on any ancestor:
 * --editor-font, --editor-size, --editor-leading, --editor-block-gap, --editor-h1…h3,
 * --editor-heading-weight, --editor-muted, --editor-code-bg, --editor-accent, --editor-radius.
 */
export const editorContentClassName = cn(
  "min-h-[1lh] whitespace-pre-wrap break-words outline-none",
  "font-(family-name:--editor-font,inherit) text-[length:var(--editor-size,1rem)] leading-(--editor-leading,1.5) text-(--editor-text,var(--color-foreground))",
  "[&>*]:my-(--editor-block-gap,0.125rem) [&>*:first-child]:mt-0",
  "[&_h1]:mt-[1.4em] [&_h1]:text-[length:var(--editor-h1,1.875em)] [&_h1]:leading-tight [&_h1]:font-(--editor-heading-weight,600)",
  "[&_h2]:mt-[1.2em] [&_h2]:text-[length:var(--editor-h2,1.5em)] [&_h2]:leading-tight [&_h2]:font-(--editor-heading-weight,600)",
  "[&_h3]:mt-[1em] [&_h3]:text-[length:var(--editor-h3,1.25em)] [&_h3]:leading-snug [&_h3]:font-(--editor-heading-weight,600)",
  "[&_ul]:pl-[1.6em] [&_ul]:list-disc [&_ol]:pl-[1.6em] [&_ol]:list-decimal [&_li]:my-(--editor-block-gap,0.125rem) [&_li>p]:my-0",
  "[&_blockquote]:border-l-[3px] [&_blockquote]:border-current [&_blockquote]:pl-[0.9em]",
  "[&_code]:rounded-[0.25em] [&_code]:bg-(--editor-code-bg,var(--color-muted)) [&_code]:px-[0.3em] [&_code]:py-[0.1em] [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-(--editor-code-text,inherit)",
  "[&_pre]:rounded-(--editor-radius,0.375rem) [&_pre]:bg-(--editor-code-bg,var(--color-muted)) [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-[0.85em] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em]",
  "[&_hr]:my-3 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-(--editor-line,var(--color-border))",
  "[&_a]:text-(--editor-link,inherit) [&_a]:underline [&_a]:decoration-(--editor-muted,var(--color-muted-foreground)) [&_a]:underline-offset-[3px]",
  "[&_[data-placeholder]]:before:pointer-events-none [&_[data-placeholder]]:before:float-left [&_[data-placeholder]]:before:h-0 [&_[data-placeholder]]:before:text-(--editor-muted,var(--color-muted-foreground)) [&_[data-placeholder]]:before:content-[attr(data-placeholder)]",
  "[&_[data-checklist]]:flex [&_[data-checklist]]:items-start [&_[data-checklist]]:gap-2",
  "[&_[data-checklist-box]]:mt-[calc((1lh-1em)/2+0.05em)] [&_[data-checklist-box]]:size-[1em] [&_[data-checklist-box]]:flex-none [&_[data-checklist-box]]:cursor-pointer [&_[data-checklist-box]]:rounded-[0.2em] [&_[data-checklist-box]]:border-[1.5px] [&_[data-checklist-box]]:border-current",
  "[&_[data-checked=true]_[data-checklist-box]]:border-(--editor-accent,var(--color-primary)) [&_[data-checked=true]_[data-checklist-box]]:bg-(--editor-accent,var(--color-primary))",
  "[&_[data-checked=true]_[data-checklist-text]]:text-(--editor-muted,var(--color-muted-foreground)) [&_[data-checked=true]_[data-checklist-text]]:line-through [&_[data-checklist-text]]:min-w-0 [&_[data-checklist-text]]:flex-1",
  "[&_[data-toggle-list]]:list-none",
  "[&_[data-callout]]:flex [&_[data-callout]]:gap-2 [&_[data-callout]]:rounded-(--editor-radius,0.375rem) [&_[data-callout]]:bg-(--editor-code-bg,var(--color-muted)) [&_[data-callout]]:p-4",
  "[&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-(--editor-line,var(--color-border)) [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_th]:border [&_th]:px-2 [&_th]:py-1",
);

/** The editable text, styled. Put it inside `<Editor.Root>`. */
export function EditorContent({ className, ...props }: EditorContentProps) {
  return <Editor.Content className={cn(editorContentClassName, className)} {...props} />;
}
