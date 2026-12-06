"use client";

import { Popover } from "@base-ui/react/popover";
import { definePlugin, isActive, sequence } from "@editor-components/core";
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
} from "@editor-components/extensions";
import { type BlockRange, deleteBlock, duplicateBlock, moveBlock } from "@editor-components/extensions/block-actions";
import { highlightOf, setHighlight, setTextColor, textColorOf } from "@editor-components/extensions/color";
import { useBlockHandle } from "@editor-components/block-handle/react";
import { shallowEqual, useEditorState, useEditorView, useExtension, usePortalContainer } from "@editor-components/react";
import { dropCursor } from "prosemirror-dropcursor";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import { useMemo, useRef } from "react";
import { ColorItems } from "@/components/ui/color-menu";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/** Where a dragged block will land: a line in the accent color. */
const dropLine = definePlugin(dropCursor({ color: "var(--editor-accent)", width: 2 }));

interface TurnInto {
  label: string;
  icon: EditorIcon;
  node: string;
  attrs?: Record<string, unknown>;
  active?: (state: EditorState) => boolean;
  command: Command;
}

const TURN_INTO: TurnInto[] = [
  { label: "Text", icon: EditorIcons.text, node: "paragraph", command: setParagraph() },
  { label: "Heading 1", icon: EditorIcons.heading1, node: "heading", attrs: { level: 1 }, command: setHeading({ level: 1 }) },
  { label: "Heading 2", icon: EditorIcons.heading2, node: "heading", attrs: { level: 2 }, command: setHeading({ level: 2 }) },
  { label: "Heading 3", icon: EditorIcons.heading3, node: "heading", attrs: { level: 3 }, command: setHeading({ level: 3 }) },
  { label: "Bulleted list", icon: EditorIcons.bulletList, node: "bullet_list", command: toggleBulletList() },
  { label: "Numbered list", icon: EditorIcons.orderedList, node: "ordered_list", command: toggleOrderedList() },
  { label: "To-do list", icon: EditorIcons.todoList, node: "checklist_item", command: setChecklist() },
  { label: "Quote", icon: EditorIcons.quote, node: "blockquote", command: toggleBlockquote() },
  { label: "Code", icon: EditorIcons.codeBlock, node: "code_block", command: setCodeBlock() },
  ...[1, 2, 3].map((level) => ({
    label: `Toggle heading ${level}`,
    icon: [EditorIcons.toggleHeading1, EditorIcons.toggleHeading2, EditorIcons.toggleHeading3][level - 1]!,
    node: "toggle_heading",
    active: (state: EditorState) => isToggleHeading(state, level),
    command: setToggleHeading({ level }),
  })),
];

/** The kind the block is: one with its own test (a toggle heading) says more than its heading does. */
const kindOf = (state: EditorState, kinds: TurnInto[]) => {
  const on = kinds.filter((c) => (c.active ? c.active(state) : isActive(state, c.node, c.attrs)));
  return on.find((c) => c.active) ?? on[0];
};

/** A transaction selecting the block's text. */
const selectedText = (state: EditorState, block: BlockRange) =>
  state.tr.setSelection(TextSelection.between(state.doc.resolve(block.from), state.doc.resolve(block.to)));

/** The state with the block's text selected, to read its kind and colors. */
const withBlockSelected = (state: EditorState, block: BlockRange) => state.apply(selectedText(state, block));

/** The block's text selected, so a command for the selection acts on all of it. */
const selectText =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    dispatch?.(selectedText(state, block));
    return true;
  };

/** A command for the selection, run on the whole block. */
const onBlock = (block: BlockRange, command: Command) => sequence(selectText(block), command);

const handleButton =
  "flex h-[var(--editor-handle-height,1.5rem)] items-center justify-center rounded-editor-toolbar-button text-[var(--editor-handle-foreground,var(--editor-muted))] outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-editor-toolbar-hover";
const handleIcon = "size-[var(--editor-handle-icon-size,1rem)] flex-none";

export interface BlockHandleProps {
  className?: string;
  /** Whether + types `/` in the new block, to open a slash menu. Default true. */
  slash?: boolean;
}

/**
 * The handle beside the block under the pointer: + adds a block below (⌥ above), and ⋮⋮ drags the
 * block or, clicked, opens its menu: Turn into, Color, Duplicate, Move up and down, Delete. ⌘/ opens
 * the same menu from the text for the block with the cursor, and its keys (⌘D, ⌘⇧↑, ⌘⇧↓) work
 * without it. Needs `defineBlockActions` and `defineColor`, as `defineBasicExtension` has.
 */
export function BlockHandle({ className, slash = true }: BlockHandleProps) {
  const handle = useBlockHandle();
  const view = useEditorView();
  const container = usePortalContainer();
  useExtension(dropLine);
  const { block } = handle;
  const schema = useEditorState((state) => state.schema);
  const kinds = useMemo(() => TURN_INTO.filter((c) => schema.nodes[c.node]), [schema]);
  const current = useEditorState((state) => {
    if (!block || !handle.menuOpen) return { kind: null, text: null, background: null };
    const whole = withBlockSelected(state, block);
    return { kind: kindOf(whole, kinds)?.label ?? null, text: textColorOf(whole), background: highlightOf(whole) };
  }, shallowEqual);
  // After an action the text has focus; Escape puts it back where the menu was opened from.
  const acted = useRef(false);
  const popup = useRef<HTMLDivElement>(null);
  // Whether the menu was open when the handle was pressed, so the click that ends the press toggles it.
  const openAtPress = useRef(false);

  const run = (command: Command) => {
    if (!view || !block) return;
    acted.current = true;
    command(view.state, view.dispatch, view);
  };

  const add = (above: boolean) => {
    if (!view || !block) return;
    const paragraph = view.state.schema.nodes.paragraph;
    if (!paragraph) return;
    const pos = above ? block.from : block.to;
    const tr = view.state.tr.insert(pos, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
    view.dispatch(tr.scrollIntoView());
    // Typed into the new block, as a person would, so the slash menu opens on it.
    if (slash) view.dispatch(view.state.tr.insertText("/"));
    view.focus();
  };

  return (
    <Popover.Root open={handle.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={handle.anchor}
          side="left"
          align="center"
          // The handle belongs in the block's left margin: never flipped to its right where the margin is narrow.
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-30"
        >
          <Popover.Popup
            {...handle.handleProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            // The gap to the text is the handle's own padding, so the pointer crossing it stays on the handle.
            className={cn("flex items-center pr-[var(--editor-handle-offset,4px)] font-editor outline-none", className)}
          >
            <EditorTooltip
              label={
                <>
                  <b>Click</b> to add below{"\n"}
                  <b>Option-click</b> to add above
                </>
              }
            >
              <button
                type="button"
                aria-label="Add a block below"
                className={cn(handleButton, "w-[var(--editor-handle-add-width,1.25rem)]")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => add(e.altKey)}
              >
                <EditorIcons.plus aria-hidden className={handleIcon} />
              </button>
            </EditorTooltip>
            <EditorMenu
              open={handle.menuOpen}
              onOpenChangeComplete={(open: boolean) => {
                // From ⌘/ the first item takes focus, as a menu opened from the keyboard does.
                if (open && handle.openedFromKeyboard) popup.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
              }}
              onOpenChange={(open: boolean, details: { event?: Event }) => {
                // The handle is also what drags, so a press opens nothing: the click that ends it does, as Notion's does.
                if (open && details.event?.type === "mousedown") return;
                if (open) {
                  acted.current = false;
                  // From the handle the block is selected, as a drag selects it.
                  if (!handle.openedFromKeyboard) handle.select();
                }
                handle.setMenuOpen(open, { keyboard: open ? false : handle.openedFromKeyboard });
              }}
            >
              <EditorTooltip
                label={
                  <>
                    <b>Drag</b> to move{"\n"}
                    <b>Click</b> or ⌘/ to open menu
                  </>
                }
              >
                <EditorMenuTrigger
                  aria-label="Block options"
                  className={cn(handleButton, "w-[var(--editor-handle-drag-width,1.25rem)] cursor-grab")}
                  {...handle.dragProps}
                  onMouseDown={(e) => {
                    openAtPress.current = handle.menuOpen;
                    handle.dragProps.onMouseDown(e);
                  }}
                  onClick={(e) => {
                    // A pointer's click (a key's has no detail, and the menu handles it); a drag ends in none.
                    if (e.detail === 0 || openAtPress.current) return;
                    acted.current = false;
                    handle.select();
                    handle.setMenuOpen(true);
                  }}
                >
                  <EditorIcons.gripVertical aria-hidden className={handleIcon} />
                </EditorMenuTrigger>
              </EditorTooltip>
              <EditorMenuContent
                {...handle.handleProps}
                aria-label="Block"
                side="left"
                align="start"
                ref={popup}
                finalFocus={() => (acted.current || handle.openedFromKeyboard ? (view?.dom ?? true) : true)}
              >
                {block && (
                  <>
                    {kinds.length > 0 && (
                      <EditorSubmenu>
                        <EditorSubmenuTrigger icon={<EditorIcons.turnInto className="size-4" />}>Turn into</EditorSubmenuTrigger>
                        <EditorMenuContent side="right" align="start" {...handle.handleProps}>
                          <EditorMenuRadioGroup
                            value={current.kind}
                            onValueChange={(label: string) => {
                              const choice = kinds.find((c) => c.label === label);
                              if (choice) run(onBlock(block, choice.command));
                            }}
                          >
                            {kinds.map((choice) => (
                              <EditorMenuRadioItem key={choice.label} value={choice.label} closeOnClick icon={<choice.icon className="size-4" />}>
                                {choice.label}
                              </EditorMenuRadioItem>
                            ))}
                          </EditorMenuRadioGroup>
                        </EditorMenuContent>
                      </EditorSubmenu>
                    )}
                    {schema.marks.text_color && (
                      <EditorSubmenu>
                        <EditorSubmenuTrigger icon={<EditorIcons.color className="size-4" />}>Color</EditorSubmenuTrigger>
                        <EditorMenuContent side="right" align="start" {...handle.handleProps}>
                          <ColorItems
                            text={current.text}
                            background={current.background}
                            onText={(color) => run(onBlock(block, setTextColor(color)))}
                            onBackground={(color) => run(onBlock(block, setHighlight(color)))}
                          />
                        </EditorMenuContent>
                      </EditorSubmenu>
                    )}
                    <EditorMenuSeparator />
                    <EditorMenuItem icon={<EditorIcons.copy className="size-4" />} shortcut="⌘D" onClick={() => run(onBlock(block, duplicateBlock()))}>
                      Duplicate
                    </EditorMenuItem>
                    <EditorMenuItem
                      icon={<EditorIcons.moveUp className="size-4" />}
                      shortcut="⌘⇧↑"
                      disabled={block.startIndex === 0}
                      onClick={() => run(onBlock(block, moveBlock(-1)))}
                    >
                      Move up
                    </EditorMenuItem>
                    <EditorMenuItem
                      icon={<EditorIcons.moveDown className="size-4" />}
                      shortcut="⌘⇧↓"
                      disabled={block.endIndex >= block.parent.childCount}
                      onClick={() => run(onBlock(block, moveBlock(1)))}
                    >
                      Move down
                    </EditorMenuItem>
                    <EditorMenuItem icon={<EditorIcons.trash className="size-4" />} shortcut="Del" onClick={() => run(onBlock(block, deleteBlock()))}>
                      Delete
                    </EditorMenuItem>
                  </>
                )}
              </EditorMenuContent>
            </EditorMenu>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
