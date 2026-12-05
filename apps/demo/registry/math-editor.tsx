"use client";

import { MathEditor as Parts, useMathEditor } from "@editor-components/math/react";
import { CornerDownLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The popover for an equation's TeX, under the equation while it is open, as Notion has it. The
 * equation previews in place as you type. Styled by the --editor-menu-* tokens.
 */
export function MathEditor({ className }: { className?: string }) {
  const { block } = useMathEditor();
  return (
    <Parts.Root
      className={cn(
        "z-50 flex w-[min(var(--available-width),28rem)] flex-col gap-1.5 p-(--editor-menu-padding)",
        "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
        className,
      )}
    >
      <div className="flex items-start gap-1.5">
        <Parts.Input
          placeholder={block ? "E = mc^2" : "x^2"}
          className="field-sizing-content min-h-8 max-h-48 flex-1 resize-none rounded-editor-menu-item bg-editor-menu-highlight px-2 py-1.5 font-mono text-base outline-none placeholder:text-editor-menu-muted sm:text-sm"
        />
        <Parts.Done className="inline-flex h-8 flex-none touch-manipulation select-none items-center gap-1 rounded-editor-menu-item bg-primary px-2.5 font-medium text-primary-foreground text-sm transition-transform duration-100 ease-out active:scale-[0.97]">
          Done
          <span className="flex items-center gap-0.5 opacity-70">
            {block && <kbd className="font-sans">⌘</kbd>}
            <CornerDownLeft className="size-3.5" />
          </span>
        </Parts.Done>
      </div>
      <Parts.Error className="px-2 pb-1 text-destructive text-xs" />
    </Parts.Root>
  );
}
