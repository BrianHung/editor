"use client";

import { Priority, withPriority } from "@editor-components/core";
import {
  backgroundOf,
  colorOf,
  type Palette,
  paletteLabel,
  resolveColor,
  setBackground,
  setColor,
  toggleBackground,
  toggleHighlight,
} from "@editor-components/extensions/color";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { useSyncExternalStore } from "react";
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
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { palette as defaultPalette } from "@/components/ui/color-palette";

/** A color's name in the palette, or the color itself when it isn't one. */
const labelOf = (palette: Palette, color: string) => (color in palette ? paletteLabel(palette, color) : color);

/**
 * A letter in a text color over a background: what a color looks like, beside its name. Each is a
 * palette's name or a CSS color. Its size and corners are --editor-color-swatch-size and -radius (in a
 * menu, --editor-menu-swatch-size and -radius first, which a menu can set for itself); its
 * 1px inner ring --editor-swatch-ring-<name>, by the background or else the text color, falling back
 * to --editor-menu-border. A background alone is a plain tile, as Notion draws one: `letter` shows the
 * A anyway.
 */
export function ColorSwatch({
  color,
  background,
  letter = color != null || background === undefined,
}: {
  color?: string | null | undefined;
  background?: string | null | undefined;
  letter?: boolean | undefined;
}) {
  const tint = background ?? color;
  return (
    <span
      aria-hidden
      className="flex size-[var(--editor-menu-swatch-size,var(--editor-color-swatch-size,20px))] items-center justify-center rounded-[var(--editor-menu-swatch-radius,var(--editor-color-swatch-radius,4px))] font-medium text-[length:var(--editor-menu-swatch-font-size,var(--editor-color-swatch-font-size,0.8rem))]"
      style={{
        color: color ? resolveColor(color, "color") : undefined,
        background: background ? resolveColor(background, "background") : undefined,
        boxShadow: `inset 0 0 0 1px ${tint ? `var(--editor-swatch-ring-${tint}, var(--editor-menu-border))` : "var(--editor-swatch-ring, var(--editor-menu-border))"}`,
      }}
    >
      {letter && "A"}
    </span>
  );
}

/** A color picked for text or for a background. */
export interface PickedColor {
  kind: "text" | "background";
  /** A palette's name or a CSS color, or null for the default. */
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

/** Color the selection with the color picked last (`rememberColor`); before any pick, toggle a yellow background. */
export const applyLastColor: Command = (state, dispatch) => {
  const last = recent[0];
  if (!last) return toggleBackground("yellow")(state, dispatch);
  return (last.kind === "text" ? setColor : setBackground)(last.color)(state, dispatch);
};

/** ⌘⇧H (`toggleHighlight`, wherever it is bound) applies the color picked last, ahead of `defineColor`'s background. */
export const defineLastColorKey = () => withPriority(toggleHighlight.handler(applyLastColor), Priority.high);

/** A picked color's name: "Red text", "Default background". */
export const colorName = ({ kind, color }: PickedColor, palette: Palette = defaultPalette) =>
  `${color ? labelOf(palette, color) : "Default"} ${kind === "text" ? "text" : "background"}`;

export interface ColorItemsProps {
  /** The colors to offer, in order. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** The current text color, or null for none (or a mix). */
  text: string | null;
  /** The current background, or null for none (or a mix). */
  background: string | null;
  /** Called with the text color picked: a palette's name, or null for the default. */
  onText: (color: string | null) => void;
  /** Called with the background picked: a palette's name, or null for the default. */
  onBackground: (color: string | null) => void;
  /** Shown first, under "Last used", when given and not empty: the color picked last, with ⌘⇧H, which applies it (`defineLastColorKey`). */
  recent?: PickedColor[] | undefined;
}

const DEFAULT = "default";

/**
 * Two sets of radio items, "Text color" and "Background color", each of the palette's colors with a
 * swatch, checked where it is the current one; first, given `recent`, the color picked last under
 * "Last used". For a menu or a submenu of your own.
 */
export function ColorItems({ palette = defaultPalette, text, background, onText, onBackground, recent }: ColorItemsProps) {
  const names = Object.keys(palette);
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
                command={toggleHighlight}
                icon={picked.kind === "text" ? <ColorSwatch color={picked.color} /> : <ColorSwatch background={picked.color} />}
                onClick={() => (picked.kind === "text" ? onText : onBackground)(picked.color)}
              >
                {colorName(picked, palette)}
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
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch color={color} />}>
              {paletteLabel(palette, color)} text
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuSeparator />
      <EditorMenuGroup>
        <EditorMenuLabel>Background color</EditorMenuLabel>
        <EditorMenuRadioGroup value={background ?? DEFAULT} onValueChange={(value: string) => onBackground(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch background={null} />}>
            Default background
          </EditorMenuRadioItem>
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch background={color} />}>
              {paletteLabel(palette, color)} background
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
    </>
  );
}

/** The selection's text color and background; for `ColorItems`. */
export function useSelectionColors() {
  return useEditorState((state) => ({ text: colorOf(state), background: backgroundOf(state) }), shallowEqual);
}

export interface ColorMenuProps {
  /** The colors to offer, in order. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Classes for the trigger: a toolbar's button. */
  className?: string | undefined;
  /** Spread on the popup when the menu opens from a bubble toolbar (`useBubbleMenu().partProps`). */
  partProps?: object | undefined;
}

/**
 * A toolbar button that opens the palette's text colors and backgrounds for the selection. Picking
 * one colors the selection and gives the text its focus back; Escape gives it back to the button
 * when the keys opened the menu (`useMenuFocus`).
 * Needs `defineColor`.
 */
export function ColorMenu({ palette = defaultPalette, className, partProps }: ColorMenuProps) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.color);
  const { text, background } = useSelectionColors();
  const focus = useMenuFocus();
  if (!has) return null;
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  const current = [text && labelOf(palette, text), background && `${labelOf(palette, background)} background`].filter(Boolean).join(", ");
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <EditorMenuTrigger aria-label={current ? `Color: ${current}` : "Color"} title="Color" className={className}>
        <ColorSwatch color={text} background={background} letter />
        <EditorIcons.chevronDown aria-hidden className="size-3 opacity-60" />
      </EditorMenuTrigger>
      <EditorMenuContent {...partProps} aria-label="Color" sideOffset={6} initialFocus={focus.initialFocus} finalFocus={focus.finalFocus}>
        <ColorItems palette={palette} text={text} background={background} onText={(c) => run(setColor(c))} onBackground={(c) => run(setBackground(c))} />
      </EditorMenuContent>
    </EditorMenu>
  );
}
