// notion's copy of registry/color-menu.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { type Command, Prec } from "@editor-components/core";
import { type Palette, type PickedColor, color, resolveColor } from "@editor-components/extensions/color";
import { type Phrase, useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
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
} from "@/registry/styles/notion/editor-menu";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { cn } from "@/lib/utils";

/** A color's name in the palette, or the color itself when it isn't one. */
const labelOf = (palette: Palette, value: string) => (value in palette ? color.paletteLabel(palette, value) : value);

/**
 * A letter in a text color over a background: what a color looks like, beside its name. Each is a
 * palette's name or a CSS color. It has a 1px inner ring in --border; `data-tint` names the
 * background's color (or else the text's), for a style that tints the ring by it. A background alone
 * is a plain tile: `letter` shows the A anyway.
 */
export function ColorSwatch({
  color: text,
  background,
  letter = text != null || background === undefined,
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
  const tint = background ?? text;
  return (
    <span
      aria-hidden
      data-slot="color-menu-swatch"
      data-tint={tint ?? undefined}
      className={cn("flex size-5 items-center justify-center rounded-sm font-medium text-[length:0.8rem] shadow-[inset_0_0_0_1px_var(--border)] [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:w-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:h-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:text-[length:16px]", className)}
      style={{
        color: text ? resolveColor(text, "color") : undefined,
        background: background ? resolveColor(background, "background") : undefined,
        ...style,
      }}
      {...props}
    >
      {letter && "A"}
    </span>
  );
}

/** ⌘⇧H (`color.toggleHighlight`, wherever it is bound) applies the color picked last; before any, `color`'s background. */
export const lastColorKey = () => Prec.high(color.toggleHighlight.handler.of(color.applyLast));

/** English, with `$1` in it filled in: what `say` is outside an editor's words. */
const english: Phrase = (text, ...insert) => text.replace("$1", String(insert[0] ?? ""));

/** A picked color's name, in `say`'s words (`usePhrase()`, or `phrase` bound to a state): "Red text", "Default background". */
export const colorName = ({ kind, color }: PickedColor, palette: Palette = defaultPalette, say: Phrase = english) =>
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
                command={color.toggleHighlight}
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
          <EditorMenuRadioItem value={DEFAULT} icon={<ColorSwatch />}>
            {colorName({ kind: "color", color: null }, palette, say)}
          </EditorMenuRadioItem>
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} icon={<ColorSwatch color={color} />}>
              {colorName({ kind: "color", color }, palette, say)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuSeparator />
      <EditorMenuGroup>
        <EditorMenuLabel>{say("Background color")}</EditorMenuLabel>
        <EditorMenuRadioGroup value={background ?? DEFAULT} onValueChange={(value: string) => onBackground(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} icon={<ColorSwatch background={null} />}>
            {colorName({ kind: "background", color: null }, palette, say)}
          </EditorMenuRadioItem>
          {names.map((color) => (
            <EditorMenuRadioItem key={color} value={color} icon={<ColorSwatch background={color} />}>
              {colorName({ kind: "background", color }, palette, say)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
    </EditorMenuGroup>
  );
}

/** A cell of `ColorGrid`: the swatch alone, its name for the ear and the pointer. */
const cell =
  "cn-color-grid-cell flex size-8 cursor-default items-center justify-center rounded-md outline-none data-highlighted:bg-accent [&>[data-slot=color-menu-swatch]]:size-6 [&>[data-slot=color-menu-swatch]]:rounded-md data-checked:[&>[data-slot=color-menu-swatch]]:shadow-[inset_0_0_0_1.5px_var(--foreground)]";

/** Rows of five swatches under a label. */
function ColorGridGroup({ label, children }: { label: string; children: ComponentProps<"div">["children"] }) {
  return (
    <EditorMenuGroup className="cn-color-grid-group">
      <EditorMenuLabel>{label}</EditorMenuLabel>
      <div className="cn-color-grid grid grid-cols-5 gap-0.5 px-1 pb-1">{children}</div>
    </EditorMenuGroup>
  );
}

/**
 * The palette as swatches, five to a row: "Recently used", given `recent`, then "Text color" and
 * "Background color", each checked where it is the current one. Each swatch is named by its title and
 * label, as the list (`ColorItems`) names it. For a toolbar, where the colors are picked by sight.
 */
export function ColorGrid({ palette = defaultPalette, text, background, onText, onBackground, recent, className, ...props }: ColorItemsProps) {
  const names = Object.keys(palette);
  const say = usePhrase();
  const radio = (kind: PickedColor["kind"], value: string | null) => {
    const label = colorName({ kind, color: value }, palette, say);
    return (
      <MenuPrimitive.RadioItem key={value ?? DEFAULT} value={value ?? DEFAULT} closeOnClick aria-label={label} title={label} className={cell}>
        {kind === "color" ? <ColorSwatch color={value} /> : <ColorSwatch background={value} />}
      </MenuPrimitive.RadioItem>
    );
  };
  return (
    <EditorMenuGroup data-slot="color-menu-grid" className={cn("contents", className)} {...props}>
      {!!recent?.length && (
        <ColorGridGroup label={say("Recently used")}>
          {recent.map((picked) => {
            const label = colorName(picked, palette, say);
            return (
              <MenuPrimitive.Item
                key={`${picked.kind}-${picked.color}`}
                closeOnClick
                aria-label={label}
                title={label}
                className={cell}
                onClick={() => (picked.kind === "color" ? onText : onBackground)(picked.color)}
              >
                {picked.kind === "color" ? <ColorSwatch color={picked.color} /> : <ColorSwatch background={picked.color} />}
              </MenuPrimitive.Item>
            );
          })}
        </ColorGridGroup>
      )}
      <EditorMenuRadioGroup value={text ?? DEFAULT} onValueChange={(value: string) => onText(value === DEFAULT ? null : value)}>
        <ColorGridGroup label={say("Text color")}>{[null, ...names].map((value) => radio("color", value))}</ColorGridGroup>
      </EditorMenuRadioGroup>
      <EditorMenuRadioGroup value={background ?? DEFAULT} onValueChange={(value: string) => onBackground(value === DEFAULT ? null : value)}>
        <ColorGridGroup label={say("Background color")}>{[null, ...names].map((value) => radio("background", value))}</ColorGridGroup>
      </EditorMenuRadioGroup>
    </EditorMenuGroup>
  );
}

/** The selection's text color and background; for `ColorItems`. */
export function useSelectionColors() {
  return useEditorState((state) => ({ text: color.textColorOf(state), background: color.backgroundOf(state) }), shallowEqual);
}

export interface ColorMenuProps extends Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> {
  /** The colors to offer, in order. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Spread on the popup when the menu opens from a bubble toolbar (`useBubbleMenu().partProps`). */
  partProps?: object | undefined;
}

/**
 * A toolbar button that opens the palette's text colors and backgrounds for the selection as a grid
 * of swatches (`ColorGrid`), the colors picked last first. Picking one colors the selection, is
 * remembered (`color.remember`) and gives the text its focus back; Escape gives it back to the button
 * when the keys opened the menu (`EditorMenu`'s).
 * Needs `color`.
 */
export function ColorMenu({ palette = defaultPalette, className, partProps, ...props }: ColorMenuProps) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.color);
  const { text, background } = useSelectionColors();
  const recent = useEditorState(color.recentOf);
  const say = usePhrase();
  if (!has) return null;
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  const current = [text && say(labelOf(palette, text)), background && colorName({ kind: "background", color: background }, palette, say)]
    .filter(Boolean)
    .join(", ");
  return (
    <EditorMenu>
      <Toolbar.Button
        render={<EditorMenuTrigger render={<Button variant="ghost" />} />}
        aria-label={current ? say("Color: $1", current) : say("Color")}
        title={say("Color")}
        data-slot="color-menu"
        className={cn(className)}
        {...props}
      >
        {/* A plain A underlined in its color, unless a background makes it a tile. */}
        <ColorSwatch
          color={text}
          background={background}
          letter
          className={background ? undefined : "underline decoration-2 underline-offset-2"}
          style={background ? undefined : { boxShadow: "none" }}
        />
        <EditorIcons.dropdown aria-hidden />
      </Toolbar.Button>
      <EditorMenuContent {...partProps} aria-label={say("Color")} sideOffset={6}>
        <ColorGrid
          palette={palette}
          text={text}
          background={background}
          recent={recent}
          onText={(c) => {
            run(color.remember({ kind: "color", color: c }));
            run(color.set(c));
          }}
          onBackground={(c) => {
            run(color.remember({ kind: "background", color: c }));
            run(color.setBackground(c));
          }}
        />
      </EditorMenuContent>
    </EditorMenu>
  );
}
