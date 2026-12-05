"use client";

import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { isActive } from "@editor-components/core";
import { setChecklist, setHeading, setParagraph, toggleBlockquote, toggleBulletList, toggleOrderedList } from "@editor-components/extensions";
import { shallowEqual, Toolbar, useBubbleMenu, useEditorState, useEditorView, usePortalContainer } from "@editor-components/react";
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  type LucideIcon,
  Quote,
  SquareCode,
  Strikethrough,
  Type,
  Underline,
} from "lucide-react";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

const MARKS: { mark: string; label: string; icon: LucideIcon; keys: string }[] = [
  { mark: "strong", label: "Bold", icon: Bold, keys: "⌘B" },
  { mark: "em", label: "Italic", icon: Italic, keys: "⌘I" },
  { mark: "underline", label: "Underline", icon: Underline, keys: "⌘U" },
  { mark: "strike", label: "Strikethrough", icon: Strikethrough, keys: "⌘⇧S" },
  { mark: "code", label: "Code", icon: Code, keys: "⌘E" },
];

interface Choice {
  label: string;
  icon: LucideIcon;
  /** The node it makes; offered only when the schema has it. */
  node: string;
  attrs?: Record<string, unknown>;
  command: Command;
}

/** What "Turn into" offers: the textblocks. */
const BLOCKS: Choice[] = [
  { label: "Text", icon: Type, node: "paragraph", command: setParagraph() },
  { label: "Heading 1", icon: Heading1, node: "heading", attrs: { level: 1 }, command: setHeading({ level: 1 }) },
  { label: "Heading 2", icon: Heading2, node: "heading", attrs: { level: 2 }, command: setHeading({ level: 2 }) },
  { label: "Heading 3", icon: Heading3, node: "heading", attrs: { level: 3 }, command: setHeading({ level: 3 }) },
];

const LISTS: Choice[] = [
  { label: "Bulleted list", icon: List, node: "bullet_list", command: toggleBulletList() },
  { label: "Numbered list", icon: ListOrdered, node: "ordered_list", command: toggleOrderedList() },
  { label: "To-do list", icon: ListChecks, node: "checklist_item", command: setChecklist() },
];

/** A toolbar button, sized and colored by the --editor-toolbar-* tokens. */
export const toolbarButton =
  "inline-flex h-(--editor-toolbar-button-size) min-w-(--editor-toolbar-button-size) items-center justify-center gap-0.5 rounded-editor-toolbar-button px-1 text-editor-toolbar-foreground outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40 data-active:text-editor-toolbar-active data-popup-open:bg-editor-toolbar-hover";
const icon = "size-(--editor-toolbar-icon-size)";
/** A line between groups of toolbar buttons. */
export const toolbarSeparator = "mx-0.5 my-1 w-px self-stretch bg-editor-toolbar-border";
const menuItem =
  "flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground";

/** The marks the editor's schema has, of those asked for. */
const useMarks = (names: string[]) => {
  const schema = useEditorState((state) => state.schema);
  return MARKS.filter((m) => names.includes(m.mark) && schema.marks[m.mark]).sort((a, b) => names.indexOf(a.mark) - names.indexOf(b.mark));
};

/** Buttons for the marks the editor has. Pass `marks` to choose and order them. */
export function MarkButtons({ marks = MARKS.map((m) => m.mark) }: { marks?: string[] }) {
  return useMarks(marks).map((m) => (
    <Toolbar.Mark key={m.mark} mark={m.mark} aria-label={m.label} title={`${m.label} ${m.keys}`} className={toolbarButton}>
      <m.icon className={icon} strokeWidth={2} />
    </Toolbar.Mark>
  ));
}

/** A formatting row, for above a message box (Slack) or anywhere. */
export function FormattingToolbar({ className, children, marks }: { className?: string; children?: ReactNode; marks?: string[] }) {
  return (
    <Toolbar.Root aria-label="Formatting" className={cn("flex items-center gap-(--editor-toolbar-gap)", className)}>
      <MarkButtons marks={marks} />
      {children}
    </Toolbar.Root>
  );
}

const offered = (state: EditorState, choices: Choice[]) => choices.filter((c) => state.schema.nodes[c.node]);

/**
 * A toolbar button that opens a Base UI menu of blocks ("Turn into", lists). Picking one runs its
 * command and puts focus back in the text; Escape puts it back on the button.
 */
function BlockMenu({
  label,
  choices,
  trigger,
  partProps,
}: {
  label: string;
  choices: Choice[];
  trigger: (current: Choice | undefined) => ReactNode;
  partProps: object;
}) {
  const view = useEditorView();
  const items = useEditorState(
    (state) => offered(state, choices),
    (a, b) => a.length === b.length && a.every((c, i) => c === b[i]),
  );
  const current = useEditorState((state) => items.find((c) => isActive(state, c.node, c.attrs)));
  const picked = useRef<EditorView | null>(null);
  const container = usePortalContainer();
  if (!items.length) return null;
  return (
    <Menu.Root
      onOpenChange={(open) => {
        if (open) picked.current = null;
      }}
    >
      <Menu.Trigger aria-label={current ? `${label}: ${current.label}` : label} title={label} className={toolbarButton}>
        {trigger(current)}
        <ChevronDown aria-hidden className="size-3 opacity-60" />
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-50">
          <Menu.Popup
            {...partProps}
            aria-label={label}
            // After a pick the text has focus; Escape gives it back to the button.
            finalFocus={() => picked.current?.dom ?? true}
            className="min-w-44 font-editor rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-(--editor-menu-padding) text-editor-menu-foreground shadow-editor-menu outline-none"
          >
            {items.map((choice) => (
              <Menu.Item
                key={choice.label}
                className={menuItem}
                onClick={() => {
                  if (!view) return;
                  picked.current = view;
                  choice.command(view.state, view.dispatch, view);
                }}
              >
                <choice.icon aria-hidden className="size-4 text-editor-menu-muted" />
                <span className="flex-1">{choice.label}</span>
                {choice === current && <Check aria-label="current" className="size-4" />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export interface BubbleToolbarProps {
  className?: string;
  /** The marks to offer, in order; those the schema lacks are left out. */
  marks?: string[];
  /** Opens your link popover for the selection (`packages/react/src/link-popover`). The button shows when this is set and the schema has links. */
  onLink?: (view: EditorView) => void;
  /** Your actions after the formatting: comment, Ask AI. */
  actions?: ReactNode;
}

/**
 * Notion's toolbar over selected text, in a Base UI popover: "Turn into", the marks, a link,
 * quote and code block, a list menu, and your actions. It offers only what the editor's schema
 * has. From the text, Alt+F10 moves focus into it, the arrows move along it, and Escape goes back.
 */
export function BubbleToolbar({ className, marks, onLink, actions }: BubbleToolbarProps) {
  const { open, anchor, menuProps, partProps } = useBubbleMenu();
  const container = usePortalContainer();
  const view = useEditorView();
  const has = useEditorState(
    (state) => ({
      link: !!state.schema.marks.link,
      blockquote: !!state.schema.nodes.blockquote,
      code_block: !!state.schema.nodes.code_block,
    }),
    shallowEqual,
  );
  const linked = useEditorState((state) => isActive(state, "link"));
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  return (
    <Popover.Root open={open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor}
          side="top"
          sideOffset={8}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup {...menuProps} initialFocus={false} finalFocus={false} role="presentation" className="font-editor outline-none">
            <Toolbar.Root
              aria-label="Formatting"
              className={cn(
                "flex items-center gap-(--editor-toolbar-gap) rounded-editor-toolbar border border-editor-toolbar-border bg-editor-toolbar-background p-(--editor-toolbar-padding) text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              <BlockMenu
                label="Turn into"
                choices={BLOCKS}
                partProps={partProps}
                trigger={(current) => <span className="px-0.5 text-(length:--editor-menu-font-size)">{current?.label ?? "Aa"}</span>}
              />
              <Toolbar.Separator className={toolbarSeparator} />
              <Toolbar.Group aria-label="Text style" className="flex items-center gap-(--editor-toolbar-gap)">
                <MarkButtons marks={marks} />
                {onLink && has.link && (
                  <Toolbar.Button
                    aria-label="Link"
                    title="Link ⌘K"
                    className={toolbarButton}
                    active={linked}
                    command={(state) => !state.selection.empty}
                    onClick={(e) => {
                      // The popover takes focus, so the text doesn't get it back.
                      e.preventDefault();
                      if (view) onLink(view);
                    }}
                  >
                    <Link className={icon} strokeWidth={2} />
                  </Toolbar.Button>
                )}
              </Toolbar.Group>
              <Toolbar.Separator className={toolbarSeparator} />
              <Toolbar.Group aria-label="Blocks" className="flex items-center gap-(--editor-toolbar-gap)">
                {has.blockquote && (
                  <Toolbar.Button aria-label="Quote" title="Quote ⌘⇧9" className={toolbarButton} active={quoted} command={toggleBlockquote()}>
                    <Quote className={icon} strokeWidth={2} />
                  </Toolbar.Button>
                )}
                {has.code_block && (
                  <Toolbar.Block node="code_block" aria-label="Code block" title="Code block ⌘⌥C" className={toolbarButton}>
                    <SquareCode className={icon} strokeWidth={2} />
                  </Toolbar.Block>
                )}
                <BlockMenu
                  label="List"
                  choices={LISTS}
                  partProps={partProps}
                  trigger={(current) => (current ? <current.icon className={icon} /> : <List className={icon} />)}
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
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
