"use client";

import { Menu } from "@base-ui/react/menu";
import { blockIdOf, findBlock } from "@editor-components/block-ids";
import { codeBlockAttrsOf, codeLanguages, setCodeCaption, setCodeLanguage, setCodeWrap } from "@editor-components/code-block";
import { defineKeymap, type Filled, isDOMElement, sequence } from "@editor-components/core";
import { type BlockRange, deleteBlock, duplicateBlock, moveBlockDown, moveBlockUp } from "@editor-components/extensions/block-actions";
import { backgroundOf, blockColorOf, colorOf, type Palette, setBackground, setBlockColor, setColor } from "@editor-components/extensions/color";
import { BlockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { keepFocus, shallowEqual, useEditorState, useEditorView, useExtension } from "@editor-components/react";
import { type Command, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { createContext, forwardRef, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { rememberCodeLanguage } from "@/components/ui/code-language-menu";
import { ColorItems, rememberColor, useRecentColors } from "@/components/ui/color-menu";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  type EditorMenuContentProps,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useCloseSubmenu,
  useMenuFilter,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { type BlockChoice, currentChoice, useBlockChoices } from "@/components/ui/block-types";
import { commandOf, useRunnable } from "@/components/ui/formatting-toolbar";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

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

/** The blocks selected as blocks. */
const selectBlocks =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, block)));
    return true;
  };

/** Whether the block at the selection's start takes colors of its own (`defineColor({ blocks })`). */
const takesBlockColor = (state: EditorState) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ("background" in $from.node(depth).attrs) return true;
  return false;
};

/** The cursor in the block, for a command on the block at the cursor: at its start, unless it is there already. */
const cursorIn =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    const { selection } = state;
    if (selection.from < block.from || selection.to > block.to) dispatch?.(state.tr.setSelection(Selection.near(state.doc.resolve(block.from))));
    return true;
  };

/** Whether the block is selected whole: as blocks, or as the node a click on its handle selects. */
const selectedWhole = ({ selection }: EditorState, block: BlockRange) =>
  (isBlockSelection(selection) || selection instanceof NodeSelection) && selection.from === block.from && selection.to === block.to;

/**
 * A command for the selection, run on the whole block. A block selected whole stays so, as blocks,
 * whatever the command does to it (Turn into, Color, Move, Duplicate), as Notion's do. On a cursor or
 * text, one that acts on the text (`text`) runs on all of the block's text; on one block, one that
 * acts on the block runs with the cursor in it, so the cursor someone had there stays.
 */
export const onBlock =
  (block: BlockRange, command: Command, { text = false } = {}): Command =>
  (state, dispatch, view) => {
    if (selectedWhole(state, block)) {
      const run = text ? keepBlockSelection(command) : command;
      return isBlockSelection(state.selection) ? run(state, dispatch, view) : sequence(selectBlocks(block), run)(state, dispatch, view);
    }
    const one = block.endIndex - block.startIndex === 1;
    return sequence(text || !one ? selectText(block) : cursorIn(block), command)(state, dispatch, view);
  };

/** What a block's menu is for, from the menu around it: `BlockHandle.Menu` or `BlockActionsButton`. */
export interface BlockMenuState {
  /** The blocks the menu acts on. */
  block: BlockRange | null;
  open: boolean;
  /** What was typed in the menu's search field. */
  query: string;
  /** Props for each submenu's popup, so the pointer moving onto one keeps the handle. */
  submenuProps?: object | undefined;
  /** Where an action wants focus once the menu closes (a new caption), for the menu's `finalFocus`. */
  focusAfter: { current: (() => HTMLElement | null) | null };
}

const BlockMenuContext = createContext<BlockMenuState | null>(null);

/** The block the menu around it is for, and its search: for items of your own in `BlockHandle.MenuContent`. */
export function useBlockMenu(): BlockMenuState {
  const value = useContext(BlockMenuContext);
  if (!value) throw new Error("useBlockMenu() must be inside a block's menu: BlockHandle.Menu or BlockActionsButton.");
  return value;
}

/**
 * A block's menu's state, for a menu of `EditorMenu`: spread `filter.provider` on `Menu.FilterProvider`,
 * `filter.root` on `EditorMenu`, call `focus.onOpenChange` from its `onOpenChange`, and give
 * `provider` to `BlockMenuContext` around the menu's content (`BlockMenuContent`).
 */
export function useBlockMenuState({ block, open, submenuProps }: { block: BlockRange | null; open: boolean; submenuProps?: object | undefined }) {
  const focus = useMenuFocus();
  const filter = useMenuFilter();
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);
  const { query } = filter;
  const state = useMemo((): BlockMenuState => ({ block, open, query, submenuProps, focusAfter }), [block, open, query, submenuProps]);
  return { focus, filter, state };
}

/** Gives a block's menu content what it is for: `useBlockMenuState`'s `state`. */
export const BlockMenuProvider = BlockMenuContext.Provider;

const icon = "size-(--editor-block-menu-icon-size)";
const blockMenuSurface = "w-(--editor-block-menu-width) flex flex-col gap-(--editor-menu-item-spacing)";
const blockMenuList = "flex flex-col gap-(--editor-menu-item-spacing) outline-none";

/** A menu's `finalFocus`: where its last action asked for focus, or else `fallback`. */
const focusAfterClose = (focusAfter: { current: (() => HTMLElement | null) | null }, fallback: () => HTMLElement | boolean) => (): HTMLElement | boolean => {
  const target = focusAfter.current?.();
  focusAfter.current = null;
  return target ?? fallback();
};

/**
 * A block's menu's popup, `aria-label="Block"` and `data-menu="block"`, as wide as
 * --editor-block-menu-width, filtered by its search field. Focus goes back to the text after an
 * action, or where the action asked. Inside `BlockHandle.Menu` or `BlockActionsButton`; give it
 * `filter.popup` and the menu's `focus` from `useBlockMenuState`.
 */
export const BlockMenuContent = forwardRef<
  HTMLDivElement,
  EditorMenuContentProps & { focus: ReturnType<typeof useMenuFocus>; filter: ReturnType<typeof useMenuFilter> }
>(function BlockMenuContent({ focus, filter, className, ...props }, ref) {
  const { focusAfter } = useBlockMenu();
  return (
    <EditorMenuContent
      ref={ref}
      aria-label="Block"
      data-menu="block"
      {...props}
      {...filter.popup}
      className={cn(blockMenuSurface, className)}
      finalFocus={focusAfterClose(focusAfter, focus.finalFocus)}
    />
  );
});

/** Who last changed a block and when, as the host knows it: authorship lives outside the document. */
export interface LastEdited {
  /** Who: a person's or an agent's name. */
  name: string;
  /** A picture beside the name: an `<img>` or initials. */
  avatar?: ReactNode | undefined;
  /** When, as it should read: "Today at 5:03 PM". */
  when: string;
}

/** What ⌘⌃L, ⌘⇧M and ⌘⇧⌥X do: the block's address, and the host's comment and suggestion. */
export interface BlockMenuKeysOptions {
  /** The address of a block, from its id (`defineBlockIds`): this page with `#id` by default. */
  linkTo?: ((id: string) => string) | undefined;
  /** Comment on the block (⌘⇧M): open the host's thread, say with `addComment` from @editor-components/comments. */
  onComment?: ((block: BlockRange, view: EditorView) => void) | undefined;
  /** Suggest edits to the block (⌘⇧⌥X), as the host's review does them. */
  onSuggestEdits?: ((block: BlockRange) => void) | undefined;
}

/** What a host adds to a block's menu. Every option is optional; an action without one is left out. */
export interface BlockMenuItemsProps extends BlockMenuKeysOptions {
  /** Who last edited the block, for the menu's footer. */
  lastEdited?: ((block: BlockRange) => LastEdited | null) | undefined;
  /** The colors Color offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Rows for Move up and Move down, which ⌘⇧↑ and ⌘⇧↓ do anyway. Default true. */
  moveRows?: boolean | undefined;
  /** More actions in their own group: "Move to", "Ask AI". `EditorMenuItem`s; `useBlockMenu().block` is the block. */
  children?: ReactNode | undefined;
}

const defaultLink = (id: string) => `${location.origin}${location.pathname}${location.search}#${id}`;

/** The block's id, when the editor gives blocks ids. */
const idOf = (state: EditorState, block: BlockRange) => {
  const node = state.doc.nodeAt(block.from);
  return node && blockIdOf(node);
};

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
 * The block menu's keys, without the menu: ⌘⌃L copies a link to the block at the cursor, ⌘⇧M and
 * ⌘⇧⌥X comment and suggest when the host does, and a page opened at `#id` scrolls to that block and
 * puts the cursor in it. `BlockHandle` binds them; call it beside a handle of your own.
 */
export function useBlockMenuKeys(options: BlockMenuKeysOptions = {}) {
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
        // Text selected is commented on as it is, by the toolbar's Comment.
        "Mod-Shift-m": (state, _, view) => {
          if (!state.selection.empty && !isBlockSelection(state.selection)) return false;
          const block = blockAtSelection(state);
          if (!block || !view || !latest.current.onComment) return false;
          latest.current.onComment(block, view);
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
      const found = id ? findBlock(view.state, id) : null;
      if (!found) return;
      const tr = view.state.tr.setSelection(Selection.near(view.state.doc.resolve(found.pos + 1)));
      view.dispatch(tr.scrollIntoView());
      const dom = view.nodeDOM(found.pos);
      if (isDOMElement(dom)) dom.scrollIntoView({ block: "center" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [view]);
}

/**
 * The field at the top of a menu that filters it as you type (Base UI's `Menu.Input`). It keeps focus:
 * the arrows move the highlight, Enter picks it, → opens its submenu and Escape closes it,
 * or first a submenu the pointer opened.
 */
export function MenuSearch({ placeholder }: { placeholder: string }) {
  const closeSubmenu = useCloseSubmenu();
  return (
    <Menu.Input
      data-slot="block-menu-search"
      onKeyDown={(event) => {
        if (event.key === "Escape" && closeSubmenu()) {
          event.preventBaseUIHandler();
          event.stopPropagation();
        }
      }}
      aria-label={placeholder.replace(/…$/, "")}
      placeholder={placeholder}
      autoComplete="off"
      spellCheck={false}
      className="box-border block h-(--editor-language-search-height) [@container_style(--editor-language-search:hidden)]:absolute [@container_style(--editor-language-search:hidden)]:m-0 [@container_style(--editor-language-search:hidden)]:size-px [@container_style(--editor-language-search:hidden)]:overflow-hidden [@container_style(--editor-language-search:hidden)]:[clip-path:inset(50%)] w-auto flex-none rounded-[var(--editor-language-search-radius,var(--editor-menu-item-radius))] border-0 bg-[var(--editor-language-search-background,color-mix(in_srgb,var(--editor-menu-highlight)_40%,transparent))] px-(--editor-language-search-padding-x) text-[length:var(--editor-language-search-font-size,var(--editor-menu-font-size))] text-editor-menu-foreground outline-none [margin:var(--editor-block-menu-search-margin,0_0_var(--editor-menu-padding-block))] placeholder:text-[var(--editor-language-search-placeholder,var(--editor-menu-muted))] focus:shadow-(--editor-language-search-focus-shadow)"
    />
  );
}

/** The code in a block: the block itself, or the code of a captioned one's figure. */
const codeOf = (node: Node | null | undefined) => (node?.type.name === "code_figure" ? node.firstChild : node);

/**
 * A block's actions, in `BlockHandle.MenuContent` or `BlockActionsButton`: a search field, a section
 * for its kind (Turn into, Color; for code its caption, Copy code, Wrap code and Language), then Copy
 * link, Duplicate, Move, Delete, the host's comment, suggestion and own actions (`children`), and a
 * footer with who last edited it and how long it is. While searching, the kinds Turn into offers and
 * the colors are rows of their own. Needs `defineBlockActions` and `defineColor`, as `defineBasicExtension` has;
 * Copy link needs `defineBlockIds`.
 */
export function BlockMenuItems(props: BlockMenuItemsProps) {
  const { block } = useBlockMenu();
  return block && <Items block={block} {...props} />;
}

function Items({
  block,
  children,
  lastEdited,
  onComment,
  onSuggestEdits,
  linkTo = defaultLink,
  palette,
  moveRows = true,
}: BlockMenuItemsProps & { block: BlockRange }) {
  const { open, query } = useBlockMenu();
  const { kinds, current } = useBlockKinds(block, open);
  const info = useBlockInfo(block);
  const searching = query.trim() !== "";
  return (
    <>
      <MenuSearch placeholder="Search actions…" />
      <Menu.List aria-label="Block" className={blockMenuList}>
        {!searching && current.label && (
          <div data-slot="block-menu-label" className={sectionLabel}>
            {current.label}
          </div>
        )}
        {kinds.length > 0 && <TurnIntoSubmenu block={block} kinds={kinds} current={current} />}
        {info.code ? <CodeItems block={block} info={info} /> : <ColorSubmenu block={block} current={current} palette={palette} />}
        {!searching && <EditorMenuSeparator />}
        <BlockActions block={block} linked={!!info.id} linkTo={linkTo} moveRows={moveRows} />
        {(onComment || onSuggestEdits) && !searching && <EditorMenuSeparator />}
        <ReviewItems block={block} onComment={onComment} onSuggestEdits={onSuggestEdits} />
        {children && !searching && <EditorMenuSeparator />}
        {children}
        {!searching && (
          <>
            <EditorMenuSeparator />
            <BlockInfo edited={lastEdited?.(block) ?? null} words={info.words} characters={info.characters} />
          </>
        )}
      </Menu.List>
    </>
  );
}

/** Runs a row's command on the editor's current state. */
function useRun() {
  const view = useEditorView();
  return (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
}

/** What the menu says of its block: whether it is code (and its settings), its link id, and its length. */
function useBlockInfo(block: BlockRange) {
  return useEditorState((state) => {
    // A code block with a caption is in a figure, which is the block.
    const top = state.doc.nodeAt(block.from);
    const node = codeOf(top);
    const text = state.doc.textBetween(block.from, Math.min(block.to, state.doc.content.size), " ", " ");
    const attrs = node?.type.name === "code_block" ? codeBlockAttrsOf(node) : null;
    return {
      code: !!node?.type.spec.code,
      wrap: attrs?.wrap ?? false,
      captioned: top?.type.name === "code_figure",
      language: attrs?.language ?? "",
      id: idOf(state, block),
      words: text.split(/\s+/).filter(Boolean).length,
      characters: text.length,
    };
  }, shallowEqual);
}

type BlockInfoState = ReturnType<typeof useBlockInfo>;
type BlockKinds = ReturnType<typeof useBlockKinds>;

/** Turn into ▸, or while searching the kinds as rows of their own. */
function TurnIntoSubmenu({ block, kinds, current }: { block: BlockRange } & BlockKinds) {
  const { query, submenuProps } = useBlockMenu();
  const [row, setRow] = useState<HTMLElement | null>(null);
  const run = useRun();
  const items = (
    <EditorMenuRadioGroup
      value={current.kind}
      onValueChange={(id: string) => {
        const command = commandOf(kinds.find((c) => c.type.id === id));
        if (command) run(onBlock(block, command, { text: true }));
      }}
    >
      <KindItems block={block} kinds={kinds} current={current.kind} />
    </EditorMenuRadioGroup>
  );
  if (query.trim() !== "") return items;
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger ref={setRow} icon={<EditorIcons.turnInto className={icon} />}>
        Turn into
      </EditorSubmenuTrigger>
      {/* Its long list starts level with the menu's top, as Notion's does, rather than at its row,
          and moves up to stay on screen rather than hanging from the menu's foot. */}
      <EditorMenuContent
        side="right"
        align="start"
        anchor={row?.closest<HTMLElement>("[role=menu]") ?? row}
        collisionAvoidance={{ side: "flip", align: "shift" }}
        data-menu="turn-into"
        className="max-h-[min(var(--available-height),var(--editor-turn-into-menu-max-height,var(--available-height)))] w-[var(--editor-turn-into-menu-width,auto)]"
        {...submenuProps}
      >
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** Color ▸, or while searching the colors as rows of their own, "Brown text" and "Brown background", as Notion's are. */
function ColorSubmenu({ block, current, palette }: { block: BlockRange; current: BlockKinds["current"]; palette?: Palette | undefined }) {
  const { query, submenuProps } = useBlockMenu();
  const schema = useEditorState((state) => state.schema);
  const recentColors = useRecentColors();
  const run = useRun();
  const searching = query.trim() !== "";
  if (!schema.marks.color) return null;
  const items = (
    <ColorItems
      palette={palette}
      text={current.text}
      background={current.background}
      recent={searching ? undefined : recentColors}
      onText={(color) => {
        rememberColor({ kind: "text", color });
        run(current.whole ? sequence(selectBlocks(block), setBlockColor({ color })) : onBlock(block, setColor(color), { text: true }));
      }}
      onBackground={(color) => {
        rememberColor({ kind: "background", color });
        run(current.whole ? sequence(selectBlocks(block), setBlockColor({ background: color })) : onBlock(block, setBackground(color), { text: true }));
      }}
    />
  );
  if (searching) return items;
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger icon={<EditorIcons.color className={icon} />}>Color</EditorSubmenuTrigger>
      <EditorMenuContent side="right" align="start" data-menu="color" className="w-[var(--editor-color-menu-width,auto)]" {...submenuProps}>
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** A code block's rows: Caption, Copy code, Wrap code and Language ▸. */
function CodeItems({ block, info }: { block: BlockRange; info: BlockInfoState }) {
  const { submenuProps, focusAfter } = useBlockMenu();
  const view = useEditorView();
  const figures = useEditorState((state) => !!state.schema.nodes.code_figure);
  const run = useRun();
  return (
    <>
      {figures && (
        <EditorMenuItem
          icon={<EditorIcons.caption className={icon} />}
          shortcut="⌘⌥M"
          onClick={() => {
            // A new caption takes the cursor, so the text takes focus back.
            if (!info.captioned) focusAfter.current = () => view?.dom ?? null;
            run(setCodeCaption(info.captioned ? null : "", block.from));
          }}
        >
          Caption
        </EditorMenuItem>
      )}
      <EditorMenuItem
        icon={<EditorIcons.copy className={icon} />}
        onClick={() => navigator.clipboard?.writeText(codeOf(view?.state.doc.nodeAt(block.from))?.textContent ?? "").catch(() => {})}
      >
        Copy code
      </EditorMenuItem>
      <EditorMenuCheckboxItem
        indicator="switch"
        icon={<EditorIcons.wrap className={icon} />}
        checked={info.wrap}
        onCheckedChange={(wrap: boolean) => run(setCodeWrap(wrap, block.from))}
      >
        Wrap code
      </EditorMenuCheckboxItem>
      <LanguageSubmenu block={block} language={info.language} run={run} submenuProps={submenuProps} />
    </>
  );
}

/** Copy link (for a block with an id), Duplicate, Move up and down, and Delete. */
function BlockActions({ block, linked, linkTo, moveRows }: { block: BlockRange; linked: boolean } & Filled<Pick<BlockMenuItemsProps, "linkTo" | "moveRows">>) {
  const view = useEditorView();
  const run = useRun();
  return (
    <>
      {linked && (
        <EditorMenuItem icon={<EditorIcons.link className={icon} />} shortcut="⌘⌃L" onClick={() => view && copyLink(view.state, block, linkTo)}>
          Copy link to block
        </EditorMenuItem>
      )}
      <EditorMenuItem icon={<EditorIcons.copy className={icon} />} shortcut="⌘D" onClick={() => run(onBlock(block, duplicateBlock))}>
        Duplicate
      </EditorMenuItem>
      {moveRows && (
        <>
          <EditorMenuItem
            icon={<EditorIcons.moveUp className={icon} />}
            shortcut="⌘⇧↑"
            disabled={block.startIndex === 0}
            onClick={() => run(onBlock(block, moveBlockUp))}
          >
            Move up
          </EditorMenuItem>
          <EditorMenuItem
            icon={<EditorIcons.moveDown className={icon} />}
            shortcut="⌘⇧↓"
            disabled={block.endIndex >= block.parent.childCount}
            onClick={() => run(onBlock(block, moveBlockDown))}
          >
            Move down
          </EditorMenuItem>
        </>
      )}
      <EditorMenuItem icon={<EditorIcons.trash className={icon} />} shortcut="Del" onClick={() => run(onBlock(block, deleteBlock))}>
        Delete
      </EditorMenuItem>
    </>
  );
}

/** The host's Comment and Suggest edits. */
function ReviewItems({ block, onComment, onSuggestEdits }: { block: BlockRange } & Pick<BlockMenuItemsProps, "onComment" | "onSuggestEdits">) {
  const view = useEditorView();
  return (
    <>
      {onComment && (
        <EditorMenuItem icon={<EditorIcons.comment className={icon} />} shortcut="⌘⇧M" onClick={() => view && onComment(block, view)}>
          Comment
        </EditorMenuItem>
      )}
      {onSuggestEdits && (
        <EditorMenuItem icon={<EditorIcons.suggest className={icon} />} shortcut="⌘⇧⌥X" onClick={() => onSuggestEdits(block)}>
          Suggest edits
        </EditorMenuItem>
      )}
    </>
  );
}

/** The footer: who last edited the block and when, and how long it is. */
function BlockInfo({ edited, words, characters }: { edited: LastEdited | null; words: number; characters: number }) {
  return (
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
        {words} {words === 1 ? "word" : "words"}, {characters} {characters === 1 ? "character" : "characters"}
      </span>
    </div>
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
  submenuProps?: object | undefined;
}) {
  const filter = useMenuFilter();
  return (
    <Menu.FilterProvider {...filter.provider}>
      <EditorSubmenu {...filter.root}>
        <EditorSubmenuTrigger icon={<EditorIcons.language className={icon} />}>Language</EditorSubmenuTrigger>
        <EditorMenuContent side="right" align="start" data-menu="language" className={cn(blockMenuSurface, "max-h-80")} {...filter.popup} {...submenuProps}>
          <MenuSearch placeholder="Search for a language…" />
          <Menu.List aria-label="Language" className={blockMenuList}>
            <EditorMenuRadioGroup
              value={language}
              onValueChange={(id: string) => {
                rememberCodeLanguage(id);
                run(setCodeLanguage(id, block.from));
              }}
            >
              {codeLanguages.map((l) => (
                <EditorMenuRadioItem key={l.id} value={l.id} closeOnClick>
                  {l.label}
                </EditorMenuRadioItem>
              ))}
            </EditorMenuRadioGroup>
          </Menu.List>
        </EditorMenuContent>
      </EditorSubmenu>
    </Menu.FilterProvider>
  );
}

/** "Turn into"'s items, each enabled while its command can run on the block or it is the `current` kind. */
function KindItems({ block, kinds, current }: { block: BlockRange; kinds: BlockChoice[]; current: string | null }) {
  const runnable = useRunnable(kinds, (state, command) => onBlock(block, command, { text: true })(state));
  return kinds.map((choice) => (
    <EditorMenuRadioItem
      key={choice.type.id}
      value={choice.type.id}
      closeOnClick
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className={icon} />}
    >
      {choice.label}
    </EditorMenuRadioItem>
  ));
}

/** The kinds a block can be turned into, and which it is, for a menu on `block`. */
function useBlockKinds(block: BlockRange, open: boolean) {
  const kinds = useBlockChoices();
  const current = useEditorState((state) => {
    if (!open) return { kind: null, label: null, text: null, background: null, whole: false };
    const selected = withBlockSelected(state, block);
    const choice = currentChoice(selected, kinds);
    // A block that takes colors is colored whole, as Notion's are; one that doesn't, through its text.
    const whole = takesBlockColor(selected);
    const colors = whole ? blockColorOf(selected) : { color: colorOf(selected), background: backgroundOf(selected) };
    return { kind: choice?.type.id ?? null, label: choice?.label ?? null, text: colors.color, background: colors.background, whole };
  }, shallowEqual);
  return { kinds, current };
}

/**
 * A ⋯ button that opens the menu of the block at `getPos()`: `children`, the same actions as the
 * handle's (`BlockMenuItems`) by default. For a block's own header: a code block's.
 */
export function BlockActionsButton({
  getPos,
  className,
  children = <BlockMenuItems />,
}: {
  /** The block's position, as a node view's `getPos` gives it. */
  getPos: () => number;
  /** Classes for the ⋯ button. */
  className?: string | undefined;
  /** The menu's items. Default `<BlockMenuItems />`. */
  children?: ReactNode | undefined;
}) {
  const [open, setOpen] = useState(false);
  const block = useEditorState(
    (state) => (open ? nodeRangeAt(state, getPos()) : null),
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  );
  const { focus, filter, state } = useBlockMenuState({ block, open });
  return (
    <Menu.FilterProvider {...filter.provider}>
      <EditorMenu
        {...filter.root}
        open={open}
        onOpenChange={(next: boolean, details: Menu.Root.ChangeEventDetails) => {
          focus.onOpenChange(next, details);
          setOpen(next);
        }}
      >
        <EditorMenuTrigger aria-label="Block actions" className={className} onMouseDown={keepFocus()}>
          <EditorIcons.more aria-hidden className="size-4" />
        </EditorMenuTrigger>
        <BlockMenuProvider value={state}>
          <BlockMenuContent focus={focus} filter={filter} align="end">
            {children}
          </BlockMenuContent>
        </BlockMenuProvider>
      </EditorMenu>
    </Menu.FilterProvider>
  );
}
