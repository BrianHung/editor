// slack's copy of registry/toolbar-buttons.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
"use client";

import { clearFormatting, type Command, isActive, type MenuItem } from "@editor-components/core";
import { blockItemsOf } from "@editor-components/extensions/block-types";
import { blockquote } from "@editor-components/extensions/blockquote";
import { list } from "@editor-components/extensions/list";
import { bold } from "@editor-components/extensions/bold";
import { code } from "@editor-components/extensions/code";
import { italic } from "@editor-components/extensions/italic";
import { strike } from "@editor-components/extensions/strike";
import { underline } from "@editor-components/extensions/underline";
import { codeBlock } from "@editor-components/code-block";
import { linkPopover } from "@editor-components/link-popover";
import { color } from "@editor-components/extensions/color";
import { math } from "@editor-components/math";
import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { listTypes } from "@/components/ui/block-types";
import { EditorTooltip } from "@/registry/styles/slack/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** The marks the toolbar knows, each the mark's own item, by the mark's name in the schema. */
const MARKS: Readonly<Record<string, MenuItem>> = {
  strong: bold.item,
  em: italic.item,
  underline: underline.item,
  strike: strike.item,
  code: code.item,
};

/** The named command whose keys an item's tooltip shows, when its keys are one's. */
export const commandOfItem = ({ keys }: MenuItem): Command.Named | undefined => (keys && "keyBinding" in keys ? keys : undefined);

const ICONS: Readonly<Record<string, EditorIcon>> = EditorIcons;

/** An item's icon from the editor's set, by `item.icon`. */
export const iconOf = (item: MenuItem): EditorIcon | undefined => (item.icon ? ICONS[item.icon] : undefined);

/**
 * A toolbar button's look over your shadcn `Button variant="ghost"`: 28px square,
 * its text as the toolbar's. Give it as `className` with `render={<Button variant="ghost" />}`.
 */
export const toolbarButton =
  "h-7 min-w-7 gap-0.5 border-0 px-1 text-[length:inherit] transition-[color,background-color,box-shadow] motion-reduce:transition-none aria-disabled:opacity-40 rounded-[4px] text-foreground/83.5 duration-80 hover:bg-transparent hover:text-foreground/83.5 dark:hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-foreground/83.5 data-active:bg-transparent data-active:text-foreground dark:data-active:text-white/97 data-popup-open:bg-transparent data-active:hover:bg-foreground/20 in-data-[slot=bubble-menu]:text-white/85 in-data-[slot=bubble-menu]:hover:bg-white/10 in-data-[slot=bubble-menu]:hover:text-white in-data-[slot=bubble-menu]:aria-expanded:text-white in-data-[slot=bubble-menu]:data-active:text-white in-data-[slot=bubble-menu]:data-active:bg-white/15 dark:in-data-[slot=bubble-menu]:text-foreground dark:in-data-[slot=bubble-menu]:data-active:text-white/97 cn-toolbar-buttons";

/** A toolbar button's icon, 16px square. */
export const toolbarIcon = "size-4 w-4.5 h-4.5 cn-toolbar-buttons-icon";

/** A menu a toolbar button opens, at least 11rem wide. */
export const toolbarMenu = "cn-toolbar-buttons-menu w-auto min-w-44";

/** A line between groups of buttons: `Toolbar.Separator` drawn as your shadcn `Separator`, in the toolbar's border color. */
export function ToolbarSeparator({ className, ...props }: ComponentProps<typeof Toolbar.Separator>) {
  return (
    <Toolbar.Separator
      data-slot="toolbar-buttons-separator"
      render={<Separator orientation="vertical" />}
      // Its own width and height: your Separator's `data-vertical:` classes don't match Base UI's `data-orientation`.
      className={cn("mx-0.5 my-1 w-px self-stretch bg-foreground/12 in-data-[slot=bubble-menu]:mx-0.5 in-data-[slot=bubble-menu]:h-5 in-data-[slot=bubble-menu]:w-px in-data-[slot=bubble-menu]:self-center in-data-[slot=bubble-menu]:bg-white/20", className)}
      {...props}
    />
  );
}

/** The items of the marks asked for, by name in the schema, in that order. */
export const markItems = (names: readonly string[]): MenuItem[] => names.flatMap((name) => (MARKS[name] ? [MARKS[name]] : []));

/** The items of the marks the editor's schema has, of those asked for. */
export const useMarks = (names: readonly string[]) => {
  const schema = useEditorState((state) => state.schema);
  return markItems(names).filter((item) => schema.marks[MARK_OF[item.name] ?? item.name]);
};

const MARK_OF: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(MARKS).map(([mark, item]) => [item.name, mark]));

/**
 * Buttons for the marks the editor has, in a group that lays them out as the toolbar's own
 * (`display: contents`). Pass `marks` to choose and order them.
 */
export function MarkButtons({
  marks = Object.keys(MARKS),
  className,
  ...props
}: ComponentProps<typeof Toolbar.Group> & {
  /** The marks shown, by name, in this order; every one the schema has by default. */
  marks?: string[] | undefined;
}) {
  const say = usePhrase();
  return (
    <Toolbar.Group data-slot="toolbar-buttons-marks" className={cn("contents", className)} {...props}>
      {useMarks(marks).map((item) => {
        const Icon = iconOf(item);
        return (
          <EditorTooltip key={item.name} label={say(item.label)} command={commandOfItem(item)}>
            <Toolbar.Item item={item} aria-label={say(item.label)} render={<Button variant="ghost" />} className={toolbarButton}>
              {Icon ? <Icon className={toolbarIcon} /> : say(item.label)}
            </Toolbar.Item>
          </EditorTooltip>
        );
      })}
    </Toolbar.Group>
  );
}

export interface BlockTypeButtonProps extends Omit<ComponentProps<typeof Toolbar.Item>, "id" | "item"> {
  /** The block type's id: `"bulleted-list"`, `"heading-2"`. */
  id: string;
  /** Its tooltip. Default the type's label. */
  label?: string | undefined;
}

/** The named commands that make block types, by id, whose keys a block type's button names. */
const BLOCK_COMMANDS: Readonly<Record<string, Command.Named>> = {
  "bulleted-list": list.toggleBullet,
  "numbered-list": list.toggleOrdered,
  quote: blockquote.toggle,
  code: codeBlock.set,
};

/**
 * A button for one block type, by its id (`"bulleted-list"`, `"heading-2"`, `"divider"`; Block
 * Types lists them): on while the selection is in one, and pressed again, back to text; one that
 * only goes in (a divider) is inserted. Shown when the editor has the type.
 */
export function BlockTypeButton({ id, label, className, ...props }: BlockTypeButtonProps) {
  const items = useEditorState(blockItemsOf);
  const type = items.find((item) => item.name === id);
  const text = items.find((item) => item.name === "text");
  // Pressed while on, it goes back to text.
  const item = useMemo(() => {
    if (!type || !text || !type.active) return type;
    const back: Command = (state, dispatch, view) => (type.active?.(state) ? text.run(state, dispatch, view) : type.run(state, dispatch, view));
    return { ...type, run: back };
  }, [type, text]);
  const Icon = item && iconOf(item);
  if (!item) return null;
  return (
    <EditorTooltip label={label ?? item.label} command={BLOCK_COMMANDS[id] ?? commandOfItem(item)}>
      <Toolbar.Item
        data-slot="toolbar-buttons-block-type"
        aria-label={item.label}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        item={item}
        {...props}
      >
        {Icon ? <Icon className={toolbarIcon} /> : item.label}
      </Toolbar.Item>
    </EditorTooltip>
  );
}

/** A button for each list the editor has: bulleted, numbered, to-do, in a group laid out as the toolbar's own (`display: contents`). */
export function ListButtons({ className, ...props }: ComponentProps<typeof Toolbar.Group>) {
  return (
    <Toolbar.Group data-slot="toolbar-buttons-lists" className={cn("contents", className)} {...props}>
      {listTypes.map((id) => (
        <BlockTypeButton key={id} id={id} />
      ))}
    </Toolbar.Group>
  );
}

/** The link button: opens `onLink` for the selection; its tooltip names `linkPopover.edit`'s keys. Shown when the schema has links. */
export function LinkButton({
  onLink,
  className,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** Called with the view when pressed: open your link editor for the selection. */
  onLink: (view: EditorView) => void;
}) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.link);
  const linked = useEditorState((state) => isActive(state, "link"));
  const say = usePhrase();
  if (!has) return null;
  return (
    <EditorTooltip label={say("Link")} command={linkPopover.edit}>
      <Toolbar.Button
        data-slot="toolbar-buttons-link"
        aria-label={say("Link")}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        active={linked}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          onClick?.(e);
          // The popover takes focus, so the text doesn't get it back.
          e.preventDefault();
          if (view) onLink(view);
        }}
        {...props}
      >
        <EditorIcons.link className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Quote, on and off (`blockquote.toggle`). Shown when the schema has quotes. */
export function QuoteButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** The button's accessible name and tooltip; its name in the editor's words by default. */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("Quote");
  const has = useEditorState((state) => !!state.schema.nodes.blockquote);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  if (!has) return null;
  return (
    <EditorTooltip label={name} command={blockquote.toggle}>
      <Toolbar.Button
        data-slot="toolbar-buttons-quote"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        active={quoted}
        command={blockquote.toggle}
        {...props}
      >
        <EditorIcons.quote className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Code block, on and off; its tooltip names `codeBlock.set`'s keys. Shown when the schema has code blocks. */
export function CodeBlockButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Block>, "node"> & {
  /** The button's accessible name and tooltip; its name in the editor's words by default. */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("Code block");
  const has = useEditorState((state) => !!state.schema.nodes.code_block);
  if (!has) return null;
  return (
    <EditorTooltip label={name} command={codeBlock.set}>
      <Toolbar.Block
        data-slot="toolbar-buttons-code-block"
        node="code_block"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        {...props}
      >
        <EditorIcons.codeBlock className={toolbarIcon} />
      </Toolbar.Block>
    </EditorTooltip>
  );
}

/** Highlight, on and off (`color.toggleHighlight`: the color picked last, or yellow). Shown when the schema has colors. */
export function HighlightButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** The button's accessible name and tooltip; its name in the editor's words by default. */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("Highlight");
  const has = useEditorState((state) => !!state.schema.marks.color);
  if (!has) return null;
  return (
    <EditorTooltip label={name} command={color.toggleHighlight}>
      <Toolbar.Button
        data-slot="toolbar-buttons-highlight"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        command={color.toggleHighlight}
        {...props}
      >
        <EditorIcons.highlight className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Clear formatting: the styles off the selection, its links kept (`clearFormatting`). */
export function ClearFormattingButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** The button's accessible name and tooltip; its name in the editor's words by default. */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("Clear formatting");
  return (
    <EditorTooltip label={name}>
      <Toolbar.Button
        data-slot="toolbar-buttons-clear-formatting"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        command={clearFormatting}
        {...props}
      >
        <EditorIcons.clearFormatting className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** The selection as an inline equation, its text the TeX. Shown when the schema has equations. */
export function EquationButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** The button's accessible name and tooltip; its name in the editor's words by default. */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("Equation");
  const has = useEditorState((state) => !!state.schema.nodes.math_inline);
  if (!has) return null;
  return (
    <EditorTooltip label={name} command={math.insertInline}>
      <Toolbar.Button
        data-slot="toolbar-buttons-equation"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        command={math.insertInline}
        {...props}
      >
        <EditorIcons.mathInline className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}
