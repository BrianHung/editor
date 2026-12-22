"use client";

import { clearFormatting, type Command, isActive } from "@editor-components/core";
import { toggleBlockquote } from "@editor-components/extensions/blockquote";
import { toggleBulletList, toggleOrderedList } from "@editor-components/extensions/list";
import { toggleBold } from "@editor-components/extensions/bold";
import { toggleCode } from "@editor-components/extensions/code";
import { toggleItalic } from "@editor-components/extensions/italic";
import { toggleStrike } from "@editor-components/extensions/strike";
import { toggleUnderline } from "@editor-components/extensions/underline";
import { setCodeBlock } from "@editor-components/code-block";
import { editLink } from "@editor-components/link-popover";
import { toggleHighlight } from "@editor-components/extensions/color";
import { insertMathInline } from "@editor-components/math";
import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { commandOf, currentChoice, listTypes, useBlockChoices } from "@/components/ui/block-types";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** A mark the toolbar offers: its name in the schema, its label, icon, and the command whose keys its tooltip names. */
export interface MarkType {
  mark: string;
  label: string;
  icon: EditorIcon;
  command: Command.Named;
}

const MARKS: MarkType[] = [
  { mark: "strong", label: "Bold", icon: EditorIcons.bold, command: toggleBold },
  { mark: "em", label: "Italic", icon: EditorIcons.italic, command: toggleItalic },
  { mark: "underline", label: "Underline", icon: EditorIcons.underline, command: toggleUnderline },
  { mark: "strike", label: "Strikethrough", icon: EditorIcons.strikethrough, command: toggleStrike },
  { mark: "code", label: "Code", icon: EditorIcons.code, command: toggleCode },
];

/**
 * A toolbar button's look over your shadcn `Button variant="ghost"`: sized, rounded and colored by the
 * --editor-toolbar-* tokens, its text as the toolbar's. Give it as `className` with `render={<Button variant="ghost" />}`.
 */
export const toolbarButton =
  "h-(--editor-toolbar-button-size) min-w-(--editor-toolbar-button-size) gap-0.5 rounded-(--editor-toolbar-button-radius) border-0 px-1 font-(--editor-toolbar-font-weight) text-[length:inherit] text-editor-toolbar-foreground transition-[color,background-color,box-shadow] duration-(--editor-toolbar-button-duration) motion-reduce:transition-none hover:bg-editor-toolbar-hover hover:text-[color:var(--editor-toolbar-hover-foreground,var(--editor-toolbar-foreground))] dark:hover:bg-editor-toolbar-hover aria-expanded:bg-editor-toolbar-hover aria-expanded:text-editor-toolbar-foreground aria-disabled:opacity-40 data-active:bg-(--editor-toolbar-active-background) data-active:text-editor-toolbar-active data-active:hover:bg-[var(--editor-toolbar-active-hover,var(--editor-toolbar-hover,var(--editor-hover)))] data-popup-open:bg-editor-toolbar-hover";

/** A toolbar button's icon, sized by --editor-toolbar-icon-size. */
export const toolbarIcon = "size-[var(--editor-toolbar-icon-size,var(--editor-icon-size))]";

/** A menu a toolbar button opens, as wide as --editor-toolbar-menu-width and at least --editor-toolbar-menu-min-width. */
export const toolbarMenu = "w-[var(--editor-toolbar-menu-width,auto)] min-w-[var(--editor-toolbar-menu-min-width,11rem)]";

/** A line between groups of buttons: `Toolbar.Separator` drawn as your shadcn `Separator`, in the toolbar's border color. */
export function ToolbarSeparator({ className, ...props }: ComponentProps<typeof Toolbar.Separator>) {
  return (
    <Toolbar.Separator
      data-slot="toolbar-buttons-separator"
      render={<Separator orientation="vertical" />}
      className={cn("mx-0.5 my-1 bg-editor-toolbar-border", className)}
      {...props}
    />
  );
}

/** The marks the toolbar knows, of those asked for, in that order. Give them a style's words with `restyle`. */
export const markTypes = (names: readonly string[]): MarkType[] => names.flatMap((name) => MARKS.filter((m) => m.mark === name));

/** The marks the editor's schema has, of those asked for. */
export const useMarks = (names: string[]) => {
  const schema = useEditorState((state) => state.schema);
  return markTypes(names).filter((m) => schema.marks[m.mark]);
};

/**
 * Buttons for the marks the editor has, in a group that lays them out as the toolbar's own
 * (`display: contents`). Pass `marks` to choose and order them.
 */
export function MarkButtons({
  marks = MARKS.map((m) => m.mark),
  className,
  ...props
}: ComponentProps<typeof Toolbar.Group> & {
  /** The marks shown, by name, in this order; every one the schema has by default. */
  marks?: string[] | undefined;
}) {
  const say = usePhrase();
  return (
    <Toolbar.Group data-slot="toolbar-buttons-marks" className={cn("contents", className)} {...props}>
      {useMarks(marks).map((m) => (
        <EditorTooltip key={m.mark} label={say(m.label)} command={m.command}>
          <Toolbar.Mark mark={m.mark} aria-label={say(m.label)} render={<Button variant="ghost" />} className={toolbarButton}>
            <m.icon className={toolbarIcon} />
          </Toolbar.Mark>
        </EditorTooltip>
      ))}
    </Toolbar.Group>
  );
}

const TEXT = ["text"];

export interface BlockTypeButtonProps extends Omit<ComponentProps<typeof Toolbar.Button>, "id" | "command" | "active"> {
  /** The block type's id: `"bulleted-list"`, `"heading-2"`. */
  id: string;
  /** Its tooltip. Default the type's label. */
  label?: string | undefined;
}

/** The named commands that make block types, by id, whose keys a block type's button names. */
const BLOCK_COMMANDS: Readonly<Record<string, Command.Named>> = {
  "bulleted-list": toggleBulletList,
  "numbered-list": toggleOrderedList,
  quote: toggleBlockquote,
  code: setCodeBlock,
};

/**
 * A button for one block type, by its id (`"bulleted-list"`, `"heading-2"`, `"divider"`; Block
 * Types lists them): on while the selection is in one, and pressed again, back to text; one that
 * only goes in (a divider) is inserted. Shown when the editor has the type.
 */
export function BlockTypeButton({ id, label, className, ...props }: BlockTypeButtonProps) {
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const [text] = useBlockChoices({ ids: TEXT });
  const on = useEditorState((state) => (choice ? currentChoice(state, [choice]) === choice : false));
  const command = on ? text?.type.turnInto : commandOf(choice);
  if (!choice || !commandOf(choice)) return null;
  const Icon = choice.icon;
  return (
    <EditorTooltip label={label ?? choice.label} command={BLOCK_COMMANDS[id]}>
      <Toolbar.Button
        data-slot="toolbar-buttons-block-type"
        aria-label={choice.label}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        active={on}
        command={command ?? (() => false)}
        {...props}
      >
        {Icon ? <Icon className={toolbarIcon} /> : choice.label}
      </Toolbar.Button>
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

/** The link button: opens `onLink` for the selection; its tooltip names `editLink`'s keys. Shown when the schema has links. */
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
    <EditorTooltip label={say("Link")} command={editLink}>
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

/** Quote, on and off (`toggleBlockquote`). Shown when the schema has quotes. */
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
    <EditorTooltip label={name} command={toggleBlockquote}>
      <Toolbar.Button
        data-slot="toolbar-buttons-quote"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        active={quoted}
        command={toggleBlockquote}
        {...props}
      >
        <EditorIcons.quote className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Code block, on and off; its tooltip names `setCodeBlock`'s keys. Shown when the schema has code blocks. */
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
    <EditorTooltip label={name} command={setCodeBlock}>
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

/** Highlight, on and off (`toggleHighlight`: the color picked last, or yellow). Shown when the schema has colors. */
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
    <EditorTooltip label={name} command={toggleHighlight}>
      <Toolbar.Button
        data-slot="toolbar-buttons-highlight"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        command={toggleHighlight}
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
    <EditorTooltip label={name} command={insertMathInline}>
      <Toolbar.Button
        data-slot="toolbar-buttons-equation"
        aria-label={name}
        render={<Button variant="ghost" />}
        className={cn(toolbarButton, className)}
        command={insertMathInline}
        {...props}
      >
        <EditorIcons.mathInline className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}
