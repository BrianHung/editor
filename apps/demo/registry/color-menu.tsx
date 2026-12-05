"use client";

import { COLORS, highlightOf, setHighlight, setTextColor, textColorOf } from "@editor-components/extensions/color";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useRef } from "react";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";

const name = (color: string) => color[0]!.toUpperCase() + color.slice(1);

/** A letter in a text color over a highlight: what a color looks like, beside its name. */
export function ColorSwatch({ color, background }: { color?: string | null; background?: string | null }) {
  return (
    <span
      aria-hidden
      className="flex size-5 items-center justify-center rounded-[4px] border border-editor-menu-border font-medium text-[0.8rem]"
      style={{
        color: color ? `var(--editor-color-${color})` : undefined,
        background: background ? `var(--editor-highlight-${background})` : undefined,
      }}
    >
      A
    </span>
  );
}

export interface ColorItemsProps {
  /** The current text color and highlight, or null for none (or a mix). */
  text: string | null;
  background: string | null;
  /** Called with a color's name, or null for the default. */
  onText: (color: string | null) => void;
  onBackground: (color: string | null) => void;
}

const DEFAULT = "default";

/**
 * Two sets of radio items, "Text color" and "Background", each a color by name with a swatch,
 * checked where it is the current one. For a menu or a submenu of your own.
 */
export function ColorItems({ text, background, onText, onBackground }: ColorItemsProps) {
  return (
    <>
      <EditorMenuGroup>
        <EditorMenuLabel>Text color</EditorMenuLabel>
        <EditorMenuRadioGroup value={text ?? DEFAULT} onValueChange={(value: string) => onText(value === DEFAULT ? null : value)}>
          <EditorMenuRadioItem value={DEFAULT} closeOnClick icon={<ColorSwatch />}>
            Default
          </EditorMenuRadioItem>
          {COLORS.map((color) => (
            <EditorMenuRadioItem key={color} value={color} closeOnClick icon={<ColorSwatch color={color} />}>
              {name(color)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuSeparator />
      <EditorMenuGroup>
        <EditorMenuLabel>Background</EditorMenuLabel>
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
