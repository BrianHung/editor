"use client";

import type { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { BLOCK_ID, findBlock } from "@editor-components/block-ids";
import { CODE_LANGUAGES, languageLabel, setCodeCaption, setCodeLanguage, setCodeWrap } from "@editor-components/code-block";
import { defineKeymap, insertParagraph, sequence } from "@editor-components/core";
import { type BlockRange, deleteBlock, duplicateBlock, moveBlock } from "@editor-components/extensions/block-actions";
import { backgroundOf, colorOf, type Palette, setBackground, setColor } from "@editor-components/extensions/color";
import { blockHandleOf, defineBlockHandle } from "@editor-components/block-handle";
import { useBlockHandle } from "@editor-components/block-handle/react";
import { isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { shallowEqual, useEditorState, useEditorView, useExtension, usePortalContainer } from "@editor-components/react";
import { type Command, type EditorState, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { ColorItems, rememberColor, useRecentColors } from "@/components/ui/color-menu";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { BLOCKS, type Choice, currentChoice } from "@/components/ui/block-types";
import { useRunnable } from "@/components/ui/formatting-toolbar";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

const blockHandle = defineBlockHandle();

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

/**
 * A command for the selection, run on the whole block. On blocks selected as blocks it runs on them as
 * they are; one that acts on their text (`text`, Turn into, Color) leaves them selected after.
 */
const onBlock =
  (block: BlockRange, command: Command, { text = false } = {}): Command =>
  (state, dispatch, view) => {
    const { selection } = state;
    if (isBlockSelection(selection) && selection.from === block.from && selection.to === block.to)
      return (text ? keepBlockSelection(command) : command)(state, dispatch, view);
    return sequence(selectText(block), command)(state, dispatch, view);
  };

const handleButton =
  "flex h-[var(--editor-handle-height,1.5rem)] items-center justify-center rounded-[var(--editor-handle-radius,var(--editor-toolbar-button-radius))] text-[var(--editor-handle-foreground,var(--editor-muted))] outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-editor-toolbar-hover";
const addIcon = "size-[var(--editor-handle-add-icon-size,var(--editor-handle-icon-size,1rem))] flex-none";
const dragIcon = "size-[var(--editor-handle-drag-icon-size,var(--editor-handle-icon-size,1rem))] flex-none";

export interface BlockHandleProps extends BlockMenuOptions {
  className?: string;
  /** Whether + types `/` in the new block, to open a slash menu. Default true. */
  slash?: boolean;
}

/**
 * The handle beside the block under the pointer: + adds a block below (⌥ above), and ⋮⋮ drags the
 * block or, clicked, opens its menu (`BlockMenuItems`): a search field, Turn into, Color (or a code
 * block's caption, Copy code, Wrap code and Language), Copy link, Duplicate, Move up and down,
 * Delete, and what the host adds. ⌘/ opens the same menu from the text for the block with the
 * cursor, and its keys (⌘D, ⌘⇧↑, ⌘⇧↓, ⌘⌃L) work without it. Needs `defineBlockActions` and
 * `defineColor`, as `defineBasicExtension` has; Copy link needs `defineBlockIds`. Adds
 * `defineBlockHandle` while mounted.
 */
export function BlockHandle(props: BlockHandleProps) {
  useExtension(blockHandle);
  const ready = useEditorState((state) => blockHandleOf(state) !== null);
  return ready ? <Handle {...props} /> : null;
}

function Handle({ className, slash = true, ...menu }: BlockHandleProps) {
  const handle = useBlockHandle();
  const handlePopup = useRef<HTMLDivElement>(null);
  const moving = useHandleMove(handle, handlePopup);
  const view = useEditorView();
  const container = usePortalContainer();
  useBlockLinks(menu);
  const { block } = handle;
  const { kinds, current } = useBlockKinds(block, handle.menuOpen);
  // After an action the text has focus (or what the action asked for); Escape puts it back where the menu was opened from.
  const focus = useMenuFocus();
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);
  const popup = useRef<HTMLDivElement>(null);
  // Whether the menu was open when the handle was pressed, so the click that ends the press toggles it.
  const openAtPress = useRef(false);

  const run = (command: Command) => {
    if (!view || !block) return;
    command(view.state, view.dispatch, view);
  };

  const add = (above: boolean) => {
    if (!view || !block) return;
    if (!insertParagraph(above ? block.from : block.to)(view.state, view.dispatch)) return;
    // Typed into the new block, as a person would, so the slash menu opens on it.
    if (slash) view.dispatch(view.state.tr.insertText("/"));
    view.focus();
  };

  return (
    <Popover.Root open={handle.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={moving.anchor}
          side="left"
          align="center"
          // The handle belongs in the block's left margin: never flipped to its right where the margin is narrow.
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-30"
        >
          <Popover.Popup
            {...handle.popupProps}
            ref={handlePopup}
            data-leaving={moving.leaving || undefined}
            data-arrived={moving.arrived || undefined}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            // The gap to the text is the handle's own padding, so the pointer crossing it stays on the handle.
            className={cn(
              "flex items-center pr-[var(--editor-handle-offset,4px)] font-editor outline-none",
              // Fades in and out by --editor-handle-duration and -easing, at once by default. Moving to
              // another block it fades out where it was, then shows at the new block at once.
              "transition-opacity duration-(--editor-handle-duration) ease-(--editor-handle-easing) data-ending-style:opacity-0 data-starting-style:opacity-0 data-leaving:pointer-events-none data-leaving:opacity-0 data-arrived:transition-none motion-reduce:transition-none",
              className,
            )}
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
                <EditorIcons.plus aria-hidden className={addIcon} />
              </button>
            </EditorTooltip>
            <EditorMenu
              open={handle.menuOpen}
              onOpenChangeComplete={(open: boolean) => {
                // The search field takes focus, from ⌘/ or a click, so typing filters the actions.
                if (open) popup.current?.querySelector<HTMLElement>("[data-slot=block-menu-search]")?.focus();
              }}
              onOpenChange={(open: boolean, details: Menu.Root.ChangeEventDetails) => {
                // The handle is also what drags, so a press opens nothing: the click that ends it does.
                if (open && details.event.type === "mousedown") return;
                focus.onOpenChange(open, details);
                // From the handle the block is selected, as a drag selects it.
                if (open && !handle.openedFromKeyboard) handle.select();
                handle.setMenuOpen(open);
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
                    handle.select();
                    handle.setMenuOpen(true);
                  }}
                >
                  <EditorIcons.gripVertical aria-hidden className={dragIcon} />
                </EditorMenuTrigger>
              </EditorTooltip>
              <EditorMenuContent
                {...handle.partProps}
                aria-label="Block"
                data-menu="block"
                side="left"
                align="start"
                ref={popup}
                className={blockMenuSurface}
                finalFocus={focusAfterClose(focusAfter, focus.finalFocus)}
              >
                {block && (
                  <BlockMenuItems block={block} run={run} kinds={kinds} current={current} submenuProps={handle.partProps} focusAfter={focusAfter} {...menu} />
                )}
              </EditorMenuContent>
            </EditorMenu>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Where the handle shows. When the pointer moves to another block while it shows, and the style
 * fades it (--editor-handle-duration), it fades out where it was (`leaving`) and then shows beside the
 * new block at once (`arrived`, for a frame), so it doesn't slide or blink between blocks.
 */
function useHandleMove(handle: ReturnType<typeof useBlockHandle>, popup: RefObject<HTMLDivElement | null>) {
  const { anchor, block, open, menuOpen } = handle;
  const [shown, setShown] = useState(anchor);
  const [leaving, setLeaving] = useState(false);
  const [arrived, setArrived] = useState(false);
  const from = block?.from ?? null;
  const shownFrom = useRef(from);
  useEffect(() => {
    const el = popup.current;
    const style = el ? getComputedStyle(el) : null;
    const fade = style && style.transitionProperty !== "none" ? Number.parseFloat(style.transitionDuration) * 1000 : 0;
    const moved = shownFrom.current !== null && from !== null && shownFrom.current !== from;
    if (!moved || !open || menuOpen || !(fade > 0)) {
      shownFrom.current = from;
      setShown(anchor);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    const timer = setTimeout(() => {
      shownFrom.current = from;
      setShown(anchor);
      setLeaving(false);
      setArrived(true);
    }, fade);
    return () => clearTimeout(timer);
  }, [anchor, from, open, menuOpen, popup]);
  useEffect(() => {
    if (!arrived) return;
    // Two frames: the new place is painted at full opacity before the fade comes back.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setArrived(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [arrived]);
  return { anchor: shown, leaving, arrived };
}

/** Who last changed a block and when, as the host knows it: authorship lives outside the document. */
export interface LastEdited {
  name: string;
  /** A picture beside the name: an `<img>` or initials. */
  avatar?: ReactNode;
  /** When, as it should read: "Today at 5:03 PM". */
  when: string;
}

/** What a host adds to a block's menu. Every option is optional; an action without one is left out. */
export interface BlockMenuOptions {
  /** More actions in their own group: "Move to", "Ask AI". Close the menu with an `EditorMenuItem`. */
  actions?: (block: BlockRange) => ReactNode;
  /** Who last edited the block, for the menu's footer. */
  lastEdited?: (block: BlockRange) => LastEdited | null;
  /** Comment on the block (⌘⇧M): open the host's thread, say with `addComment` from @editor-components/comments. */
  onComment?: (block: BlockRange) => void;
  /** Suggest edits to the block (⌘⇧⌥X), as the host's review does them. */
  onSuggestEdits?: (block: BlockRange) => void;
  /** The address of a block, from its id (`defineBlockIds`): this page with `#id` by default. */
  linkTo?: (id: string) => string;
  /** The colors Color offers. Default `palette` from color-palette. */
  palette?: Palette;
}

const defaultLink = (id: string) => `${location.origin}${location.pathname}${location.search}#${id}`;

/** The block's id, when the editor gives blocks ids. */
const idOf = (state: EditorState, block: BlockRange) => (state.doc.nodeAt(block.from)?.attrs[BLOCK_ID] as string | null | undefined) ?? null;

/** The range of the top-level block at the selection, for keys that act on it without the menu. */
function blockAtSelection(state: EditorState): BlockRange | null {
  const { $from } = state.selection;
  if ($from.depth < 1) return null;
  return { from: $from.before(1), to: $from.after(1), parent: state.doc, startIndex: $from.index(0), endIndex: $from.index(0) + 1 };
}

/** The range of the node at `pos`, itself rather than the item it stands for (as `blockRangeAt` reads it). */
function nodeRangeAt(state: EditorState, pos: number): BlockRange | null {
  const node = state.doc.nodeAt(pos);
  if (!node) return null;
  const $pos = state.doc.resolve(pos);
  return { from: pos, to: pos + node.nodeSize, parent: $pos.parent, startIndex: $pos.index(), endIndex: $pos.index() + 1 };
}

const copyLink = (state: EditorState, block: BlockRange, linkTo: (id: string) => string) => {
  const id = idOf(state, block);
  if (!id) return false;
  navigator.clipboard?.writeText(linkTo(id)).catch(() => {});
  return true;
};

/**
 * ⌘⌃L copies a link to the block at the cursor, ⌘⇧M and ⌘⇧⌥X comment and suggest when the host does,
 * and a page opened at `#id` scrolls to that block and puts the cursor in it.
 */
function useBlockLinks(options: BlockMenuOptions) {
  const view = useEditorView();
  const latest = useRef(options);
  latest.current = options;
  const keys = useMemo(
    () =>
      defineKeymap({
        "Mod-Ctrl-l": (state) => {
          const block = blockAtSelection(state);
          return !!block && copyLink(state, block, latest.current.linkTo ?? defaultLink);
        },
        "Mod-Shift-m": (state) => {
          const block = blockAtSelection(state);
          if (!block || !latest.current.onComment) return false;
          latest.current.onComment(block);
          return true;
        },
        "Mod-Shift-Alt-x": (state) => {
          const block = blockAtSelection(state);
          if (!block || !latest.current.onSuggestEdits) return false;
          latest.current.onSuggestEdits(block);
          return true;
        },
      }),
    [],
  );
  useExtension(keys);
  useEffect(() => {
    if (!view) return;
    const go = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const found = id ? findBlock(view.state.doc, id) : null;
      if (!found) return;
      const tr = view.state.tr.setSelection(Selection.near(view.state.doc.resolve(found.pos + 1)));
      view.dispatch(tr.scrollIntoView());
      (view.nodeDOM(found.pos) as Element | null)?.scrollIntoView?.({ block: "center" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [view]);
}

/** A field at the top of a menu that filters it as you type. ↓ and ↑ go into the list; Enter runs the first match. */
function MenuSearch({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      data-slot="block-menu-search"
      aria-label={placeholder.replace(/…$/, "")}
      placeholder={placeholder}
      value={value}
      autoComplete="off"
      spellCheck={false}
      onChange={(e) => onChange(e.currentTarget.value)}
      onKeyDown={(e) => {
        const items = [...(e.currentTarget.closest("[role=menu]")?.querySelectorAll<HTMLElement>("[role^=menuitem]:not([aria-disabled=true])") ?? [])];
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          const item = e.key === "ArrowUp" ? items.at(-1) : items[0];
          if (e.key === "Enter") item?.click();
          else item?.focus();
          return;
        }
        // The menu's typeahead would take the letters; Escape and Tab are still the menu's.
        if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation();
      }}
      className="box-border block h-(--editor-language-search-height) w-auto flex-none rounded-[var(--editor-language-search-radius,var(--editor-menu-item-radius))] border-0 bg-[var(--editor-language-search-background,color-mix(in_srgb,var(--editor-menu-highlight)_40%,transparent))] px-(--editor-language-search-padding-x) text-[length:var(--editor-language-search-font-size,var(--editor-menu-font-size))] text-editor-menu-foreground outline-none [margin:var(--editor-block-menu-search-margin,0_0_var(--editor-menu-padding))] placeholder:text-[var(--editor-language-search-placeholder,var(--editor-menu-muted))] focus:shadow-(--editor-language-search-focus-shadow)"
    />
  );
}

const matches = (query: string, ...words: string[]) => !query || words.some((w) => w.toLowerCase().includes(query.trim().toLowerCase()));

/** The caption field after the code block at `pos`. */
const captionField = (view: EditorView | null, pos: number) =>
  (view?.nodeDOM(pos) as HTMLElement | null)?.nextElementSibling?.querySelector<HTMLElement>("[data-slot=code-caption] textarea") ?? null;

/** A menu's `finalFocus`: where its last action asked for focus, or else `fallback`. */
const focusAfterClose = (focusAfter: { current: (() => HTMLElement | null) | null }, fallback: () => HTMLElement | boolean) => (): HTMLElement | boolean => {
  const target = focusAfter.current?.();
  focusAfter.current = null;
  return target ?? fallback();
};

const blockMenuSurface = "w-(--editor-block-menu-width) flex flex-col gap-(--editor-menu-item-spacing)";

interface BlockMenuItemsProps extends BlockMenuOptions {
  block: BlockRange;
  run: (command: Command) => void;
  kinds: Choice[];
  current: { kind: string | null; text: string | null; background: string | null };
  /** Props for each submenu's popup, so the pointer moving onto one keeps the handle. */
  submenuProps?: object;
  /** Where an action wants focus once the menu closes (a new caption), for the menu's `finalFocus`. */
  focusAfter?: { current: (() => HTMLElement | null) | null };
}

/**
 * A block's actions: a search field, a section for its kind (Turn into, Color; for code its caption,
 * Copy code, Wrap code and Language), then Copy link, Duplicate, Move, Delete, the host's comment,
 * suggestion and actions, and a footer with who last edited it and how long it is.
 */
export function BlockMenuItems({
  block,
  run,
  kinds,
  current,
  submenuProps,
  actions,
  lastEdited,
  onComment,
  onSuggestEdits,
  linkTo = defaultLink,
  palette,
  focusAfter,
}: BlockMenuItemsProps) {
  const [query, setQuery] = useState("");
  const recentColors = useRecentColors();
  const view = useEditorView();
  const schema = useEditorState((state) => state.schema);
  const info = useEditorState((state) => {
    const node = state.doc.nodeAt(block.from);
    const text = state.doc.textBetween(block.from, Math.min(block.to, state.doc.content.size), " ", " ");
    return {
      code: !!node?.type.spec.code,
      wrap: !!node?.attrs.wrap,
      caption: (node?.attrs.caption as string | null | undefined) ?? null,
      language: (node?.attrs.language as string | undefined) ?? "",
      id: idOf(state, block),
      words: text.split(/\s+/).filter(Boolean).length,
      characters: text.length,
    };
  }, shallowEqual);
  const edited = lastEdited?.(block) ?? null;
  const show = (...words: string[]) => matches(query, ...words);
  const searching = query.trim() !== "";
  const host = actions?.(block);

  const kindItems = (
    <>
      {kinds.length > 0 && show("Turn into", ...kinds.map((k) => k.label)) && (
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<EditorIcons.turnInto className="size-4" />}>Turn into</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="start" {...submenuProps}>
            <EditorMenuRadioGroup
              value={current.kind}
              onValueChange={(label: string) => {
                const choice = kinds.find((c) => c.label === label);
                if (choice) run(onBlock(block, choice.command, { text: true }));
              }}
            >
              <KindItems block={block} kinds={kinds} />
            </EditorMenuRadioGroup>
          </EditorMenuContent>
        </EditorSubmenu>
      )}
      {info.code ? (
        <>
          {show("Caption") && (
            <EditorMenuItem
              icon={<EditorIcons.caption className="size-4" />}
              shortcut="⌘⌥M"
              onClick={() => {
                if (info.caption === null && focusAfter) focusAfter.current = () => captionField(view, block.from);
                run(setCodeCaption(info.caption === null ? "" : null, block.from));
              }}
            >
              Caption
            </EditorMenuItem>
          )}
          {show("Copy code") && (
            <EditorMenuItem
              icon={<EditorIcons.copy className="size-4" />}
              onClick={() => navigator.clipboard?.writeText(view?.state.doc.nodeAt(block.from)?.textContent ?? "").catch(() => {})}
            >
              Copy code
            </EditorMenuItem>
          )}
          {show("Wrap code") && (
            <EditorMenuCheckboxItem
              indicator="switch"
              icon={<EditorIcons.wrap className="size-4" />}
              checked={info.wrap}
              onCheckedChange={(wrap: boolean) => run(setCodeWrap(wrap, block.from))}
            >
              Wrap code
            </EditorMenuCheckboxItem>
          )}
          {show("Language", languageLabel(info.language)) && <LanguageSubmenu block={block} language={info.language} run={run} submenuProps={submenuProps} />}
        </>
      ) : (
        schema.marks.color &&
        show("Color") && (
          <EditorSubmenu>
            <EditorSubmenuTrigger icon={<EditorIcons.color className="size-4" />}>Color</EditorSubmenuTrigger>
            <EditorMenuContent side="right" align="start" data-menu="color" className="w-[var(--editor-color-menu-width,auto)]" {...submenuProps}>
              <ColorItems
                palette={palette}
                text={current.text}
                background={current.background}
                recent={recentColors}
                onText={(color) => {
                  rememberColor({ kind: "text", color });
                  run(onBlock(block, setColor(color), { text: true }));
                }}
                onBackground={(color) => {
                  rememberColor({ kind: "background", color });
                  run(onBlock(block, setBackground(color), { text: true }));
                }}
              />
            </EditorMenuContent>
          </EditorSubmenu>
        )
      )}
    </>
  );

  return (
    <>
      <MenuSearch placeholder="Search actions…" value={query} onChange={setQuery} />
      {!searching && current.kind && (
        <div data-slot="block-menu-label" className={sectionLabel}>
          {current.kind}
        </div>
      )}
      {kindItems}
      {!searching && <EditorMenuSeparator />}
      {info.id && show("Copy link to block") && (
        <EditorMenuItem icon={<EditorIcons.link className="size-4" />} shortcut="⌘⌃L" onClick={() => view && copyLink(view.state, block, linkTo)}>
          Copy link to block
        </EditorMenuItem>
      )}
      {show("Duplicate") && (
        <EditorMenuItem icon={<EditorIcons.copy className="size-4" />} shortcut="⌘D" onClick={() => run(onBlock(block, duplicateBlock()))}>
          Duplicate
        </EditorMenuItem>
      )}
      {show("Move up") && (
        <EditorMenuItem
          icon={<EditorIcons.moveUp className="size-4" />}
          shortcut="⌘⇧↑"
          disabled={block.startIndex === 0}
          onClick={() => run(onBlock(block, moveBlock(-1)))}
        >
          Move up
        </EditorMenuItem>
      )}
      {show("Move down") && (
        <EditorMenuItem
          icon={<EditorIcons.moveDown className="size-4" />}
          shortcut="⌘⇧↓"
          disabled={block.endIndex >= block.parent.childCount}
          onClick={() => run(onBlock(block, moveBlock(1)))}
        >
          Move down
        </EditorMenuItem>
      )}
      {show("Delete") && (
        <EditorMenuItem icon={<EditorIcons.trash className="size-4" />} shortcut="Del" onClick={() => run(onBlock(block, deleteBlock()))}>
          Delete
        </EditorMenuItem>
      )}
      {(onComment || onSuggestEdits) && !searching && <EditorMenuSeparator />}
      {onComment && show("Comment") && (
        <EditorMenuItem icon={<EditorIcons.comment className="size-4" />} shortcut="⌘⇧M" onClick={() => onComment(block)}>
          Comment
        </EditorMenuItem>
      )}
      {onSuggestEdits && show("Suggest edits") && (
        <EditorMenuItem icon={<EditorIcons.suggest className="size-4" />} shortcut="⌘⇧⌥X" onClick={() => onSuggestEdits(block)}>
          Suggest edits
        </EditorMenuItem>
      )}
      {host && !searching && <EditorMenuSeparator />}
      {host}
      {!searching && (
        <>
          <EditorMenuSeparator />
          <div
            data-slot="block-menu-footer"
            className="flex flex-col p-[var(--editor-block-menu-footer-padding,0.25rem_var(--editor-menu-item-padding-x))] text-(length:--editor-menu-shortcut-size) text-editor-menu-muted leading-4"
          >
            {edited && (
              <>
                <span className="font-(--editor-menu-group-label-weight)">Last edited</span>
                <span className="flex items-center gap-1">
                  {edited.avatar}
                  {edited.name}
                </span>
                <span>{edited.when}</span>
              </>
            )}
            <span>
              {info.words} {info.words === 1 ? "word" : "words"}, {info.characters} {info.characters === 1 ? "character" : "characters"}
            </span>
          </div>
        </>
      )}
    </>
  );
}

const sectionLabel =
  "[padding:var(--editor-menu-group-label-padding,0.375rem_var(--editor-menu-item-padding-x)_0.25rem)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-(--editor-menu-group-label-color,var(--editor-menu-muted))";

/** Language ▸: the languages, filtered as you type, the block's checked. */
function LanguageSubmenu({
  block,
  language,
  run,
  submenuProps,
}: {
  block: BlockRange;
  language: string;
  run: (command: Command) => void;
  submenuProps?: object;
}) {
  const [query, setQuery] = useState("");
  const shown = CODE_LANGUAGES.filter((l) => matches(query, l.label, l.id));
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger icon={<EditorIcons.language className="size-4" />}>Language</EditorSubmenuTrigger>
      <EditorMenuContent side="right" align="start" data-menu="language" className={cn(blockMenuSurface, "max-h-80")} {...submenuProps}>
        <MenuSearch placeholder="Search for a language…" value={query} onChange={setQuery} />
        <EditorMenuRadioGroup value={language} onValueChange={(id: string) => run(setCodeLanguage(id, block.from))}>
          {shown.map((l) => (
            <EditorMenuRadioItem key={l.id} value={l.id} closeOnClick>
              {l.label}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** "Turn into"'s items, each enabled only while its command can run on the block. */
function KindItems({ block, kinds }: { block: BlockRange; kinds: Choice[] }) {
  const runnable = useRunnable(kinds, (state, command) => onBlock(block, command, { text: true })(state));
  return kinds.map((choice) => (
    <EditorMenuRadioItem
      key={choice.label}
      value={choice.label}
      closeOnClick
      disabled={!runnable.includes(choice.label)}
      icon={choice.icon && <choice.icon className="size-4" />}
    >
      {choice.label}
    </EditorMenuRadioItem>
  ));
}

/** The kinds a block can be turned into, and which it is, for a menu on `block`. */
function useBlockKinds(block: BlockRange | null, open: boolean) {
  const schema = useEditorState((state) => state.schema);
  const kinds = useMemo(() => BLOCKS.filter((c) => schema.nodes[c.node]), [schema]);
  const current = useEditorState((state) => {
    if (!block || !open) return { kind: null, text: null, background: null };
    const whole = withBlockSelected(state, block);
    return { kind: currentChoice(whole, kinds)?.label ?? null, text: colorOf(whole), background: backgroundOf(whole) };
  }, shallowEqual);
  return { kinds, current };
}

/**
 * A ⋯ button that opens the menu of the block at `getPos()`: the same actions as the handle's. For a
 * block's own header: a code block's.
 */
export function BlockActionsButton({ getPos, className, ...options }: BlockMenuOptions & { getPos: () => number; className?: string }) {
  const view = useEditorView();
  const [open, setOpen] = useState(false);
  const block = useEditorState(
    (state) => (open ? nodeRangeAt(state, getPos()) : null),
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  );
  const { kinds, current } = useBlockKinds(block, open);
  const popup = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);
  const focus = useMenuFocus();
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  return (
    <EditorMenu
      open={open}
      onOpenChange={(next: boolean, details: Menu.Root.ChangeEventDetails) => {
        focus.onOpenChange(next, details);
        setOpen(next);
      }}
      onOpenChangeComplete={(next: boolean) => {
        if (next) popup.current?.querySelector<HTMLElement>("[data-slot=block-menu-search]")?.focus();
      }}
    >
      <EditorMenuTrigger aria-label="Block actions" className={className} onMouseDown={(e) => e.preventDefault()}>
        <EditorIcons.more aria-hidden className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent
        aria-label="Block"
        data-menu="block"
        align="end"
        ref={popup}
        className={blockMenuSurface}
        finalFocus={focusAfterClose(focusAfter, focus.finalFocus)}
      >
        {block && <BlockMenuItems block={block} run={run} kinds={kinds} current={current} focusAfter={focusAfter} {...options} />}
      </EditorMenuContent>
    </EditorMenu>
  );
}
