// notion's copy of registry/block-menu-sections.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { codeBlock } from "@editor-components/code-block";
import { Command, StateEffect, modeOf, mode, Prec, union } from "@editor-components/core";
import { addTransactionListener } from "@editor-components/core/binding";
import { type BlockRange, blockActions } from "@editor-components/extensions/block-actions";
import { type Palette, color } from "@editor-components/extensions/color";
import { useEditorState, useEditorView, usePhrase, useExtension } from "@editor-components/react";
import { useLatest, shallowEqual } from "@editor-components/react/utils";
import type { Slice, Node } from "prosemirror-model";
import { type ComponentProps, type ReactNode, useEffect, useState, createContext, useContext, useMemo, useRef } from "react";
import { type BlockChoice, commandOf, useRunnable, currentChoice, useBlockChoices } from "@/components/ui/block-types";
import { rememberCodeLanguage } from "@/registry/styles/notion/code-language-menu";
import { ColorItems } from "@/registry/styles/notion/color-menu";
import {
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useCloseSubmenu,
  useMenuFilter,
} from "@/registry/styles/notion/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";
import { blockIds } from "@editor-components/block-ids";
import { BlockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** An element, in this window or another's, where `instanceof` would miss it. */
const isElement = (node: globalThis.Node | null): node is Element => node?.nodeType === 1;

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
export const selectBlocks =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, block)));
    return true;
  };

/** Whether the block at the selection's start takes colors of its own (`color({ types })`). */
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
 * whatever the command does to it (Turn into, Color, Move, Duplicate). On a cursor or
 * text, one that acts on the text (`text`) runs on all of the block's text; on one block, one that
 * acts on the block runs with the cursor in it, so the cursor someone had there stays.
 */
export const onBlock =
  (block: BlockRange, command: Command, { text = false } = {}): Command =>
  (state, dispatch, view) => {
    if (selectedWhole(state, block)) {
      const run = text ? keepBlockSelection(command) : command;
      return isBlockSelection(state.selection) ? run(state, dispatch, view) : Command.sequence(selectBlocks(block), run)(state, dispatch, view);
    }
    const one = block.endIndex - block.startIndex === 1;
    return Command.sequence(text || !one ? selectText(block) : cursorIn(block), command)(state, dispatch, view);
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
 * A block's menu's state, for a menu of `EditorMenu`: spread `filter.provider` on `Menu.FilterProvider`
 * and `filter.root` on `EditorMenu`, and give `state` to `BlockMenuProvider` around the menu's
 * content (`BlockMenuContent`).
 */
export function useBlockMenuState({ block, open, submenuProps }: { block: BlockRange | null; open: boolean; submenuProps?: object | undefined }) {
  const filter = useMenuFilter();
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);
  const { query } = filter;
  const state = useMemo((): BlockMenuState => ({ block, open, query, submenuProps, focusAfter }), [block, open, query, submenuProps]);
  return { filter, state };
}

/** Gives a block's menu content what it is for: `useBlockMenuState`'s `state`. */
export const BlockMenuProvider = BlockMenuContext.Provider;

/**
 * Base UI's `Menu.FilterProvider` around a block's menu whose items have a search field (`MenuSearch`):
 * a menu of items with none, such as `CodeBlockMenuItems`, leaves `search` false and is a plain menu.
 */
export function BlockMenuFilter({ search, children, ...props }: ComponentProps<typeof MenuPrimitive.FilterProvider> & { search: boolean }) {
  return search ? <MenuPrimitive.FilterProvider {...props}>{children}</MenuPrimitive.FilterProvider> : children;
}

/** What ⌘⌃L, ⌘⇧M and ⌘⇧⌥X do: the block's address, the host's comment, and whether to suggest. */
export interface BlockMenuKeysOptions {
  /** The address of a block, from its id (`blockIds`): this page with `#id` by default. */
  linkTo?: ((id: string) => string) | undefined;
  /** Comment on the block (⌘⇧M): open the host's thread, say with `comments.add` from @editor-components/comments. */
  onComment?: ((block: BlockRange, view: EditorView) => void) | undefined;
  /**
   * Offer Suggest edits (⌘⇧⌥X), which switches the editor between editing and suggesting: for an
   * editor with `mode` and `suggestions`. Default false.
   */
  suggestEdits?: boolean | undefined;
}

/** Whether the editor can switch between editing and suggesting: it records suggestions, and is in one of the two. */
export const canSuggest = (state: EditorState) => !!state.schema.marks.insertion && (modeOf(state) === "edit" || modeOf(state) === "suggest");

/** Switches the editor from editing to suggesting, or back. */
export const toggleSuggesting: Command = (state, dispatch) => canSuggest(state) && mode.set(modeOf(state) === "suggest" ? "edit" : "suggest")(state, dispatch);

const defaultLink = (id: string) => `${location.origin}${location.pathname}${location.search}#${id}`;

/** The block's id, when the editor gives blocks ids. */
const idOf = (state: EditorState, block: BlockRange) => {
  const node = state.doc.nodeAt(block.from);
  return node && blockIds.idOf(node);
};

/** The range of the top-level block at the selection, for keys that act on it without the menu. */
function blockAtSelection(state: EditorState): BlockRange | null {
  const { $from } = state.selection;
  if ($from.depth < 1) return null;
  return { from: $from.before(1), to: $from.after(1), parent: state.doc, startIndex: $from.index(0), endIndex: $from.index(0) + 1 };
}

/** The range of the node at `pos`, itself rather than the item it stands for (as `blockActions.rangeAt` reads it). */
export function nodeRangeAt(state: EditorState, pos: number): BlockRange | null {
  const node = state.doc.nodeAt(pos);
  if (!node) return null;
  const $pos = state.doc.resolve(pos);
  return { from: pos, to: pos + node.nodeSize, parent: $pos.parent, startIndex: $pos.index(), endIndex: $pos.index() + 1 };
}

/** Copies the address of the block, from its id, to the clipboard: false when it has none. */
export const copyLink = (state: EditorState, block: BlockRange, linkTo: (id: string) => string = defaultLink) => {
  const id = idOf(state, block);
  if (!id) return false;
  navigator.clipboard?.writeText(linkTo(id)).catch(() => {});
  return true;
};

/** Copy a link to the block at the cursor: ⌘⌃L. The menu's keys (`useBlockMenuKeys`) say what it does. */
export const copyBlockLink = Command.define({ name: "copyBlockLink", keys: ["Mod-Ctrl-l"], prec: Prec.default });

/** Comment on the block at the cursor, when the host takes comments: ⌘⇧M. */
export const commentOnBlock = Command.define({ name: "commentOnBlock", keys: ["Mod-Shift-m"], prec: Prec.default });

/** Switch to suggesting and back, where the host lets it (`suggestEdits`): ⌘⇧⌥X. */
export const toggleSuggestEdits = Command.define({ name: "toggleSuggestEdits", keys: ["Mod-Shift-Alt-x"], prec: Prec.default });

/**
 * The block menu's keys, without the menu: ⌘⌃L copies a link to the block at the cursor, ⌘⇧M
 * comments when the host does, ⌘⇧⌥X switches to suggesting and back with `suggestEdits`, and a page
 * opened at `#id` scrolls to that block and puts the cursor in it. Each key is a named command
 * (`copyBlockLink.keys([])` takes it off). `BlockHandle` binds them; call it beside a handle of your own.
 */
export function useBlockMenuKeys(options: BlockMenuKeysOptions = {}) {
  const view = useEditorView();
  const latest = useLatest(options);
  const keys = useMemo(
    () =>
      union(
        copyBlockLink.keyBinding,
        commentOnBlock.keyBinding,
        toggleSuggestEdits.keyBinding,
        copyBlockLink.handler.of((state) => {
          const block = blockAtSelection(state);
          return !!block && copyLink(state, block, latest.current.linkTo ?? defaultLink);
        }),
        // Text selected is commented on as it is, by the toolbar's Comment.
        commentOnBlock.handler.of((state, _, view) => {
          if (!state.selection.empty && !isBlockSelection(state.selection)) return false;
          const block = blockAtSelection(state);
          if (!block || !view || !latest.current.onComment) return false;
          latest.current.onComment(block, view);
          return true;
        }),
        toggleSuggestEdits.handler.of((state, dispatch) => !!latest.current.suggestEdits && toggleSuggesting(state, dispatch)),
      ),
    [],
  );
  useExtension(keys);
  useEffect(() => {
    if (!view) return;
    const go = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const found = id ? blockIds.blockOf(view.state, id) : null;
      if (!found) return;
      const tr = view.state.tr.setSelection(Selection.near(view.state.doc.resolve(found.pos + 1)));
      view.dispatch(tr.scrollIntoView());
      const dom = view.nodeDOM(found.pos);
      if (isElement(dom)) dom.scrollIntoView({ block: "center" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [view]);
}

/** The code in a block: the block itself, or the code of a captioned one's figure. */
export const codeOf = (node: Node | null | undefined) => (node?.type.name === "code_figure" ? node.firstChild : node);

/** What the menu says of its block: whether it is code (and its settings), its link id, and its length. */
export function useBlockInfo(block: BlockRange) {
  return useEditorState((state) => {
    // A code block with a caption is in a figure, which is the block.
    const top = state.doc.nodeAt(block.from);
    const node = codeOf(top);
    const text = state.doc.textBetween(block.from, Math.min(block.to, state.doc.content.size), " ", " ");
    const attrs = node?.type.name === "code_block" ? codeBlock.attrsOf(node) : null;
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

/** The kinds a block can be turned into, and which it is, for a menu on `block`. */
export function useBlockKinds(block: BlockRange, open: boolean) {
  const kinds = useBlockChoices();
  const current = useEditorState((state) => {
    if (!open) return { kind: null, label: null, text: null, background: null, whole: false };
    const selected = withBlockSelected(state, block);
    const choice = currentChoice(selected, kinds);
    // A block that takes colors is colored whole; one that doesn't, through its text.
    const whole = takesBlockColor(selected);
    const colors = whole ? color.blockOf(selected) : { color: color.textColorOf(selected), background: color.backgroundOf(selected) };
    return { kind: choice?.type.id ?? null, label: choice?.label ?? null, text: colors.color, background: colors.background, whole };
  }, shallowEqual);
  return { kinds, current };
}

/*
 * The sections of a block's menu: Turn into, Color, the block's actions, review, a code
 * block's rows and Move to, with the menu's own search field and footer.
 */

/** A row's icon, 16px square. */
export const rowIcon = "size-4 w-5 h-5 cn-block-menu-sections-row-icon";
/** A block menu's popup and its submenus': as wide as its rows, which touch. */
export const blockMenuSurface = "flex flex-col gap-px w-66.25 cn-block-menu-sections-surface";
/** A block menu's list of rows, under its search field. */
export const blockMenuList = "flex flex-col outline-none gap-px cn-block-menu-sections-list";

/**
 * The field at the top of a menu that filters it as you type (Base UI's `Menu.Input`). It keeps focus:
 * the arrows move the highlight, Enter picks it, → opens its submenu and Escape closes it,
 * or first a submenu the pointer opened.
 */
export function MenuSearch({ placeholder, className, onKeyDown, ...props }: MenuPrimitive.Input.Props & { placeholder: string }) {
  const closeSubmenu = useCloseSubmenu();
  return (
    <MenuPrimitive.Input
      data-slot="block-menu-search"
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key === "Escape" && closeSubmenu()) {
          event.preventBaseUIHandler();
          event.stopPropagation();
        }
      }}
      aria-label={placeholder.replace(/…$/, "")}
      placeholder={placeholder}
      autoComplete="off"
      spellCheck={false}
      {...props}
      className={cn(
        "box-border block h-7 w-auto flex-none border-0 text-sm text-popover-foreground outline-none [margin:0_0_0.25rem] focus:shadow-none m-[8px_8px_9px] rounded-[6px] bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] px-1.5 placeholder:text-[color:light-dark(color-mix(in_srgb,_currentColor_66%,_transparent),_color-mix(in_srgb,_currentColor_53%,_transparent))] focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
        className,
      )}
    />
  );
}

/** Runs a row's command on the editor's current state. */
export function useRun() {
  const view = useEditorView();
  return (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
}

/** Who last changed a block and when, as the host knows it: authorship lives outside the document. */
export interface LastEdited {
  /** Who: a person's or an agent's name. */
  name: string;
  /** A picture beside the name: an `<img>` or initials. */
  avatar?: ReactNode | undefined;
  /** When, as it should read: "Today at 5:03 PM". */
  when: string;
}

/** A block menu's footer: who last edited the block and when, and how long it is. */
export function BlockMenuFooter({
  edited,
  words,
  characters,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  /** Who last edited the block and when; nothing shows for it while null. */
  edited: LastEdited | null;
  /** The block's length in words. */
  words: number;
  /** The block's length in characters. */
  characters: number;
}) {
  const say = usePhrase();
  return (
    <div data-slot="block-menu-footer" className={cn("flex flex-col text-xs leading-4 text-[light-dark(#716f6b,_#999793)] p-2", className)} {...props}>
      {edited && (
        <>
          <span className="cn-block-menu-sections-footer font-medium">{say("Last edited")}</span>
          <span className="flex items-center gap-1">
            {edited.avatar}
            {edited.name}
          </span>
          <span>{edited.when}</span>
        </>
      )}
      {/* Isolated, so the count leads its words in right-to-left text, as in a translation's own order. */}
      <bdi className="self-start">
        {say(words === 1 ? "$1 word" : "$1 words", words)}, {say(characters === 1 ? "$1 character" : "$1 characters", characters)}
      </bdi>
    </div>
  );
}

/** Props for a block menu's group of rows: your `DropdownMenuGroup`'s, laid out as the menu's own rows (`display: contents`). */
type GroupProps = Omit<ComponentProps<typeof EditorMenuGroup>, "children">;

/** A code block's rows, in a group: Caption, Copy code, Wrap code and Language ▸. */
export function CodeBlockItems({
  block,
  info,
  className,
  ...props
}: GroupProps &
  ForBlock & {
    /** The code block's language and whether it wraps, from `useBlockInfo`. */
    info: ReturnType<typeof useBlockInfo>;
  }) {
  const { submenuProps, focusAfter } = useBlockMenu();
  const view = useEditorView();
  const figures = useEditorState((state) => !!state.schema.nodes.code_figure);
  const run = useRun();
  const say = usePhrase();
  return (
    <EditorMenuGroup data-slot="block-menu-code-items" className={cn("contents", className)} {...props}>
      {figures && (
        <EditorMenuItem
          icon={<EditorIcons.caption className={rowIcon} />}
          shortcut="⌘⌥M"
          onClick={() => {
            // A new caption takes the cursor, so the text takes focus back.
            if (!info.captioned) focusAfter.current = () => view?.dom ?? null;
            run(codeBlock.setCaption(info.captioned ? null : "", block.from));
          }}
        >
          {say("Caption")}
        </EditorMenuItem>
      )}
      <EditorMenuItem
        icon={<EditorIcons.copy className={rowIcon} />}
        onClick={() => navigator.clipboard?.writeText(codeOf(view?.state.doc.nodeAt(block.from))?.textContent ?? "").catch(() => {})}
      >
        {say("Copy code")}
      </EditorMenuItem>
      <EditorMenuCheckboxItem
        indicator="switch"
        icon={<EditorIcons.wrap className={rowIcon} />}
        checked={info.wrap}
        onCheckedChange={(wrap: boolean) => run(codeBlock.setWrap(wrap, block.from))}
      >
        {say("Wrap code")}
      </EditorMenuCheckboxItem>
      <LanguageSubmenu block={block} language={info.language} run={run} submenuProps={submenuProps} />
    </EditorMenuGroup>
  );
}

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
  const say = usePhrase();
  return (
    <MenuPrimitive.FilterProvider {...filter.provider}>
      <EditorSubmenu {...filter.root}>
        <EditorSubmenuTrigger icon={<EditorIcons.language className={rowIcon} />}>{say("Language")}</EditorSubmenuTrigger>
        <EditorMenuContent side="right" align="start" data-menu="language" className={cn(blockMenuSurface, "max-h-80")} {...filter.popup} {...submenuProps}>
          <MenuSearch placeholder={say("Search for a language…")} />
          <MenuPrimitive.List aria-label={say("Language")} className={blockMenuList}>
            <EditorMenuRadioGroup
              value={language}
              onValueChange={(id: string) => {
                rememberCodeLanguage(id);
                run(codeBlock.setLanguage(id, block.from));
              }}
            >
              {codeBlock.languages.map((l) => (
                <EditorMenuRadioItem key={l.id} value={l.id}>
                  {l.label}
                </EditorMenuRadioItem>
              ))}
            </EditorMenuRadioGroup>
          </MenuPrimitive.List>
        </EditorMenuContent>
      </EditorSubmenu>
    </MenuPrimitive.FilterProvider>
  );
}

/** A place a block can be moved to, as the host lists them: another page, a channel. */
export interface MoveDestination {
  id: string;
  label: string;
  /** Beside the label: a page's emoji or icon. */
  icon?: ReactNode | undefined;
}

/** Where Move to takes a block, and how: the host's own places, as no editor knows its pages. */
export interface MoveToOptions {
  /** The places offered, in order; the search field filters them by label. */
  destinations: readonly MoveDestination[];
  /**
   * Take the blocks to `destination`: `content` is them, as a slice of this document. Called once
   * they have left it (`blockActions.movedOut`), so a move the editor refused, as while suggesting, never is.
   */
  onMove: (destination: MoveDestination, content: Slice) => void;
}

/**
 * Hands the blocks Move to took out to `onMove`, as each move is applied. It listens for as long as
 * the editor is up, as the menu that started the move has closed by the time it lands.
 */
export function useMoveTo(moveTo: MoveToOptions | undefined) {
  const view = useEditorView();
  const latest = useLatest(moveTo);
  useEffect(
    () =>
      view
        ? addTransactionListener(view, ({ transactions }) => {
            for (const tr of transactions)
              for (const { to, content } of StateEffect.valuesOf(tr, blockActions.movedOut)) {
                const destination = latest.current?.destinations.find((d) => d.id === to);
                if (destination) latest.current?.onMove(destination, content);
              }
          })
        : undefined,
    [view],
  );
}

/** Props for a submenu's row (`EditorSubmenuTrigger`), which a section's props go to; while searching there is no row. */
type RowProps = Omit<ComponentProps<typeof EditorSubmenuTrigger>, "children">;

/**
 * Move to ▸: the host's destinations, filtered as you type; or while
 * searching the menu, rows of their own. Left out where the blocks can't move, as while suggesting.
 */
export function MoveToSubmenu({ block, destinations, className, ...props }: RowProps & ForBlock & Pick<MoveToOptions, "destinations">) {
  const { query, submenuProps } = useBlockMenu();
  const filter = useMenuFilter();
  const run = useRun();
  const movable = useEditorState((state) => onBlock(block, blockActions.moveOut(""))(state));
  const say = usePhrase();
  if (!movable) return null;
  const rows = destinations.map((destination) => (
    <EditorMenuItem key={destination.id} icon={destination.icon} onClick={() => run(onBlock(block, blockActions.moveOut(destination.id)))}>
      {query.trim() === "" ? destination.label : say("Move to $1", destination.label)}
    </EditorMenuItem>
  ));
  if (query.trim() !== "") return rows;
  return (
    <MenuPrimitive.FilterProvider {...filter.provider}>
      <EditorSubmenu {...filter.root}>
        <EditorSubmenuTrigger data-slot="block-menu-move-to" icon={<EditorIcons.moveTo className={rowIcon} />} className={className} {...props}>
          {say("Move to")}
        </EditorSubmenuTrigger>
        <EditorMenuContent side="right" align="start" data-menu="move-to" className={cn(blockMenuSurface, "max-h-80")} {...filter.popup} {...submenuProps}>
          <MenuSearch placeholder={say("Move block to…")} />
          <MenuPrimitive.List aria-label={say("Move to")} className={blockMenuList}>
            {rows}
          </MenuPrimitive.List>
        </EditorMenuContent>
      </EditorSubmenu>
    </MenuPrimitive.FilterProvider>
  );
}

type BlockKinds = ReturnType<typeof useBlockKinds>;

/** The block a section acts on. */
interface ForBlock {
  /** The block the menu is open on, or the blocks selected. */
  block: BlockRange;
}

/** What a block can turn into, and what it is. */
interface Kinds {
  /** The kinds it can turn into, in the order shown. */
  kinds: BlockKinds["kinds"];
  /** What the block is now: its kind, and its text and background colors. */
  current: BlockKinds["current"];
}

/** Turn into ▸, or while searching the kinds as rows of their own. */
export function TurnIntoSubmenu({ block, kinds, current, className, ...props }: RowProps & ForBlock & Kinds) {
  const { query, submenuProps } = useBlockMenu();
  const [row, setRow] = useState<HTMLElement | null>(null);
  const run = useRun();
  const say = usePhrase();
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
      <EditorSubmenuTrigger data-slot="block-menu-turn-into" ref={setRow} icon={<EditorIcons.turnInto className={rowIcon} />} className={className} {...props}>
        {say("Turn into")}
      </EditorSubmenuTrigger>
      {/* Its long list starts level with the menu's top rather than at its row,
          and moves up to stay on screen rather than hanging from the menu's foot. */}
      <EditorMenuContent
        side="right"
        align="start"
        anchor={row?.closest<HTMLElement>("[role=menu]") ?? row}
        collisionAvoidance={{ side: "flip", align: "shift" }}
        data-menu="turn-into"
        className="max-h-[min(var(--available-height),_70vh)] w-55 cn-block-menu-sections-editor-menu-content"
        {...submenuProps}
      >
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** Color ▸, or while searching the colors as rows of their own, "Brown text" and "Brown background". */
export function ColorSubmenu({
  block,
  current,
  palette,
  className,
  ...props
}: RowProps &
  ForBlock &
  Pick<Kinds, "current"> & {
    /** The colors offered; the editor's palette by default. */
    palette?: Palette | undefined;
  }) {
  const { query, submenuProps } = useBlockMenu();
  const schema = useEditorState((state) => state.schema);
  const recentColors = useEditorState(color.recentOf);
  const run = useRun();
  const say = usePhrase();
  const searching = query.trim() !== "";
  if (!schema.marks.color) return null;
  const items = (
    <ColorItems
      palette={palette}
      text={current.text}
      background={current.background}
      recent={searching ? undefined : recentColors}
      onText={(value) => {
        run(color.remember({ kind: "color", color: value }));
        run(current.whole ? Command.sequence(selectBlocks(block), color.setBlock({ color: value })) : onBlock(block, color.set(value), { text: true }));
      }}
      onBackground={(value) => {
        run(color.remember({ kind: "background", color: value }));
        run(
          current.whole
            ? Command.sequence(selectBlocks(block), color.setBlock({ background: value }))
            : onBlock(block, color.setBackground(value), { text: true }),
        );
      }}
    />
  );
  if (searching) return items;
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger data-slot="block-menu-color" icon={<EditorIcons.color className={rowIcon} />} className={className} {...props}>
        {say("Color")}
      </EditorSubmenuTrigger>
      <EditorMenuContent
        side="right"
        align="start"
        data-menu="color"
        className="w-55 cn-block-menu-sections-editor-menu-content-menu-width"
        {...submenuProps}
      >
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** Copy link (for a block with an id), Duplicate, Move up and down, Move to (with `moveTo`), and Delete, in a group. */
export function BlockActionItems({
  block,
  linked,
  linkTo,
  moveRows,
  moveTo,
  className,
  ...props
}: GroupProps &
  ForBlock & {
    /** Whether the block has an id to link to, which shows Copy link. */
    linked: boolean;
    /** Whether Move up and Move down show. */
    moveRows: boolean;
    /** The app's places a block can move to, which shows Move to. */
    moveTo?: MoveToOptions | undefined;
  } & Pick<BlockMenuKeysOptions, "linkTo">) {
  const view = useEditorView();
  const run = useRun();
  const say = usePhrase();
  return (
    <EditorMenuGroup data-slot="block-menu-action-items" className={cn("contents", className)} {...props}>
      {linked && (
        <EditorMenuItem icon={<EditorIcons.link className={rowIcon} />} shortcut="⌘⌃L" onClick={() => view && copyLink(view.state, block, linkTo)}>
          {say("Copy link to block")}
        </EditorMenuItem>
      )}
      <EditorMenuItem icon={<EditorIcons.copy className={rowIcon} />} shortcut="⌘D" onClick={() => run(onBlock(block, blockActions.duplicate))}>
        {say("Duplicate")}
      </EditorMenuItem>
      {moveRows && (
        <>
          <EditorMenuItem
            icon={<EditorIcons.moveUp className={rowIcon} />}
            shortcut="⌘⇧↑"
            disabled={block.startIndex === 0}
            onClick={() => run(onBlock(block, blockActions.moveUp))}
          >
            {say("Move up")}
          </EditorMenuItem>
          <EditorMenuItem
            icon={<EditorIcons.moveDown className={rowIcon} />}
            shortcut="⌘⇧↓"
            disabled={block.endIndex >= block.parent.childCount}
            onClick={() => run(onBlock(block, blockActions.moveDown))}
          >
            {say("Move down")}
          </EditorMenuItem>
        </>
      )}
      {moveTo && <MoveToSubmenu block={block} destinations={moveTo.destinations} />}
      <EditorMenuItem icon={<EditorIcons.trash className={rowIcon} />} shortcut={[say("Del")]} onClick={() => run(onBlock(block, blockActions.remove))}>
        {say("Delete")}
      </EditorMenuItem>
    </EditorMenuGroup>
  );
}

/** The host's Comment, and Suggest edits, which switches the editor between editing and suggesting, in a group; none without either. */
export function ReviewItems({
  block,
  onComment,
  suggestEdits,
  className,
  ...props
}: GroupProps & ForBlock & Pick<BlockMenuKeysOptions, "onComment" | "suggestEdits">) {
  const view = useEditorView();
  const suggesting = useEditorState((state) => (suggestEdits && canSuggest(state) ? modeOf(state) === "suggest" : null));
  const run = useRun();
  const say = usePhrase();
  if (!onComment && suggesting === null) return null;
  return (
    <EditorMenuGroup data-slot="block-menu-review-items" className={cn("contents", className)} {...props}>
      {onComment && (
        <EditorMenuItem icon={<EditorIcons.comment className={rowIcon} />} shortcut="⌘⇧M" onClick={() => view && onComment(block, view)}>
          {say("Comment")}
        </EditorMenuItem>
      )}
      {suggesting !== null && (
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.suggest className={rowIcon} />}
          aria-keyshortcuts="Meta+Shift+Alt+X"
          checked={suggesting}
          onCheckedChange={() => run(toggleSuggesting)}
        >
          {say("Suggest edits")}
        </EditorMenuCheckboxItem>
      )}
    </EditorMenuGroup>
  );
}

/** "Turn into"'s items, each enabled while its command can run on the block or it is the `current` kind. */
function KindItems({ block, kinds, current }: { block: BlockRange; kinds: BlockChoice[]; current: string | null }) {
  const runnable = useRunnable(kinds, (state, command) => onBlock(block, command, { text: true })(state));
  return kinds.map((choice) => (
    <EditorMenuRadioItem
      key={choice.type.id}
      value={choice.type.id}
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className={rowIcon} />}
    >
      {choice.label}
    </EditorMenuRadioItem>
  ));
}

/**
 * A code block's own ⋯ menu, short: Caption, Copy link to block (for a block with an id),
 * Duplicate and Delete, with no search. Its language, Copy and Wrap are the header's own buttons, and
 * the block's whole menu stays on its handle. For `BlockActionsButton` in a code block's header.
 */
export function CodeBlockMenuItems({ className, ...props }: CodeBlockMenuItemsProps) {
  const { block } = useBlockMenu();
  return block && <CodeItems data-slot="code-block-menu-items" block={block} className={className} {...props} />;
}

/** The link a copied block link goes to, and the list's own props. */
export interface CodeBlockMenuItemsProps extends Pick<BlockMenuKeysOptions, "linkTo">, Omit<ComponentProps<typeof MenuPrimitive.List>, "children"> {}

function CodeItems({ block, linkTo, className, ...props }: CodeBlockMenuItemsProps & { block: BlockRange }) {
  const { focusAfter } = useBlockMenu();
  const view = useEditorView();
  const info = useBlockInfo(block);
  const figures = useEditorState((state) => !!state.schema.nodes.code_figure);
  const run = useRun();
  const say = usePhrase();
  return (
    <MenuPrimitive.List aria-label={say("Code block")} className={cn(blockMenuList, className)} {...props}>
      {figures && (
        <EditorMenuItem
          icon={<EditorIcons.caption className={rowIcon} />}
          onClick={() => {
            // A new caption takes the cursor, so the text takes focus back.
            if (!info.captioned) focusAfter.current = () => view?.dom ?? null;
            run(codeBlock.setCaption(info.captioned ? null : "", block.from));
          }}
        >
          {say("Caption")}
        </EditorMenuItem>
      )}
      {info.id && (
        <EditorMenuItem icon={<EditorIcons.link className={rowIcon} />} onClick={() => view && copyLink(view.state, block, linkTo)}>
          {say("Copy link to block")}
        </EditorMenuItem>
      )}
      <EditorMenuItem icon={<EditorIcons.copy className={rowIcon} />} onClick={() => run(onBlock(block, blockActions.duplicate))}>
        {say("Duplicate")}
      </EditorMenuItem>
      <EditorMenuItem icon={<EditorIcons.trash className={rowIcon} />} onClick={() => run(onBlock(block, blockActions.remove))}>
        {say("Delete")}
      </EditorMenuItem>
    </MenuPrimitive.List>
  );
}
