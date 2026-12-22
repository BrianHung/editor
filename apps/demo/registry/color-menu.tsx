"use client";

import { type Command, Prec } from "@editor-components/core";
import {
  applyLastColor,
  backgroundOf,
  colorOf,
  type Palette,
  type PickedColor,
  setBackground,
  setColor,
  toggleHighlight,
  resolveColor,
  paletteLabel,
} from "@editor-components/extensions/color";
import { type Say, shallowEqual, useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { ComponentProps } from "react";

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
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { cn } from "@/lib/utils";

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
  className,
  style,
  ...props
}: Omit<ComponentProps<"span">, "color" | "children"> & {
  /** The letter's text color: a palette's name or a CSS color. */
  color?: string | null | undefined;
  /** The tile's background: a palette's name or a CSS color. */
  background?: string | null | undefined;
  /** Whether it shows the A; on unless it is a background alone. */
  letter?: boolean | undefined;
}) {
  const tint = background ?? color;
  return (
    <span
      aria-hidden
      data-slot="color-menu-swatch"
      className={cn(
        "flex size-[var(--editor-menu-swatch-size,var(--editor-color-swatch-size,20px))] items-center justify-center rounded-[var(--editor-menu-swatch-radius,var(--editor-color-swatch-radius,4px))] font-medium text-[length:var(--editor-menu-swatch-font-size,var(--editor-color-swatch-font-size,0.8rem))]",
        className,
      )}
      style={{
        color: color ? resolveColor(color, "color") : undefined,
        background: background ? resolveColor(background, "background") : undefined,
        boxShadow: `inset 0 0 0 1px ${tint ? `var(--editor-swatch-ring-${tint}, var(--editor-menu-border))` : "var(--editor-swatch-ring, var(--editor-menu-border))"}`,
        ...style,
      }}
      {...props}
    >
      {letter && "A"}
    </span>
  );
}

/** ⌘⇧H (`toggleHighlight`, wherever it is bound) applies the color picked last; before any, `color`'s background. */
export const lastColorKey = () => Prec.high(toggleHighlight.handler(applyLastColor));

/** English, with `$1` in it filled in: what `say` is outside an editor's words. */
const english: Say = (text, ...insert) => text.replace("$1", String(insert[0] ?? ""));

/** A picked color's name, in `say`'s words (`usePhrase()`, or `phrase` bound to a state): "Red text", "Default background". */
export const colorName = ({ kind, color }: PickedColor, palette: Palette = defaultPalette, say: Say = english) =>
  color ? say(kind === "color" ? "$1 text" : "$1 background", say(labelOf(palette, color))) : say(kind === "color" ? "Default text" : "Default background");

export interface ColorItemsProps extends Omit<ComponentProps<typeof EditorMenuGroup>, "children"> {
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
  /** Shown first, under "Last used", when given and not empty: the color picked last, with ⌘⇧H, which applies it (`lastColorKey`). */
  recent?: readonly PickedColor[] | undefined;
}

const DEFAULT = "default";

/**
 * Two sets of radio items, "Text color" and "Background color", each of the palette's colors with a
 * swatch, checked where it is the current one; first, given `recent`, the color picked last under
 * "Last used", in a group laid out as the menu's own rows (`display: contents`). For a menu or a submenu of your own.
 */
export function ColorItems({ palette = defaultPalette, text, background, onText, onBackground, recent, className, ...props }: ColorItemsProps) {
  const names = Object.keys(palette);
  const say = usePhrase();
  return (
    <EditorMenuGroup data-slot="color-menu-items" className={cn("contents", className)} {...props}>
      {!!recent?.length && (
        <>
          <EditorMenuGroup>
            <EditorMenuLabel>{say("Last used")}</EditorMenuLabel>
            {recent.slice(0, 1).map((picked) => (
              <EditorMenuItem
                key={`${picked.kind}-${picked.color}`}
                closeOnClick
                command={toggleHighlight}
                icon={picked.kind === "color" ? <ColorSwatch color={picked.color} /> : <ColorSwatch background={picked.color} />}
                onClick={() => (picked.kind === "color" ? onText : onBackground)(picked.color)}
              >
                {colorName(picked, palette, say)}
              </EditorMenuItem>
            ))}
          </EditorMenuGroup>
          <EditorMenuSeparator />
        </>
      )}
      <EditorMenuGroup>
        <EditorMenuLabel>{say("Text color")}</EditorMenuLabel>
        <EditorMenuRadioGroup value={text ?? DEFAULT} onValueChange={(value: string) => onText(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch />}>
            {colorName({ kind: "color", color: null }, palette, say)}
          </EditorMenuRadioItem>
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch color={color} />}>
              {colorName({ kind: "color", color }, palette, say)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuSeparator />
      <EditorMenuGroup>
        <EditorMenuLabel>{say("Background color")}</EditorMenuLabel>
        <EditorMenuRadioGroup value={background ?? DEFAULT} onValueChange={(value: string) => onBackground(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch background={null} />}>
            {colorName({ kind: "background", color: null }, palette, say)}
          </EditorMenuRadioItem>
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch background={color} />}>
              {colorName({ kind: "background", color }, palette, say)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
    </EditorMenuGroup>
  );
}

/** The selection's text color and background; for `ColorItems`. */
export function useSelectionColors() {
  return useEditorState((state) => ({ text: colorOf(state), background: backgroundOf(state) }), shallowEqual);
}

export interface ColorMenuProps extends Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> {
  /** The colors to offer, in order. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Spread on the popup when the menu opens from a bubble toolbar (`useBubbleMenu().partProps`). */
  partProps?: object | undefined;
}

/**
 * A toolbar button that opens the palette's text colors and backgrounds for the selection. Picking
 * one colors the selection and gives the text its focus back; Escape gives it back to the button
 * when the keys opened the menu (`useMenuFocus`).
 * Needs `color`.
 */
export function ColorMenu({ palette = defaultPalette, className, partProps, ...props }: ColorMenuProps) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.color);
  const { text, background } = useSelectionColors();
  const focus = useMenuFocus();
  const say = usePhrase();
  if (!has) return null;
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  const current = [text && say(labelOf(palette, text)), background && colorName({ kind: "background", color: background }, palette, say)]
    .filter(Boolean)
    .join(", ");
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <Toolbar.Button
        render={<EditorMenuTrigger render={<Button variant="ghost" />} />}
        aria-label={current ? say("Color: $1", current) : say("Color")}
        title={say("Color")}
        data-slot="color-menu"
        className={cn(className)}
        {...props}
      >
        {/* A plain A underlined in its color, as Notion's, unless a background makes it a tile. */}
        <ColorSwatch
          color={text}
          background={background}
          letter
          className={background ? undefined : "underline decoration-2 underline-offset-2"}
          style={background ? undefined : { boxShadow: "none" }}
        />
        <EditorIcons.chevronDown aria-hidden className="size-(--editor-icon-size-sm) opacity-60" />
      </Toolbar.Button>
      <EditorMenuContent {...partProps} aria-label={say("Color")} sideOffset={6} initialFocus={focus.initialFocus} finalFocus={focus.finalFocus}>
        <ColorItems palette={palette} text={text} background={background} onText={(c) => run(setColor(c))} onBackground={(c) => run(setBackground(c))} />
      </EditorMenuContent>
    </EditorMenu>
  );
}
