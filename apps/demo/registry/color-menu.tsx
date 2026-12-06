"use client";

import { defineKeymap, Priority, withPriority } from "@editor-components/core";
import { COLORS, highlightOf, setHighlight, setTextColor, textColorOf, toggleHighlight } from "@editor-components/extensions/color";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useRef, useSyncExternalStore } from "react";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";

const name = (color: string) => color[0]!.toUpperCase() + color.slice(1);

/**
 * A letter in a text color over a highlight: what a color looks like, beside its name. Its size and
 * corners are --editor-color-swatch-size and -radius; its 1px inner ring --editor-swatch-ring-<color>,
 * by the highlight's color or else the text's, falling back to --editor-menu-border.
 */
export function ColorSwatch({ color, background }: { color?: string | null; background?: string | null }) {
  const tint = background ?? color;
  return (
    <span
      aria-hidden
      className="flex size-[var(--editor-color-swatch-size,20px)] items-center justify-center rounded-[var(--editor-color-swatch-radius,4px)] font-medium text-[length:var(--editor-color-swatch-font-size,0.8rem)]"
      style={{
        color: color ? `var(--editor-color-${color})` : undefined,
        background: background ? `var(--editor-highlight-${background})` : undefined,
        boxShadow: `inset 0 0 0 1px ${tint ? `var(--editor-swatch-ring-${tint}, var(--editor-menu-border))` : "var(--editor-swatch-ring, var(--editor-menu-border))"}`,
      }}
    >
      A
    </span>
  );
}

/** A color picked for text or for a highlight. */
export interface PickedColor {
  kind: "text" | "background";
  /** A color's name, or null for the default. */
  color: string | null;
}

let recent: PickedColor[] = [];
const listeners = new Set<() => void>();

/** Note a pick, for "Last used" lists: most recent first, each color once, five at most. */
export function rememberColor(picked: PickedColor) {
  recent = [picked, ...recent.filter((p) => p.kind !== picked.kind || p.color !== picked.color)].slice(0, 5);
  for (const listener of listeners) listener();
}

/** The colors picked lately, most recent first, as `rememberColor` noted them. */
export function useRecentColors(): PickedColor[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => recent,
    () => recent,
  );
}

/** Color the selection with the color picked last (`rememberColor`); before any pick, toggle a yellow highlight. */
export const applyLastColor: Command = (state, dispatch) => {
  const last = recent[0];
  if (!last) return toggleHighlight()(state, dispatch);
  return (last.kind === "text" ? setTextColor : setHighlight)(last.color)(state, dispatch);
};

/** ⌘⇧H applies the color picked last, ahead of `defineColor`'s highlight on the same keys. */
export const defineLastColorKey = () => withPriority(defineKeymap({ "Mod-Shift-h": applyLastColor }), Priority.high);

/** A picked color's name: "Red text", "Default background". */
export const colorName = ({ kind, color }: PickedColor) => `${color ? name(color) : "Default"} ${kind === "text" ? "text" : "background"}`;

export interface ColorItemsProps {
  /** The current text color and highlight, or null for none (or a mix). */
  text: string | null;
  background: string | null;
  /** Called with a color's name, or null for the default. */
  onText: (color: string | null) => void;
  onBackground: (color: string | null) => void;
  /** Shown first, under "Last used", when given and not empty: the color picked last, with ⌘⇧H, which applies it (`defineLastColorKey`). */
  recent?: PickedColor[];
}

const DEFAULT = "default";

/**
 * Two sets of radio items, "Text color" and "Background color", each a color by name with a swatch,
 * checked where it is the current one; first, given `recent`, the color picked last under "Last
 * used". For a menu or a submenu of your own.
 */
export function ColorItems({ text, background, onText, onBackground, recent }: ColorItemsProps) {
  return (
    <>
      {!!recent?.length && (
        <>
          <EditorMenuGroup>
            <EditorMenuLabel>Last used</EditorMenuLabel>
            {recent.slice(0, 1).map((picked) => (
              <EditorMenuItem
                key={`${picked.kind}-${picked.color}`}
                closeOnClick
                shortcut="⌘⇧H"
                icon={picked.kind === "text" ? <ColorSwatch color={picked.color} /> : <ColorSwatch background={picked.color} />}
                onClick={() => (picked.kind === "text" ? onText : onBackground)(picked.color)}
              >
                {colorName(picked)}
              </EditorMenuItem>
            ))}
          </EditorMenuGroup>
          <EditorMenuSeparator />
        </>
      )}
      <EditorMenuGroup>
        <EditorMenuLabel>Text color</EditorMenuLabel>
        <EditorMenuRadioGroup value={text ?? DEFAULT} onValueChange={(value: string) => onText(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch />}>
            Default text
          </EditorMenuRadioItem>
          {COLORS.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch color={color} />}>
              {name(color)} text
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuSeparator />
      <EditorMenuGroup>
        <EditorMenuLabel>Background color</EditorMenuLabel>
        <EditorMenuRadioGroup value={background ?? DEFAULT} onValueChange={(value: string) => onBackground(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch />}>
            Default background
          </EditorMenuRadioItem>
          {COLORS.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch background={color} />}>
              {name(color)} background
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
    </>
  );
}

/** The selection's text color and highlight, and commands that set them; for `ColorItems`. */
export function useSelectionColors() {
  return useEditorState((state) => ({ text: textColorOf(state), background: highlightOf(state) }), shallowEqual);
}

export interface ColorMenuProps {
  /** Classes for the trigger: a toolbar's button. */
  className?: string;
  /** Spread on the popup when the menu opens from a bubble toolbar (`useBubbleMenu().partProps`). */
  partProps?: object;
}

/**
 * A toolbar button that opens text colors and highlights for the selection, by name. Picking one
 * colors the selection and gives the text its focus back; Escape gives it back to the button.
 * Needs `defineColor`.
 */
export function ColorMenu({ className, partProps }: ColorMenuProps) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.text_color);
  const { text, background } = useSelectionColors();
  const picked = useRef<EditorView | null>(null);
  if (!has) return null;
  const run = (command: Command) => {
    if (!view) return;
    picked.current = view;
    command(view.state, view.dispatch, view);
  };
  const current = [text && name(text), background && `${name(background)} background`].filter(Boolean).join(", ");
  return (
    <EditorMenu
      onOpenChange={(open: boolean) => {
        if (open) picked.current = null;
      }}
    >
      <EditorMenuTrigger aria-label={current ? `Color: ${current}` : "Color"} title="Color" className={className}>
        <ColorSwatch color={text} background={background} />
        <EditorIcons.chevronDown aria-hidden className="size-3 opacity-60" />
      </EditorMenuTrigger>
      <EditorMenuContent {...partProps} aria-label="Color" sideOffset={6} finalFocus={() => picked.current?.dom ?? true}>
        <ColorItems text={text} background={background} onText={(c) => run(setTextColor(c))} onBackground={(c) => run(setHighlight(c))} />
      </EditorMenuContent>
    </EditorMenu>
  );
}
