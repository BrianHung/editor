"use client";

import { clearFormatting, isActive, type NamedCommand } from "@editor-components/core";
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
import { useEditorState, useEditorView } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ComponentRef, createContext, forwardRef, type ReactNode, useContext, useMemo } from "react";
import { type BlockChoice, type BlockLooks, commandOf, currentChoice, listTypes, useBlockChoices, useRunnable } from "@/components/ui/block-types";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuTrigger,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorTooltip, KeyNames, keyLabels } from "@/components/ui/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/** A mark the toolbar offers: its name in the schema, its label, icon, and the command whose keys its tooltip names. */
export interface MarkType {
  mark: string;
  label: string;
  icon: EditorIcon;
  command: NamedCommand;
}

const MARKS: MarkType[] = [
  { mark: "strong", label: "Bold", icon: EditorIcons.bold, command: toggleBold },
  { mark: "em", label: "Italic", icon: EditorIcons.italic, command: toggleItalic },
  { mark: "underline", label: "Underline", icon: EditorIcons.underline, command: toggleUnderline },
  { mark: "strike", label: "Strikethrough", icon: EditorIcons.strikethrough, command: toggleStrike },
  { mark: "code", label: "Code", icon: EditorIcons.code, command: toggleCode },
];

/** A toolbar button, sized and colored by the --editor-toolbar-* tokens. */
export const toolbarButton =
  "inline-flex h-(--editor-toolbar-button-size) min-w-(--editor-toolbar-button-size) items-center justify-center gap-0.5 rounded-editor-toolbar-button px-1 text-editor-toolbar-foreground outline-none transition-[color,background-color,box-shadow] duration-(--editor-toolbar-button-duration) motion-reduce:transition-none hover:bg-editor-toolbar-hover hover:text-[var(--editor-toolbar-hover-foreground,var(--editor-toolbar-foreground))] focus-visible:editor-focus-ring aria-disabled:opacity-40 data-active:bg-[var(--editor-toolbar-active-background)] data-active:text-editor-toolbar-active data-active:hover:bg-[var(--editor-toolbar-active-hover,var(--editor-toolbar-hover))] data-popup-open:bg-editor-toolbar-hover";

/** A toolbar button's icon, sized by --editor-toolbar-icon-size. */
export const toolbarIcon = "size-(--editor-toolbar-icon-size)";

/** A line between groups of toolbar buttons. */
const separatorClass = "mx-0.5 my-1 w-px self-stretch bg-editor-toolbar-border";

/** A line between groups of buttons, in the toolbar's border color: `Toolbar.Separator`, styled. */
export const ToolbarSeparator = forwardRef<ComponentRef<typeof Toolbar.Separator>, ComponentProps<typeof Toolbar.Separator>>(function ToolbarSeparator(
  { className, ...props },
  ref,
) {
  return <Toolbar.Separator ref={ref} className={cn(separatorClass, className)} {...props} />;
});

/** The marks the toolbar knows, of those asked for, in that order. Give them a style's words with `restyle`. */
export const markTypes = (names: readonly string[]): MarkType[] => names.flatMap((name) => MARKS.filter((m) => m.mark === name));

/** The marks the editor's schema has, of those asked for. */
const useMarks = (names: string[]) => {
  const schema = useEditorState((state) => state.schema);
  return markTypes(names).filter((m) => schema.marks[m.mark]);
};

/** Buttons for the marks the editor has. Pass `marks` to choose and order them. */
export function MarkButtons({ marks = MARKS.map((m) => m.mark) }: { marks?: string[] | undefined }) {
  return useMarks(marks).map((m) => (
    <EditorTooltip key={m.mark} label={m.label} command={m.command}>
      <Toolbar.Mark mark={m.mark} aria-label={m.label} className={toolbarButton}>
        <m.icon className={toolbarIcon} />
      </Toolbar.Mark>
    </EditorTooltip>
  ));
}

const TEXT = ["text"];

export interface BlockTypeButtonProps {
  /** The block type's id: `"bulleted-list"`, `"heading-2"`. */
  id: string;
  /** Its tooltip. Default the type's label. */
  label?: string | undefined;
}

/** The named commands that make block types, by id, whose keys a block type's button names. */
const BLOCK_COMMANDS: Readonly<Record<string, NamedCommand>> = {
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
export function BlockTypeButton({ id, label }: BlockTypeButtonProps) {
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const [text] = useBlockChoices({ ids: TEXT });
  const on = useEditorState((state) => (choice ? currentChoice(state, [choice]) === choice : false));
  const command = on ? text?.type.turnInto : commandOf(choice);
  if (!choice || !commandOf(choice)) return null;
  const Icon = choice.icon;
  return (
    <EditorTooltip label={label ?? choice.label} command={BLOCK_COMMANDS[id]}>
      <Toolbar.Button aria-label={choice.label} className={toolbarButton} active={on} command={command ?? (() => false)}>
        {Icon ? <Icon className={toolbarIcon} /> : choice.label}
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** A button for each list the editor has: bulleted, numbered, to-do. */
export function ListButtons() {
  return listTypes.map((id) => <BlockTypeButton key={id} id={id} />);
}

/** The link button: opens `onLink` for the selection; its tooltip names `editLink`'s keys. Shown when the schema has links. */
export function LinkButton({ onLink }: { onLink: (view: EditorView) => void }) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.link);
  const linked = useEditorState((state) => isActive(state, "link"));
  if (!has) return null;
  return (
    <EditorTooltip label="Link" command={editLink}>
      <Toolbar.Button
        aria-label="Link"
        className={toolbarButton}
        active={linked}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The popover takes focus, so the text doesn't get it back.
          e.preventDefault();
          if (view) onLink(view);
        }}
      >
        <EditorIcons.link className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Quote, on and off (`toggleBlockquote`). Shown when the schema has quotes. */
export function QuoteButton({ label = "Quote" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.blockquote);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  if (!has) return null;
  return (
    <EditorTooltip label={label} command={toggleBlockquote}>
      <Toolbar.Button aria-label={label} className={toolbarButton} active={quoted} command={toggleBlockquote}>
        <EditorIcons.quote className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Code block, on and off; its tooltip names `setCodeBlock`'s keys. Shown when the schema has code blocks. */
export function CodeBlockButton({ label = "Code block" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.code_block);
  if (!has) return null;
  return (
    <EditorTooltip label={label} command={setCodeBlock}>
      <Toolbar.Block node="code_block" aria-label={label} className={toolbarButton}>
        <EditorIcons.codeBlock className={toolbarIcon} />
      </Toolbar.Block>
    </EditorTooltip>
  );
}

/** Highlight, on and off (`toggleHighlight`: the color picked last, or yellow). Shown when the schema has colors. */
export function HighlightButton({ label = "Highlight" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.marks.color);
  if (!has) return null;
  return (
    <EditorTooltip label={label} command={toggleHighlight}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={toggleHighlight}>
        <EditorIcons.highlight className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Clear formatting: the styles off the selection, its links kept (`clearFormatting`). */
export function ClearFormattingButton({ label = "Clear formatting" }: { label?: string | undefined }) {
  return (
    <EditorTooltip label={label}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={clearFormatting}>
        <EditorIcons.clearFormatting className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** The selection as an inline equation, its text the TeX. Shown when the schema has equations. */
export function EquationButton({ label = "Equation" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.math_inline);
  if (!has) return null;
  return (
    <EditorTooltip label={label} command={insertMathInline}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={insertMathInline}>
        <EditorIcons.mathInline className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** What marks a menu as part of the bubble toolbar, so focus moving into it doesn't close the toolbar. */
const BubblePart = createContext<object>({});

/** Props to spread on a popup a button in `BubbleToolbar` opens, so focus moving into it doesn't close the toolbar. */
export const useBubblePart = () => useContext(BubblePart);

/** Marks the popups inside as part of the bubble toolbar: `useBubbleMenu().partProps`. */
export const BubblePartProvider = BubblePart.Provider;

/** Props for `BlockMenu`. */
export interface BlockMenuProps {
  label: string;
  /** The block types it offers, by id, in this order; by default every one "Turn into" can make. */
  ids?: readonly string[] | undefined;
  /** How it says some of them, by id: a style's own words, keys or icons. */
  looks?: BlockLooks | undefined;
  trigger: (current: BlockChoice | undefined) => ReactNode;
  /** Classes for the button; a toolbar button's by default. */
  className?: string | undefined;
  contentClassName?: string | undefined;
  /** Where focus goes when Escape closes a menu the keys opened: back to the text (the default), or its button. */
  escapeTo?: "button" | "text" | undefined;
  /** Which side of the button the menu opens on, and how far from it. */
  side?: "top" | "bottom" | "right" | undefined;
  sideOffset?: number | undefined;
  /**
   * Open while the pointer rests on the button, after Base UI's submenu delay, as a submenu does;
   * pressing still opens it, for touch and the keys. Default true for a row whose menu opens beside it
   * (`side="right"`), as Notion's Turn into does, and false for a button whose menu drops below.
   */
  openOnHover?: boolean | undefined;
  /** After the trigger's content; `null` for none. */
  chevron?: ReactNode | undefined;
  /** Name the button in a tooltip while the pointer rests on it. Default true. */
  tooltip?: boolean | undefined;
  /** Each row ends with the keys that make its type (`BlockType.keys`), unless `looks` gives its own. */
  shortcuts?: boolean | undefined;
}

/**
 * A toolbar button that opens a Base UI menu of the editor's block types (`useBlockChoices`): every
 * one "Turn into" can make, or those of `ids` (the lists). Picking one runs its `turnInto` and puts
 * focus back in the text, and so does Escape, as in Notion: the next Escape then
 * closes a toolbar over the selection and selects the block. With `escapeTo="button"`, Escape in a
 * menu the keys opened goes back to its button instead (`useMenuFocus`), as in a toolbar that stays.
 */
export function BlockMenu({
  label,
  ids,
  looks,
  trigger,
  className = toolbarButton,
  contentClassName,
  escapeTo = "text",
  side = "bottom",
  sideOffset = 6,
  openOnHover = side === "right",
  chevron = <EditorIcons.chevronDown aria-hidden className="size-3 opacity-60" />,
  tooltip = true,
  shortcuts = false,
}: BlockMenuProps) {
  const partProps = useContext(BubblePart);
  const view = useEditorView();
  const items = useBlockChoices({ ids, looks });
  // A block that wraps text (a list, a quote) says more than the paragraph inside it.
  const current = useEditorState((state) => currentChoice(state, items));
  const focus = useMenuFocus({ escapeTo });
  if (!items.length) return null;
  const button = (
    <EditorMenuTrigger aria-label={current ? `${label}: ${current.label}` : label} className={className} openOnHover={openOnHover}>
      {trigger(current)}
      {chevron}
    </EditorMenuTrigger>
  );
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      {tooltip ? <EditorTooltip label={label}>{button}</EditorTooltip> : button}
      <EditorMenuContent
        {...partProps}
        data-slot="toolbar-menu"
        data-menu="toolbar"
        aria-label={label}
        side={side}
        sideOffset={sideOffset}
        className={cn("w-[var(--editor-toolbar-menu-width,auto)] min-w-[var(--editor-toolbar-menu-min-width,11rem)]", contentClassName)}
        initialFocus={focus.initialFocus}
        finalFocus={focus.finalFocus}
      >
        <EditorMenuRadioGroup
          value={current?.type.id ?? null}
          onValueChange={(value: string) => {
            const command = commandOf(items.find((c) => c.type.id === value));
            if (!view || !command) return;
            command(view.state, view.dispatch, view);
          }}
        >
          <ChoiceItems items={items} current={current?.type.id} shortcuts={shortcuts} />
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** A menu's choices, each enabled while its command can run or it is the `current` one. Mounted only while the menu is open. */
function ChoiceItems({ items, current, shortcuts }: { items: BlockChoice[]; current?: string | undefined; shortcuts?: boolean | undefined }) {
  const runnable = useRunnable(items);
  const names = useContext(KeyNames);
  return items.map((choice) => (
    <EditorMenuRadioItem
      key={choice.type.id}
      value={choice.type.id}
      closeOnClick
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className="size-4" />}
      shortcut={choice.shortcut ?? (shortcuts && choice.type.keys ? keyLabels(choice.type.keys, names) : undefined)}
      aria-label={choice.content ? choice.label : undefined}
    >
      {choice.content ?? choice.label}
    </EditorMenuRadioItem>
  ));
}

/**
 * A toolbar button that opens a menu of more, "…" by default: what doesn't fit in the row, as
 * `MarkItem`s and `BlockItem`s. A pick runs, and focus goes back to the text.
 */
export function ToolbarMenu({ label = "More", trigger, children }: { label?: string | undefined; trigger?: ReactNode | undefined; children: ReactNode }) {
  const partProps = useContext(BubblePart);
  const focus = useMenuFocus({ escapeTo: "text" });
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <EditorTooltip label={label}>
        <EditorMenuTrigger aria-label={label} className={toolbarButton}>
          {trigger ?? <EditorIcons.more className={toolbarIcon} />}
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent
        {...partProps}
        data-slot="toolbar-menu"
        data-menu="toolbar"
        aria-label={label}
        className="w-[var(--editor-toolbar-menu-width,auto)] min-w-[var(--editor-toolbar-menu-min-width,11rem)]"
        sideOffset={6}
        initialFocus={focus.initialFocus}
        finalFocus={focus.finalFocus}
      >
        {children}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** A mark as a `ToolbarMenu` item: its icon and label, toggling it on the selection. Shown when the schema has it. */
export function MarkItem({ mark }: { mark: string }) {
  const view = useEditorView();
  const [type] = useMarks([mark]);
  if (!type) return null;
  return (
    <EditorMenuItem
      closeOnClick
      command={type.command}
      icon={<type.icon className="size-4" />}
      onClick={() => view && type.command(view.state, view.dispatch, view)}
    >
      {type.label}
    </EditorMenuItem>
  );
}

/** A block type as a `ToolbarMenu` item, by id: turning the selection into one, or inserting it. Shown when the editor has it. */
export function BlockItem({ id, label }: { id: string; label?: string | undefined }) {
  const view = useEditorView();
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const command = commandOf(choice);
  if (!choice || !command) return null;
  return (
    <EditorMenuItem closeOnClick icon={choice.icon && <choice.icon className="size-4" />} onClick={() => view && command(view.state, view.dispatch, view)}>
      {label ?? choice.label}
    </EditorMenuItem>
  );
}
