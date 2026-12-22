"use client";

import { Command } from "@editor-components/core";
import { ariaKeyShortcuts as bindingsAria, shallowEqual, useEditorState, usePortalContainer } from "@editor-components/react";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { type ComponentProps, createContext, type ReactElement, type ReactNode, useContext, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const SIDES = ["top", "bottom", "left", "right"] as const;
type Side = (typeof SIDES)[number];

/** The side every `EditorTooltip` inside shows on, unless it says: a style whose hints sit under their buttons. */
const DefaultSide = createContext<Side>("top");

export interface EditorTooltipProviderProps extends ComponentProps<typeof TooltipProvider> {
  /** Which side of their buttons the hints inside show on. Default `"top"`. */
  side?: Side | undefined;
}

/**
 * Your shadcn/ui `TooltipProvider` for the hints inside, its `delay` and `closeDelay` included, and
 * the side they show on: `<EditorTooltipProvider side="bottom" delay={330}>` for a page whose hints
 * sit under the toolbar, after a third of a second.
 */
export function EditorTooltipProvider({ side = "top", ...props }: EditorTooltipProviderProps) {
  return (
    <DefaultSide.Provider value={side}>
      <TooltipProvider {...props} />
    </DefaultSide.Provider>
  );
}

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
export function useShortcut(command: Command.Named | undefined): { keys: string[]; aria: string } | undefined {
  const names = useContext(KeyNames);
  const bindings = useEditorState((state) => (command ? Command.keysOf(state, command) : []), shallowEqual);
  const first = bindings[0];
  return first === undefined ? undefined : { keys: keyLabels(first, names), aria: bindingsAria(bindings) };
}

export interface EditorTooltipProps extends Omit<TooltipPrimitive.Popup.Props, "children"> {
  /** What it says. In a `<b>`, the words to stand out: `<><b>Drag</b> to move</>`. */
  label: ReactNode;
  /** The command the button runs, inside an `Editor.Root`: its keys, read from the editor's keymap, show after the label, and are the button's `aria-keyshortcuts`. */
  command?: Command.Named | undefined;
  /** Keys to show for a button that runs no named command, each in its own box where a style boxes them: `["⌘", "B"]`. */
  keys?: readonly string[] | undefined;
  /** Which side of the trigger it shows on. Unset, the nearest `EditorTooltipProvider`'s, or above. */
  side?: Side | undefined;
  /** How long the pointer rests on the button before it shows, in ms. Unset, your `TooltipProvider`'s `delay`, or 600. */
  delay?: number | undefined;
  /** The button it describes. It keeps its own aria-label; the tooltip only shows. */
  children: ReactElement;
}

/**
 * A hint over an editor button, after the pointer rests on it or the keys move focus to it: your
 * shadcn/ui `Tooltip` with its keys in your `Kbd`, drawn by the --editor-tooltip-* tokens, its gap
 * (--editor-tooltip-offset) and arrow included, so each style matches its app's: the keys after the
 * label, or under it (--editor-tooltip-direction: column). Its popup is Base UI's positioner and
 * popup, as `EditorPopoverContent` is, so it portals into the editor's container.
 */
export function EditorTooltip({ command, className, ...props }: EditorTooltipProps) {
  // Only a command's keys need the editor: a hint without one works on any button.
  return command ? (
    <CommandTooltip data-slot="editor-tooltip" command={command} className={className} {...props} />
  ) : (
    <Hint data-slot="editor-tooltip" className={className} {...props} aria={props.keys && ariaKeyShortcuts(props.keys)} />
  );
}

function CommandTooltip({ command, keys, ...props }: EditorTooltipProps & { command: Command.Named }) {
  const bound = useShortcut(command);
  return <Hint {...props} keys={bound?.keys ?? keys} aria={bound?.aria ?? (keys && ariaKeyShortcuts(keys))} />;
}

function Hint({ label, keys, aria, side, delay, className, children, ...props }: Omit<EditorTooltipProps, "command"> & { aria: string | undefined }) {
  const container = usePortalContainer();
  const defaultSide = useContext(DefaultSide);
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
      <TooltipTrigger delay={delay} render={children} {...(aria && { "aria-keyshortcuts": aria })} />
      <TooltipPrimitive.Portal container={container}>
        {/* The gap is the popup's margin, so the style's --editor-tooltip-offset sets it from CSS. */}
        <TooltipPrimitive.Positioner side={side ?? defaultSide} sideOffset={0} className="isolate z-50">
          <TooltipPrimitive.Popup
            data-slot="editor-tooltip"
            className={cn(
              "flex w-fit max-w-xs [flex-direction:var(--editor-tooltip-direction)] items-center gap-(--editor-tooltip-gap) whitespace-pre-line rounded-(--editor-tooltip-radius) border-(length:--editor-tooltip-border-width) border-(--editor-tooltip-border) bg-(--editor-tooltip-background) px-(--editor-tooltip-padding-x) py-(--editor-tooltip-padding-y) text-center [font-weight:var(--editor-tooltip-font-weight)] font-editor text-[var(--editor-tooltip-muted,var(--editor-tooltip-foreground))] text-(length:--editor-tooltip-font-size) leading-(--editor-tooltip-line-height) [box-shadow:var(--editor-tooltip-shadow)]",
              "data-[side=top]:mb-(--editor-tooltip-offset) data-[side=bottom]:mt-(--editor-tooltip-offset) data-[side=left]:me-(--editor-tooltip-offset) data-[side=right]:ms-(--editor-tooltip-offset)",
              "[&_b]:[font-weight:inherit] [&_b]:text-(--editor-tooltip-foreground)",
              "has-data-[slot=kbd]:pr-(--editor-tooltip-padding-x) **:data-[slot=kbd]:rounded-(--editor-tooltip-key-radius)",
              // Fades in by the style's --editor-tooltip-duration and -easing; goes at once.
              "transition-opacity duration-(--editor-tooltip-duration) ease-(--editor-tooltip-easing) data-starting-style:opacity-0 data-ending-style:duration-0 motion-reduce:transition-none",
              className,
            )}
            {...props}
          >
            <span>{label}</span>
            {keys && (
              <span data-slot="editor-tooltip-keys" dir="ltr" className="flex gap-(--editor-tooltip-key-gap)">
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
            {/* A square turned 45°, its centre 2px inside the edge, as shadcn/ui's tooltip draws it. */}
            <TooltipPrimitive.Arrow
              data-slot="editor-tooltip-arrow"
              className="size-(--editor-tooltip-arrow-size) translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] bg-(--editor-tooltip-background) fill-(--editor-tooltip-background) [display:var(--editor-tooltip-arrow-display)] data-[side=bottom]:top-1 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-2.5"
            />
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </Tooltip>
  );
}
