// linear's copy of registry/math-editor.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { usePhrase, usePopup } from "@editor-components/react";
import { math, MathEditor as Parts } from "@editor-components/math/react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorPopoverContent, type EditorPopoverContentProps, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * The popover for an equation's TeX, under the equation while it is open. The equation previews in
 * place as you type, and says so while the TeX doesn't parse. Your `EditorPopoverContent`, anchored to the
 * equation, in shadcn's popover colors. With `math({ edit: "in-place" })` the source
 * is edited in the line instead, and this never opens.
 */
export function MathEditor({ className, ...props }: EditorPopoverContentProps) {
  const finalFocus = useFinalFocus();
  const { open, target, anchor, close } = usePopup(math.editor);
  const block = !!target?.block;
  const say = usePhrase();
  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the text.
        if (!next) close({ focus: reason === "escape-key" });
      }}
    >
      <EditorPopoverContent
        data-slot="math-editor"
        anchor={anchor}
        side="bottom"
        align="start"
        sideOffset={block ? 0 : 8}
        collisionPadding={8}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        aria-label={say(block ? "Block equation" : "Inline equation")}
        initialFocus={false}
        finalFocus={finalFocus}
        className={cn(
          "flex w-[min(var(--available-width),25rem)] origin-(--transform-origin) flex-col gap-0 overflow-hidden p-0 text-[length:inherit] outline-none",
          "border bg-popover text-popover-foreground ring-0 rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)]",
          "data-open:animate-none data-closed:animate-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
          className,
        )}
        {...props}
      >
        <div data-slot="math-editor-source" className="flex items-start px-2.5 py-2 bg-muted-foreground/16">
          <Parts.Input
            render={<Textarea />}
            className="me-2 max-h-[50vh] min-h-0 w-auto min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent p-0 font-mono text-base leading-[1.5] focus-visible:ring-0 sm:text-sm md:text-sm dark:bg-transparent placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62 cn-math-editor-input"
          />
          <Parts.Done
            render={<Button />}
            className="h-6 flex-none touch-manipulation gap-1 rounded-md border-0 px-1.5 transition-transform duration-100 ease-out hover:bg-primary active:not-aria-[haspopup]:translate-y-0 active:scale-[0.97]"
          >
            {say("Done")}
            <EditorIcons.enter aria-hidden className="size-3.5" />
          </Parts.Done>
        </div>
        <Parts.ErrorMessage className="px-2.5 py-2 text-destructive/80 text-xs leading-[1.5] before:content-['Invalid_equation:_']" />
      </EditorPopoverContent>
    </Popover>
  );
}
