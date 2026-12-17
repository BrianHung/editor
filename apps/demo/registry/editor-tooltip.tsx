"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { ariaKeyShortcuts as bindingsAria, keysOf, type NamedCommand } from "@editor-components/core";
import { shallowEqual, useEditorState, usePortalContainer } from "@editor-components/react";
import { createContext, type ReactElement, type ReactNode, useContext, useMemo, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * The hint's tokens where its button is, read once it is drawn: a host sets them on a class around
 * its buttons, which may sit outside the editor, as a message box's model menu does.
 */
function useTokens(trigger: Element | null) {
  return useMemo(() => {
    const style = trigger && getComputedStyle(trigger);
    const token = (name: string) => style?.getPropertyValue(name).trim() ?? "";
    const side = token("--editor-tooltip-side");
    return {
      delay: ms(token("--editor-tooltip-delay"), 600),
      side: isSide(side) ? side : "top",
      gap: Number.parseFloat(token("--editor-tooltip-offset")) || 6,
    };
  }, [trigger]);
}

const ms = (value: string, fallback: number) => {
  const n = Number.parseFloat(value);
  return Number.isNaN(n) ? fallback : value.endsWith("ms") || !value.endsWith("s") ? n : n * 1000;
};

const SIDES = ["top", "bottom", "left", "right"] as const;
type Side = (typeof SIDES)[number];
const isSide = (value: string): value is Side => SIDES.some((side) => side === value);

const KEY_NAMES: Record<string, string> = {
  "⌘": "Meta",
  "⌥": "Alt",
  "⇧": "Shift",
  "⌃": "Control",
  "↑": "ArrowUp",
  "↓": "ArrowDown",
  "←": "ArrowLeft",
  "→": "ArrowRight",
  Del: "Delete",
};

/** Keys as they are shown, `["⌘", "⇧", "S"]`, as `aria-keyshortcuts` names them: `Meta+Shift+S`. */
export const ariaKeyShortcuts = (keys: readonly string[]) => keys.map((key) => KEY_NAMES[key] ?? key.toUpperCase()).join("+");

// prosemirror-keymap's test for what `Mod` is.
const mac = typeof navigator !== "undefined" && /Mac|iP(hone|[oa]d)/.test(navigator.platform);

/** How a key is shown, by its ProseMirror name: symbols on a Mac. */
const SYMBOLS: Readonly<Record<string, string>> = mac
  ? {
      Mod: "⌘",
      Meta: "⌘",
      Cmd: "⌘",
      Alt: "⌥",
      Shift: "⇧",
      Ctrl: "⌃",
      Enter: "↵",
      Backspace: "⌫",
      ArrowUp: "↑",
      ArrowDown: "↓",
      ArrowLeft: "←",
      ArrowRight: "→",
    }
  : { Mod: "Ctrl", Alt: "Alt", Shift: "Shift", Ctrl: "Ctrl", Enter: "Enter", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };

/**
 * Words for keys, by their ProseMirror names, in place of the symbols: `{ Shift: "Shift", Alt:
 * "Option", Enter: "Return" }` for an app that spells them. Wrap the editor in `<KeyNames.Provider value={…}>`.
 */
export const KeyNames = createContext<Readonly<Record<string, string>>>({});

/** A binding as ProseMirror writes it, `Mod-Shift-x`, as the keys shown: `["⌘", "⇧", "X"]`. */
export const keyLabels = (binding: string, names: Readonly<Record<string, string>> = {}): string[] =>
  binding.split(/-(?!$)/).map((key) => names[key] ?? SYMBOLS[key] ?? (key.length === 1 ? key.toUpperCase() : key));

/**
 * The keys `command` is bound to in the editor, as shown (`["⌘", "B"]`), read from its keymap
 * (`keysOf`), so a hint names the key the editor has, after any `bind`; none while it is unbound.
 */
export function useShortcut(command: NamedCommand | undefined): { keys: string[]; aria: string } | undefined {
  const names = useContext(KeyNames);
  const bindings = useEditorState((state) => (command ? keysOf(state, command) : []), shallowEqual);
  const first = bindings[0];
  return first === undefined ? undefined : { keys: keyLabels(first, names), aria: bindingsAria(bindings) };
}

export interface EditorTooltipProps {
  /** What it says. In a `<b>`, the words to stand out: `<><b>Drag</b> to move</>`. */
  label: ReactNode;
  /** The command the button runs, inside an `Editor.Root`: its keys, read from the editor's keymap, show after the label, and are the button's `aria-keyshortcuts`. */
  command?: NamedCommand | undefined;
  /** Keys to show for a button that runs no named command, each in its own box where a style boxes them: `["⌘", "B"]`. */
  keys?: readonly string[] | undefined;
  /** Which side of the trigger it shows on. Unset, the style says (--editor-tooltip-side), or above. */
  side?: Side | undefined;
  /** Classes for the hint: a host's own look for its buttons' hints, as --editor-tooltip-* tokens set on a class. */
  className?: string | undefined;
  /** The button it describes. It keeps its own aria-label; the tooltip only shows. */
  children: ReactElement;
}

/**
 * A hint over an editor button, after the pointer rests on it or the keys move focus to it: your
 * shadcn Tooltip with its keys in Kbd, styled by the --editor-tooltip-* tokens, its delay, side and
 * gap included, so each style matches its app's: the keys after the label, or under it
 * (--editor-tooltip-direction: column).
 */
export function EditorTooltip({ command, ...props }: EditorTooltipProps) {
  // Only a command's keys need the editor: a hint without one works on any button.
  return command ? <CommandTooltip command={command} {...props} /> : <Hint {...props} aria={props.keys && ariaKeyShortcuts(props.keys)} />;
}

function CommandTooltip({ command, keys, ...props }: EditorTooltipProps & { command: NamedCommand }) {
  const bound = useShortcut(command);
  return <Hint {...props} keys={bound?.keys ?? keys} aria={bound?.aria ?? (keys && ariaKeyShortcuts(keys))} />;
}

function Hint({ label, keys, aria, side, className, children }: Omit<EditorTooltipProps, "command"> & { aria: string | undefined }) {
  const container = usePortalContainer();
  const [trigger, setTrigger] = useState<Element | null>(null);
  const tokens = useTokens(trigger);
  const [open, setOpen] = useState(false);
  return (
    <Tooltip
      open={open}
      onOpenChange={(next, details) => {
        // Shown for focus from the keys, not for the focus a click gives.
        if (next && details.reason === "trigger-focus" && !(details.event.target instanceof Element && details.event.target.matches(":focus-visible"))) return;
        // Escape hides it and goes on to the toolbar or menu the button is in, which acts on it too.
        if (details.reason === "escape-key") {
          details.cancel();
          details.allowPropagation();
        }
        setOpen(next);
      }}
    >
      <TooltipTrigger ref={setTrigger} delay={tokens.delay} render={children} {...(aria && { "aria-keyshortcuts": aria })} />
      <TooltipPrimitive.Portal container={container}>
        <TooltipPrimitive.Positioner side={side ?? tokens.side} sideOffset={tokens.gap} className="z-50">
          <TooltipPrimitive.Popup
            data-slot="editor-tooltip"
            className={cn(
              "flex max-w-xs [flex-direction:var(--editor-tooltip-direction)] items-center gap-(--editor-tooltip-gap) whitespace-pre-line rounded-(--editor-tooltip-radius) border-(length:--editor-tooltip-border-width) border-(--editor-tooltip-border) bg-(--editor-tooltip-background) px-(--editor-tooltip-padding-x) py-(--editor-tooltip-padding-y) text-center [font-weight:var(--editor-tooltip-font-weight)] font-editor text-[var(--editor-tooltip-muted,var(--editor-tooltip-foreground))] text-(length:--editor-tooltip-font-size) leading-(--editor-tooltip-line-height) [box-shadow:var(--editor-tooltip-shadow)]",
              "[&_b]:[font-weight:inherit] [&_b]:text-(--editor-tooltip-foreground)",
              // Fades in by the style's --editor-tooltip-duration and -easing; goes at once.
              "transition-opacity duration-(--editor-tooltip-duration) ease-(--editor-tooltip-easing) data-starting-style:opacity-0 data-ending-style:duration-0 motion-reduce:transition-none",
              className,
            )}
          >
            {/* A square turned 45°, its centre 2px inside the edge, as shadcn's. */}
            <TooltipPrimitive.Arrow className="size-(--editor-tooltip-arrow-size) rotate-45 rounded-[2px] bg-(--editor-tooltip-background) [display:var(--editor-tooltip-arrow-display)] data-[side=bottom]:-top-[calc(var(--editor-tooltip-arrow-size)*0.3)] data-[side=left]:-right-[calc(var(--editor-tooltip-arrow-size)*0.3)] data-[side=right]:-left-[calc(var(--editor-tooltip-arrow-size)*0.3)] data-[side=top]:-bottom-[calc(var(--editor-tooltip-arrow-size)*0.3)]" />
            <span>{label}</span>
            {keys && (
              <span data-slot="editor-tooltip-keys" className="flex gap-(--editor-tooltip-key-gap)">
                {keys.map((key, i) => (
                  <Kbd
                    // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
                    key={i}
                    className="h-(--editor-tooltip-key-height) w-auto min-w-(--editor-tooltip-key-height) rounded-(--editor-tooltip-key-radius) border-(length:--editor-tooltip-border-width) border-(--editor-tooltip-key-border) bg-(--editor-tooltip-key-background) px-(--editor-tooltip-key-padding) font-(--editor-tooltip-key-font-weight) font-editor text-[length:inherit] text-[color:var(--editor-tooltip-key-foreground,var(--editor-tooltip-muted,var(--editor-tooltip-foreground)))]"
                  >
                    {key}
                  </Kbd>
                ))}
              </span>
            )}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </Tooltip>
  );
}
