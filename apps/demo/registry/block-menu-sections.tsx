"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { codeBlock } from "@editor-components/code-block";
import { Command, Effect, modeOf } from "@editor-components/core";
import { addTransactionListener } from "@editor-components/core/binding";
import { type BlockRange, blockActions } from "@editor-components/extensions/block-actions";
import { type Palette, color } from "@editor-components/extensions/color";
import { useEditorState, useEditorView, useLatest, usePhrase } from "@editor-components/react";
import type { Slice } from "prosemirror-model";

import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import {
  type BlockMenuKeysOptions,
  canSuggest,
  codeOf,
  copyLink,
  onBlock,
  selectBlocks,
  toggleSuggesting,
  useBlockInfo,
  type useBlockKinds,
  useBlockMenu,
} from "@/components/ui/block-menu-state";
import { type BlockChoice, commandOf, useRunnable } from "@/components/ui/block-types";
import { rememberCodeLanguage } from "@/components/ui/code-language-menu";
import { ColorItems } from "@/components/ui/color-menu";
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
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/*
 * The sections of a block's menu, Notion's: Turn into, Color, the block's actions, review, a code
 * block's rows and Move to, with the menu's own search field and footer.
 */

/** A row's icon, sized by --editor-block-menu-icon-size. */
export const rowIcon = "size-[var(--editor-block-menu-icon-size,var(--editor-icon-size))]";
/** A block menu's popup and its submenus': as wide as --editor-block-menu-width, its rows apart by --editor-menu-item-spacing. */
export const blockMenuSurface = "w-(--editor-block-menu-width) flex flex-col gap-(--editor-menu-item-spacing)";
/** A block menu's list of rows, under its search field. */
export const blockMenuList = "flex flex-col gap-(--editor-menu-item-spacing) outline-none";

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
        "box-border block h-(--editor-language-search-height) [@container_style(--editor-language-search:hidden)]:absolute [@container_style(--editor-language-search:hidden)]:m-0 [@container_style(--editor-language-search:hidden)]:size-px [@container_style(--editor-language-search:hidden)]:overflow-hidden [@container_style(--editor-language-search:hidden)]:[clip-path:inset(50%)] w-auto flex-none rounded-[var(--editor-language-search-radius,var(--editor-menu-item-radius))] border-0 bg-[var(--editor-language-search-background,color-mix(in_srgb,var(--editor-menu-highlight,var(--editor-hover))_40%,transparent))] px-(--editor-language-search-padding-x) text-[length:var(--editor-language-search-font-size,var(--editor-menu-font-size))] text-editor-menu-foreground outline-none [margin:var(--editor-block-menu-search-margin,0_0_var(--editor-menu-padding-block))] placeholder:text-[var(--editor-language-search-placeholder,var(--editor-menu-muted))] focus:shadow-(--editor-language-search-focus-shadow)",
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
    <div
      data-slot="block-menu-footer"
      className={cn(
        "flex flex-col p-[var(--editor-block-menu-footer-padding,0.25rem_var(--editor-menu-item-padding-x))] text-(length:--editor-menu-shortcut-size) text-editor-menu-muted leading-4",
        className,
      )}
      {...props}
    >
      {edited && (
        <>
          <span className="font-(--editor-menu-group-label-weight)">{say("Last edited")}</span>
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
                <EditorMenuRadioItem key={l.id} value={l.id} closeOnClick>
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
              for (const { to, content } of Effect.valuesOf(tr, blockActions.movedOut)) {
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
 * Move to ▸: the host's destinations, filtered as you type, as Notion's page picker is; or while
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
      <EditorMenuContent side="right" align="start" data-menu="color" className="w-[var(--editor-color-menu-width,auto)]" {...submenuProps}>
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
      closeOnClick
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className={rowIcon} />}
    >
      {choice.label}
    </EditorMenuRadioItem>
  ));
}

/**
 * A code block's own ⋯ menu, short as Notion's: Caption, Copy link to block (for a block with an id),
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
