"use client";

import { MathEditor as Parts } from "@editor-components/math/react";
import { CornerDownLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The popover for an equation's TeX, under the equation while it is open. The equation previews in
 * place as you type; Done is off while the TeX doesn't parse. Styled by the --editor-menu-* tokens.
 */
export function MathEditor({ className }: { className?: string }) {
  return (
    <Parts.Root
      className={cn(
        "z-50 flex w-[min(var(--available-width),25rem)] flex-col overflow-hidden",
        "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
        "transition-opacity duration-150 ease-out starting:opacity-0",
        className,
      )}
    >
      <div className="flex items-start bg-editor-menu-highlight/40 px-2.5 py-2">
        <Parts.Input className="field-sizing-content me-2 max-h-[50vh] min-w-0 flex-1 resize-none bg-transparent font-mono text-base leading-[1.5] outline-none placeholder:text-editor-menu-muted sm:text-sm" />
        <Parts.Done className="inline-flex h-6 flex-none touch-manipulation select-none items-center gap-1 rounded-md bg-primary px-1.5 font-medium text-primary-foreground text-sm transition-[opacity,transform] duration-100 ease-out active:scale-[0.97] aria-disabled:opacity-40 aria-disabled:active:scale-100">
          Done
          <CornerDownLeft aria-hidden className="size-3.5" />
        </Parts.Done>
      </div>
      <Parts.Error className="px-2.5 py-2 text-destructive/80 text-xs leading-[1.5] before:content-['Invalid_equation:_']" />
    </Parts.Root>
  );
}
