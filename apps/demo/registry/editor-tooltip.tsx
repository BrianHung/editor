"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import { useEditorView, usePortalContainer } from "@editor-components/react";
import { type ReactElement, type ReactNode, useState } from "react";
import { cn } from "@/lib/utils";

/** A token's value where the editor is, read once: `--editor-tooltip-delay`. */
function useToken(token: string): string {
  const view = useEditorView();
  const [value] = useState(() => (view?.dom ? getComputedStyle(view.dom).getPropertyValue(token).trim() : ""));
  return value;
}

const ms = (value: string, fallback: number) => {
  const n = Number.parseFloat(value);
  return Number.isNaN(n) ? fallback : value.endsWith("ms") || !value.endsWith("s") ? n : n * 1000;
};

type Side = "top" | "bottom" | "left" | "right";

export interface EditorTooltipProps {
  /** What it says. In a `<b>`, the words to stand out: `<><b>Drag</b> to move</>`. */
  label: ReactNode;
  /** Keys that do the same, each in its own box where a style boxes them: `["⌘", "B"]`. */
  keys?: readonly string[];
  /** Which side of the trigger it shows on. Unset, the style says (--editor-tooltip-side), or above. */
  side?: Side;
  /** The button it describes. It keeps its own aria-label; the tooltip only shows. */
  children: ReactElement;
}

/**
 * A hint over an editor button, after the pointer rests on it: Base UI's Tooltip, styled by the
 * --editor-tooltip-* tokens, its delay, side and gap included, so each style matches its app's.
 */
export function EditorTooltip({ label, keys, side, children }: EditorTooltipProps) {
  const container = usePortalContainer();
  const delay = ms(useToken("--editor-tooltip-delay"), 600);
  const tokenSide = useToken("--editor-tooltip-side");
  const gap = Number.parseFloat(useToken("--editor-tooltip-offset")) || 6;
  // The pointer's alone: a key that moves focus to the button leaves Escape to the toolbar or menu it's in.
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Root open={open} onOpenChange={(next, { reason }) => (next && reason === "trigger-focus" ? undefined : setOpen(next))}>
      <Tooltip.Trigger delay={delay} render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side={side ?? ((tokenSide as Side) || "top")} sideOffset={gap} className="z-50">
          <Tooltip.Popup
            data-slot="editor-tooltip"
            className={cn(
              "flex max-w-xs items-center gap-(--editor-tooltip-gap) whitespace-pre-line rounded-(--editor-tooltip-radius) border-(length:--editor-tooltip-border-width) border-(--editor-tooltip-border) bg-(--editor-tooltip-background) px-(--editor-tooltip-padding-x) py-(--editor-tooltip-padding-y) text-center [font-weight:var(--editor-tooltip-font-weight)] font-editor text-(--editor-tooltip-muted) text-(length:--editor-tooltip-font-size) leading-(--editor-tooltip-line-height) [box-shadow:var(--editor-tooltip-shadow)]",
              "[&_b]:[font-weight:inherit] [&_b]:text-(--editor-tooltip-foreground)",
              // Fades in by the style's --editor-tooltip-duration and -easing; goes at once.
              "transition-opacity duration-(--editor-tooltip-duration) ease-(--editor-tooltip-easing) data-starting-style:opacity-0 data-ending-style:duration-0 motion-reduce:transition-none",
            )}
          >
            <span>{label}</span>
            {keys && (
              <span className="flex gap-(--editor-tooltip-key-gap)">
                {keys.map((key, i) => (
                  <kbd
                    // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
                    key={i}
                    className="flex h-(--editor-tooltip-key-height) min-w-(--editor-tooltip-key-height) items-center justify-center rounded-(--editor-tooltip-key-radius) border-(length:--editor-tooltip-border-width) border-(--editor-tooltip-key-border) px-(--editor-tooltip-key-padding) font-editor text-(--editor-tooltip-key-foreground)"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            )}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
