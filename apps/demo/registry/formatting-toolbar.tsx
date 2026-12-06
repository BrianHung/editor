"use client";

import { Popover } from "@base-ui/react/popover";
import { isActive } from "@editor-components/core";
import {
  isToggleHeading,
  setChecklist,
  setCodeBlock,
  setHeading,
  setParagraph,
  setToggleHeading,
  toggleBlockquote,
  toggleBulletList,
  toggleOrderedList,
  toggleToggleList,
  turnInto,
  wrapInCallout,
} from "@editor-components/extensions";
import { useEditorState, useEditorView, usePortalContainer } from "@editor-components/react";
import { Toolbar, useBubbleMenu } from "@editor-components/toolbar/react";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, type ReactElement, type ReactNode, useContext, useRef } from "react";
import { ColorMenu } from "@/components/ui/color-menu";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

const MARKS: { mark: string; label: string; icon: EditorIcon; keys: string }[] = [
  { mark: "strong", label: "Bold", icon: EditorIcons.bold, keys: "⌘B" },
  { mark: "em", label: "Italic", icon: EditorIcons.italic, keys: "⌘I" },
  { mark: "underline", label: "Underline", icon: EditorIcons.underline, keys: "⌘U" },
  { mark: "strike", label: "Strikethrough", icon: EditorIcons.strikethrough, keys: "⌘⇧S" },
  { mark: "code", label: "Code", icon: EditorIcons.code, keys: "⌘E" },
];

export interface Choice {
  label: string;
  /** Shown instead of the label: the label in its heading's size. */
  content?: ReactNode;
  /** The keys that do the same, as shown: ⌘⌥1. */
  shortcut?: string;
  icon?: EditorIcon;
  /** The node it makes; offered only when the schema has it. */
  node: string;
  attrs?: Record<string, unknown>;
  /** Whether the selection is this kind of block, when `node` and `attrs` can't tell; it wins over the others then. */
  active?: (state: EditorState) => boolean;
  command: Command;
}

/** Whether a choice describes the selection. */
export const isChoiceActive = (state: EditorState, c: Choice) => (c.active ? c.active(state) : isActive(state, c.node, c.attrs));

/** The choice that says the most about the selection: its own test, then a block that wraps text (a list, a quote), then the rest. */
export const currentChoice = <C extends Choice>(state: EditorState, choices: C[]) => {
  const on = choices.filter((c) => isChoiceActive(state, c));
  return on.find((c) => c.active) ?? on.find((c) => c.node !== "paragraph") ?? on[0];
};

/*
 * Each choice's command goes through `turnInto`, so it works from any block: a list item, quote,
 * callout or toggle heading leaves its wrapper and becomes the kind picked, in one undoable step.
 * A choice that wraps (a list, a quote) takes the block's children in with it.
 */
const wraps = (node: string, command: Command) => turnInto(command, { into: node, children: true });

/** "Turn into" choices for toggle headings of levels 1 to 3. */
export const TOGGLE_HEADINGS: Choice[] = [1, 2, 3].map((level) => ({
  label: `Toggle heading ${level}`,
  icon: [EditorIcons.toggleHeading1, EditorIcons.toggleHeading2, EditorIcons.toggleHeading3][level - 1],
  node: "toggle_heading",
  active: (state: EditorState) => isToggleHeading(state, level),
  command: wraps("toggle_heading", setToggleHeading({ level })),
}));

/** Text and headings of levels 1 to 3. */
export const TEXT_BLOCKS: Choice[] = [
  { label: "Text", icon: EditorIcons.text, node: "paragraph", command: turnInto(setParagraph()) },
  ...[1, 2, 3].map((level) => ({
    label: `Heading ${level}`,
    icon: [EditorIcons.heading1, EditorIcons.heading2, EditorIcons.heading3][level - 1],
    node: "heading",
    attrs: { level },
    command: turnInto(setHeading({ level })),
  })),
];

/** Whether the selection starts in the title of an item of this list: a block further down an item is its child. */
const itemOf = (list: string) => (state: EditorState) => {
  const { $from } = state.selection;
  return $from.depth >= 2 && $from.index(-1) === 0 && $from.node(-2).type.name === list;
};

/** Bulleted, numbered and to-do lists. */
export const LISTS: Choice[] = [
  {
    label: "Bulleted list",
    icon: EditorIcons.bulletList,
    node: "bullet_list",
    active: itemOf("bullet_list"),
    command: wraps("bullet_list", toggleBulletList()),
  },
  {
    label: "Numbered list",
    icon: EditorIcons.orderedList,
    node: "ordered_list",
    active: itemOf("ordered_list"),
    command: wraps("ordered_list", toggleOrderedList()),
  },
  { label: "To-do list", icon: EditorIcons.todoList, node: "checklist_item", command: turnInto(setChecklist()) },
];

/** A toggle list, for "Turn into"; the toolbar's list menu leaves it out. */
export const TOGGLE_LIST: Choice = {
  label: "Toggle list",
  icon: EditorIcons.toggleList,
  node: "toggle_list",
  active: itemOf("toggle_list"),
  command: wraps("toggle_list", toggleToggleList()),
};

/** Code, quote and callout. */
export const OTHER_BLOCKS: Choice[] = [
  { label: "Code", icon: EditorIcons.codeBlock, node: "code_block", command: turnInto(setCodeBlock()) },
  { label: "Quote", icon: EditorIcons.quote, node: "blockquote", command: wraps("blockquote", toggleBlockquote()) },
  { label: "Callout", icon: EditorIcons.callout, node: "callout", command: wraps("callout", wrapInCallout()) },
];

/** What "Turn into" offers, in this order, where the schema has it: text, headings, lists, code, quote, callout, toggle headings. */
export const BLOCKS: Choice[] = [...TEXT_BLOCKS, ...LISTS, TOGGLE_LIST, ...OTHER_BLOCKS, ...TOGGLE_HEADINGS];

/** A toolbar button, sized and colored by the --editor-toolbar-* tokens. */
export const toolbarButton =
  "inline-flex h-(--editor-toolbar-button-size) min-w-(--editor-toolbar-button-size) items-center justify-center gap-0.5 rounded-editor-toolbar-button px-1 text-editor-toolbar-foreground outline-none hover:bg-editor-toolbar-hover hover:text-[var(--editor-toolbar-hover-foreground,var(--editor-toolbar-foreground))] focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40 data-active:bg-[var(--editor-toolbar-active-background,transparent)] data-active:text-editor-toolbar-active data-active:hover:bg-[var(--editor-toolbar-active-hover,var(--editor-toolbar-hover))] data-popup-open:bg-editor-toolbar-hover";
const icon = "size-(--editor-toolbar-icon-size)";
/** A line between groups of toolbar buttons. */
export const toolbarSeparator = "mx-0.5 my-1 w-px self-stretch bg-editor-toolbar-border";

/** A button's tooltip from its title, "Bold ⌘B": the words, then each key of the last word in its own box. */
function Hint({ title, children }: { title: string; children: ReactElement }) {
  const [, words = title, keys] = /^(.*?)(?:\s+([⌘⌥⇧⌃]\S*))?$/.exec(title) ?? [];
  return (
    <EditorTooltip label={words} keys={keys ? [...keys] : undefined}>
      {children}
    </EditorTooltip>
  );
}

/** The marks the editor's schema has, of those asked for. */
const useMarks = (names: string[]) => {
  const schema = useEditorState((state) => state.schema);
  return MARKS.filter((m) => names.includes(m.mark) && schema.marks[m.mark]).sort((a, b) => names.indexOf(a.mark) - names.indexOf(b.mark));
};

/** Buttons for the marks the editor has. Pass `marks` to choose and order them. */
export function MarkButtons({ marks = MARKS.map((m) => m.mark) }: { marks?: string[] }) {
  return useMarks(marks).map((m) => (
    <Hint key={m.mark} title={`${m.label} ${m.keys}`}>
      <Toolbar.Mark mark={m.mark} aria-label={m.label} className={toolbarButton}>
        <m.icon className={icon} />
      </Toolbar.Mark>
    </Hint>
  ));
}

/** A formatting row, for above a message box (Slack) or anywhere: the marks, then color when the editor has it. */
export function FormattingToolbar({ className, children, marks }: { className?: string; children?: ReactNode; marks?: string[] }) {
  return (
    <Toolbar.Root aria-label="Formatting" className={cn("flex items-center gap-(--editor-toolbar-gap)", className)}>
      <MarkButtons marks={marks} />
      <ColorMenu className={toolbarButton} />
      {children}
    </Toolbar.Root>
  );
}

const offered = (state: EditorState, choices: Choice[]) => choices.filter((c) => state.schema.nodes[c.node]);

/** What marks a menu as part of the bubble toolbar, so focus moving into it doesn't close the toolbar. */
const BubblePart = createContext<object>({});

/** Props to spread on a popup a button in `BubbleToolbar` opens, so focus moving into it doesn't close the toolbar. */
export const useBubblePart = () => useContext(BubblePart);

/**
 * A toolbar button that opens a Base UI menu of blocks ("Turn into", lists). Picking one runs its
 * command and puts focus back in the text; Escape puts it back on the button.
 */
export function BlockMenu({
  label,
  choices,
  trigger,
  className = toolbarButton,
  contentClassName,
  escapeTo = "button",
  side = "bottom",
  sideOffset = 6,
  openOnHover = false,
  chevron = <EditorIcons.chevronDown aria-hidden className="size-3 opacity-60" />,
  tooltip = true,
}: {
  label: string;
  choices: Choice[];
  trigger: (current: Choice | undefined) => ReactNode;
  /** Classes for the button; a toolbar button's by default. */
  className?: string;
  contentClassName?: string;
  /** Where focus goes when Escape closes the menu: its button, or back to the text. */
  escapeTo?: "button" | "text";
  /** Which side of the button the menu opens on, and how far from it. */
  side?: "bottom" | "right";
  sideOffset?: number;
  /** Open while the pointer rests on the button, as a submenu does. */
  openOnHover?: boolean;
  /** After the trigger's content; `null` for none. */
  chevron?: ReactNode;
  /** Name the button in a tooltip while the pointer rests on it. Default true. */
  tooltip?: boolean;
}) {
  const partProps = useContext(BubblePart);
  const view = useEditorView();
  const items = useEditorState(
    (state) => offered(state, choices),
    (a, b) => a.length === b.length && a.every((c, i) => c === b[i]),
  );
  // A block that wraps text (a list, a quote) says more than the paragraph inside it.
  const current = useEditorState((state) => currentChoice(state, items));
  const picked = useRef<EditorView | null>(null);
  if (!items.length) return null;
  const button = (
    <EditorMenuTrigger aria-label={current ? `${label}: ${current.label}` : label} className={className} openOnHover={openOnHover}>
      {trigger(current)}
      {chevron}
    </EditorMenuTrigger>
  );
  return (
    <EditorMenu
      onOpenChange={(open: boolean) => {
        if (open) picked.current = null;
      }}
    >
      {tooltip ? <Hint title={label}>{button}</Hint> : button}
      <EditorMenuContent
        {...partProps}
        aria-label={label}
        side={side}
        sideOffset={sideOffset}
        className={contentClassName}
        // After a pick the text has focus; Escape gives it to `escapeTo`.
        finalFocus={() => picked.current?.dom ?? (escapeTo === "text" && view ? view.dom : true)}
      >
        <EditorMenuRadioGroup
          value={current?.label ?? null}
          onValueChange={(value: string) => {
            const choice = items.find((c) => c.label === value);
            if (!view || !choice) return;
            picked.current = view;
            choice.command(view.state, view.dispatch, view);
          }}
        >
          <ChoiceItems items={items} />
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** The labels of the choices whose commands can run now, by a dry run of each. */
export const useRunnable = (choices: Choice[], run: (state: EditorState, command: Command) => boolean = (state, command) => command(state)) =>
  useEditorState(
    (state) => choices.filter((c) => run(state, c.command)).map((c) => c.label),
    (a, b) => a.length === b.length && a.every((label, i) => label === b[i]),
  );

/** A menu's choices, each enabled only while its command can run. Mounted only while the menu is open. */
function ChoiceItems({ items }: { items: Choice[] }) {
  const runnable = useRunnable(items);
  return items.map((choice) => (
    <EditorMenuRadioItem
      key={choice.label}
      value={choice.label}
      closeOnClick
      disabled={!runnable.includes(choice.label)}
      icon={choice.icon && <choice.icon className="size-4" />}
      shortcut={choice.shortcut}
      aria-label={choice.content ? choice.label : undefined}
    >
      {choice.content ?? choice.label}
    </EditorMenuRadioItem>
  ));
}

export interface BubbleToolbarProps {
  className?: string;
  /** Centered over the selection (the default), or after it: below where it ends, `offset` from its end on both axes. */
  placement?: "above" | "after";
  /** How far from the selection, in pixels. Default 8 above, 16 after. */
  offset?: number;
  /** The marks to offer, in order; those the schema lacks are left out. */
  marks?: string[];
  /** Opens your link popover for the selection (`packages/react/src/link-popover`). The button shows when this is set and the schema has links. */
  onLink?: (view: EditorView) => void;
  /** Your actions after the formatting: comment, Ask AI. */
  actions?: ReactNode;
  /** Your own buttons instead of the default row: `BlockMenu`, `MarkButtons`, `LinkButton`, in any order. */
  children?: ReactNode;
}

/** The link button: opens `onLink` for the selection. Shown when the schema has links. */
export function LinkButton({ onLink }: { onLink: (view: EditorView) => void }) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.link);
  const linked = useEditorState((state) => isActive(state, "link"));
  if (!has) return null;
  return (
    <Hint title="Link ⌘K">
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
        <EditorIcons.link className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/**
 * A toolbar over selected text, in a Base UI popover: "Turn into", the marks, a link, color,
 * quote and code block, a list menu, and your actions. It offers only what the editor's schema
 * has. From the text, Alt+F10 moves focus into it, the arrows move along it, and Escape goes back.
 */
export function BubbleToolbar({ className, placement = "above", offset, marks, onLink, actions, children }: BubbleToolbarProps) {
  const { open, anchor, endAnchor, menuProps, partProps } = useBubbleMenu();
  const container = usePortalContainer();
  const after = placement === "after";
  return (
    <Popover.Root open={open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={after ? endAnchor : anchor}
          side={after ? "bottom" : "top"}
          align={after ? "start" : "center"}
          sideOffset={offset ?? (after ? 16 : 8)}
          alignOffset={after ? (offset ?? 16) : 0}
          collisionPadding={8}
          // Shifting along the line would pull a panel after the selection back onto its end.
          collisionAvoidance={{ side: "flip", align: after ? "none" : "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup
            {...menuProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            // Appears by the --editor-toolbar-duration, -delay, -easing and -scale tokens; goes at once.
            className="origin-(--transform-origin) font-editor outline-none transition-[opacity,scale] delay-(--editor-toolbar-delay) duration-(--editor-toolbar-duration) ease-(--editor-toolbar-easing) data-starting-style:scale-(--editor-toolbar-scale) data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <Toolbar.Root
              aria-label="Formatting"
              className={cn(
                "flex items-center gap-(--editor-toolbar-gap) rounded-editor-toolbar border-(length:--editor-toolbar-border-width) border-editor-toolbar-border bg-editor-toolbar-background p-(--editor-toolbar-padding) text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              <BubblePart.Provider value={partProps}>{children ?? <DefaultButtons marks={marks} onLink={onLink} actions={actions} />}</BubblePart.Provider>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The default row: "Turn into", the marks and a link, quote, code block and lists, then your actions. */
function DefaultButtons({ marks, onLink, actions }: Pick<BubbleToolbarProps, "marks" | "onLink" | "actions">) {
  const partProps = useContext(BubblePart);
  return (
    <>
      <BlockMenu
        label="Turn into"
        choices={BLOCKS}
        trigger={(current) => <span className="px-0.5 text-(length:--editor-menu-font-size)">{current?.label ?? "Aa"}</span>}
      />
      <Toolbar.Separator className={toolbarSeparator} />
      <Toolbar.Group aria-label="Text style" className="flex items-center gap-(--editor-toolbar-gap)">
        <MarkButtons marks={marks} />
        {onLink && <LinkButton onLink={onLink} />}
        <ColorMenu className={toolbarButton} partProps={partProps} />
      </Toolbar.Group>
      <Toolbar.Separator className={toolbarSeparator} />
      <Toolbar.Group aria-label="Blocks" className="flex items-center gap-(--editor-toolbar-gap)">
        <QuoteButton />
        <CodeBlockButton />
        <BlockMenu
          label="List"
          choices={LISTS}
          trigger={(current) => (current?.icon ? <current.icon className={icon} /> : <EditorIcons.bulletList className={icon} />)}
        />
      </Toolbar.Group>
      {actions && (
        <>
          <Toolbar.Separator className={toolbarSeparator} />
          <Toolbar.Group aria-label="Actions" className="flex items-center gap-(--editor-toolbar-gap)">
            {actions}
          </Toolbar.Group>
        </>
      )}
    </>
  );
}

/** Quote, on and off. Shown when the schema has quotes. */
export function QuoteButton({ title = "Quote ⌘⇧9" }: { title?: string }) {
  const has = useEditorState((state) => !!state.schema.nodes.blockquote);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  if (!has) return null;
  return (
    <Hint title={title}>
      <Toolbar.Button aria-label="Quote" className={toolbarButton} active={quoted} command={toggleBlockquote()}>
        <EditorIcons.quote className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/** Code block, on and off. Shown when the schema has code blocks. */
export function CodeBlockButton({ title = "Code block ⌘⌥C" }: { title?: string }) {
  const has = useEditorState((state) => !!state.schema.nodes.code_block);
  if (!has) return null;
  return (
    <Hint title={title}>
      <Toolbar.Block node="code_block" aria-label="Code block" className={toolbarButton}>
        <EditorIcons.codeBlock className={icon} />
      </Toolbar.Block>
    </Hint>
  );
}
