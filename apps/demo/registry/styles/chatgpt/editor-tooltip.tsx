// chatgpt's copy of registry/editor-tooltip.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { Command } from "@editor-components/core";
import { ariaKeyShortcuts as bindingsAria, useEditorState } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { type ComponentProps, createContext, type ReactElement, type ReactNode, useContext, useState } from "react";
import { EditorPositioner } from "@/components/ui/editor-popover";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const SIDES = ["top", "bottom", "left", "right"] as const;
type Side = (typeof SIDES)[number];

/** The side every `EditorTooltip` inside shows on, unless it says: a style whose hints sit under their buttons. */
const DefaultSide = createContext<Side>("top");

/**
 * How long the pointer rests on a button before its hint shows, unless the hint says. The editor's
 * own, not the app's `TooltipProvider`'s, which a shadcn/ui app sets to 0 for its sidebar: moving
 * across a toolbar shouldn't spray hints.
 */
const HINT_DELAY = 500;
const DefaultDelay = createContext(HINT_DELAY);

export interface EditorTooltipProviderProps extends ComponentProps<typeof TooltipProvider> {
  /** Which side of their buttons the hints inside show on. Default `"top"`. */
  side?: Side | undefined;
  /** How long the pointer rests on a button before its hint shows, in ms. Default 500. */
  delay?: number | undefined;
}

/**
 * Your shadcn/ui `TooltipProvider` for the hints inside, its `closeDelay` included, with the side
 * they show on and how long they wait: `<EditorTooltipProvider side="bottom" delay={330}>` for a
 * page whose hints sit under the toolbar, after a third of a second.
 */
export function EditorTooltipProvider({ side = "top", delay = HINT_DELAY, ...props }: EditorTooltipProviderProps) {
  return (
    <DefaultSide.Provider value={side}>
      <DefaultDelay.Provider value={delay}>
        <TooltipProvider delay={delay} {...props} />
      </DefaultDelay.Provider>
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
  /** How long the pointer rests on the button before it shows, in ms. Unset, the nearest `EditorTooltipProvider`'s, or 500. */
  delay?: number | undefined;
  /** The button it describes. It keeps its own aria-label; the tooltip only shows. */
  children: ReactElement;
}

/**
 * A hint over an editor button, after the pointer rests on it or the keys move focus to it: your
 * shadcn/ui `Tooltip` with its keys in your `Kbd`, 6px from the button, so a style can set its
 * gap, arrow and layout from CSS: the keys after the label, or under it. Its popup is Base UI's positioner and
 * popup, as `EditorPopoverContent` is, so it portals into the editor's container.
 */
export function EditorTooltip({ command, className, ...props }: EditorTooltipProps) {
  // Only a command's keys need the editor: a hint without one works on any button.
  return command ? (
    <CommandTooltip data-slot="editor-tooltip" command={command} className={cn("rounded-[6px] px-2 py-1 leading-[1.4] duration-0", className)} {...props} />
  ) : (
    <Hint data-slot="editor-tooltip" className={cn("rounded-[6px] px-2 py-1 leading-[1.4] duration-0", className)} {...props} aria={props.keys && ariaKeyShortcuts(props.keys)} />
  );
}

function CommandTooltip({ command, keys, ...props }: EditorTooltipProps & { command: Command.Named }) {
  const bound = useShortcut(command);
  return <Hint {...props} keys={bound?.keys ?? keys} aria={bound?.aria ?? (keys && ariaKeyShortcuts(keys))} />;
}

function Hint({ label, keys, aria, side, delay, className, children, ...props }: Omit<EditorTooltipProps, "command"> & { aria: string | undefined }) {
  const defaultSide = useContext(DefaultSide);
  const defaultDelay = useContext(DefaultDelay);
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
      <TooltipTrigger delay={delay ?? defaultDelay} render={children} {...(aria && { "aria-keyshortcuts": aria })} />
      {/* The gap is the popup's margin, so a style sets it from CSS. */}
      <EditorPositioner parts={TooltipPrimitive} side={side ?? defaultSide} sideOffset={0}>
        <TooltipPrimitive.Popup
          data-slot="editor-tooltip"
          className={cn(
            "flex w-fit max-w-xs items-center gap-1.5 whitespace-pre-line bg-foreground text-center font-normal font-sans text-background text-xs shadow-none [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-2 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:rounded-[16px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-popover [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:py-1.25 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:font-semibold [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-foreground [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-[length:14px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:leading-4.5 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[box-shadow:0_8px_18px_--alpha(var(--foreground)/20%)] dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[box-shadow:0_8px_18px_--alpha(var(--popover)/20%)] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[&_b]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[&_b]:text-foreground rounded-[6px] px-2 py-1 leading-[1.4] cn-editor-tooltip-popup",
            "cn-editor-tooltip-popup-tooltip-offset data-[side=top]:mb-1.5 data-[side=bottom]:mt-1.5 data-[side=left]:me-1.5 data-[side=right]:ms-1.5",
            "cn-editor-tooltip-popup-tooltip-foreground [&_b]:[font-weight:inherit] [&_b]:text-background",
            "cn-editor-tooltip-popup-padding-x **:data-[slot=kbd]:rounded-[max(0px,calc(var(--radius)_-_7px))]",
            // Fades in over 150ms; goes at once, as nothing changes as it ends.
            "transition-opacity ease-out data-starting-style:opacity-0 motion-reduce:transition-none duration-0 cn-editor-tooltip-popup-tooltip-duration",
            className,
          )}
          {...props}
        >
          <span>{label}</span>
          {keys && (
            <span data-slot="editor-tooltip-keys" dir="ltr" className="flex gap-0.5 [.chatgpt-hint_&]:[align-items:center] [.chatgpt-hint_&]:h-4.5 [.chatgpt-hint_&]:px-1.5 [.chatgpt-hint_&]:rounded-[8px] [.chatgpt-hint_&]:bg-popover dark:[.chatgpt-hint_&]:bg-foreground/25 [.chatgpt-hint_&]:tracking-[-0.15px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-0">
              {keys.map((key, i) => (
                <Kbd
                  // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
                  key={i}
                  className="h-4.5 w-auto min-w-4.5 rounded-[max(0px,calc(var(--radius)_-_7px))] bg-transparent px-0.75 font-sans text-[length:inherit] text-background [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:h-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:min-w-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:px-0 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-foreground cn-editor-tooltip-kbd"
                >
                  {key}
                </Kbd>
              ))}
            </span>
          )}
          {/* A square turned 45°, its centre 2px inside the edge, as shadcn/ui's tooltip draws it. */}
          <TooltipPrimitive.Arrow
            data-slot="editor-tooltip-arrow"
            className="size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-xs bg-foreground fill-foreground data-[side=bottom]:top-1 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-2.5 hidden [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-popover [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:fill-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:fill-popover"
          />
        </TooltipPrimitive.Popup>
      </EditorPositioner>
    </Tooltip>
  );
}
