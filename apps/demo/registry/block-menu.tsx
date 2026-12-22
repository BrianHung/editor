"use client";

import { Menu } from "@base-ui/react/menu";
import { setCodeCaption } from "@editor-components/code-block";
import { type BlockRange, deleteBlock, duplicateBlock } from "@editor-components/extensions/block-actions";
import type { Palette } from "@editor-components/extensions/color";
import { keepFocus, useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import {
  type BlockMenuKeysOptions,
  BlockMenuProvider,
  copyLink,
  nodeRangeAt,
  onBlock,
  useBlockInfo,
  useBlockKinds,
  useBlockMenu,
  useBlockMenuState,
} from "@/components/ui/block-menu-state";
import {
  BlockActionItems,
  BlockMenuFooter,
  blockMenuList,
  blockMenuSurface,
  CodeBlockItems,
  ColorSubmenu,
  type LastEdited,
  MenuSearch,
  type MoveToOptions,
  ReviewItems,
  rowIcon,
  TurnIntoSubmenu,
  useRun,
} from "@/components/ui/block-menu-sections";
import {
  EditorMenu,
  EditorMenuContent,
  type EditorMenuContentProps,
  EditorMenuItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  type useMenuFilter,
  type useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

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
export function BlockMenuContent({
  focus,
  filter,
  className,
  ...props
}: EditorMenuContentProps & {
  /** Where focus goes as the menu closes: the menu's `useMenuFocus`. */
  focus: ReturnType<typeof useMenuFocus>;
  /** The menu's search: its `useMenuFilter`. */
  filter: ReturnType<typeof useMenuFilter>;
}) {
  const { focusAfter } = useBlockMenu();
  const say = usePhrase();
  return (
    <EditorMenuContent
      data-slot="block-menu-content"
      aria-label={say("Block")}
      data-menu="block"
      {...props}
      {...filter.popup}
      className={cn(blockMenuSurface, className)}
      finalFocus={focusAfterClose(focusAfter, focus.finalFocus)}
    />
  );
}

/** What a host adds to a block's menu. Every option is optional; an action without one is left out. */
export interface BlockMenuItemsProps extends BlockMenuKeysOptions, Omit<ComponentProps<typeof Menu.List>, "children"> {
  /** Who last edited the block, for the menu's footer. */
  lastEdited?: ((block: BlockRange) => LastEdited | null) | undefined;
  /** The colors Color offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Rows for Move up and Move down, which ⌘⇧↑ and ⌘⇧↓ do anyway. Default true. */
  moveRows?: boolean | undefined;
  /** Move to ▸, to the host's places: another page, a channel. Left out without. */
  moveTo?: MoveToOptions | undefined;
  /** More actions in their own group: "Ask AI". `EditorMenuItem`s; `useBlockMenu().block` is the block. */
  children?: ReactNode | undefined;
}

/**
 * A block's actions, in `BlockHandle.MenuContent` or `BlockActionsButton`: a search field, a section
 * for its kind (Turn into, Color; for code its caption, Copy code, Wrap code and Language), then Copy
 * link, Duplicate, Move, Move to, Delete, the host's Comment, Suggest edits and own actions (`children`), and a
 * footer with who last edited it and how long it is. While searching, the kinds Turn into offers and
 * the colors are rows of their own. Needs `blockActions` and `color`, as `basicSetup` has;
 * Copy link needs `blockIds`.
 */
export function BlockMenuItems({ className, ...props }: BlockMenuItemsProps) {
  const { block } = useBlockMenu();
  return block && <Items data-slot="block-menu-items" block={block} className={className} {...props} />;
}

function Items({
  block,
  children,
  lastEdited,
  onComment,
  suggestEdits,
  linkTo,
  palette,
  moveRows = true,
  moveTo,
  className,
  ...props
}: BlockMenuItemsProps & { block: BlockRange }) {
  const { open, query } = useBlockMenu();
  const { kinds, current } = useBlockKinds(block, open);
  const info = useBlockInfo(block);
  const searching = query.trim() !== "";
  const say = usePhrase();
  return (
    <>
      <MenuSearch placeholder={say("Search actions…")} />
      <Menu.List aria-label={say("Block")} className={cn(blockMenuList, className)} {...props}>
        {!searching && current.label && (
          <div data-slot="block-menu-label" className={sectionLabel}>
            {current.label}
          </div>
        )}
        {kinds.length > 0 && <TurnIntoSubmenu block={block} kinds={kinds} current={current} />}
        {info.code ? <CodeBlockItems block={block} info={info} /> : <ColorSubmenu block={block} current={current} palette={palette} />}
        {!searching && <EditorMenuSeparator />}
        <BlockActionItems block={block} linked={!!info.id} linkTo={linkTo} moveRows={moveRows} moveTo={moveTo} />
        {(onComment || suggestEdits) && !searching && <EditorMenuSeparator />}
        <ReviewItems block={block} onComment={onComment} suggestEdits={suggestEdits} />
        {children && !searching && <EditorMenuSeparator />}
        {children}
        {!searching && (
          <>
            <EditorMenuSeparator />
            <BlockMenuFooter edited={lastEdited?.(block) ?? null} words={info.words} characters={info.characters} />
          </>
        )}
      </Menu.List>
    </>
  );
}

/**
 * A code block's own ⋯ menu, short as Notion's: Caption, Copy link to block (for a block with an id),
 * Duplicate and Delete, with no search. Its language, Copy and Wrap are the header's own buttons, and
 * the block's whole menu stays on its handle. For `BlockActionsButton` in a code block's header.
 */
export function CodeBlockMenuItems({ linkTo }: Pick<BlockMenuKeysOptions, "linkTo">) {
  const { block } = useBlockMenu();
  return block && <CodeItems block={block} linkTo={linkTo} />;
}

function CodeItems({ block, linkTo }: Pick<BlockMenuKeysOptions, "linkTo"> & { block: BlockRange }) {
  const { focusAfter } = useBlockMenu();
  const view = useEditorView();
  const info = useBlockInfo(block);
  const figures = useEditorState((state) => !!state.schema.nodes.code_figure);
  const run = useRun();
  const say = usePhrase();
  return (
    <Menu.List aria-label={say("Code block")} className={blockMenuList}>
      {figures && (
        <EditorMenuItem
          icon={<EditorIcons.caption className={rowIcon} />}
          onClick={() => {
            // A new caption takes the cursor, so the text takes focus back.
            if (!info.captioned) focusAfter.current = () => view?.dom ?? null;
            run(setCodeCaption(info.captioned ? null : "", block.from));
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
      <EditorMenuItem icon={<EditorIcons.copy className={rowIcon} />} onClick={() => run(onBlock(block, duplicateBlock))}>
        {say("Duplicate")}
      </EditorMenuItem>
      <EditorMenuItem icon={<EditorIcons.trash className={rowIcon} />} onClick={() => run(onBlock(block, deleteBlock))}>
        {say("Delete")}
      </EditorMenuItem>
    </Menu.List>
  );
}

const sectionLabel =
  "[padding:var(--editor-menu-group-label-padding,0.375rem_var(--editor-menu-item-padding-x)_0.25rem)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-(--editor-menu-group-label-color,var(--editor-menu-muted))";

/**
 * A ⋯ button that opens the menu of the block at `getPos()`: `children`, the same actions as the
 * handle's (`BlockMenuItems`) by default. For a block's own header: a code block's.
 */
export function BlockActionsButton({
  getPos,
  className,
  children = <BlockMenuItems />,
  onMouseDown,
  ...props
}: Omit<ComponentProps<typeof EditorMenuTrigger>, "children"> & {
  /** The block's position, as a node view's `getPos` gives it. */
  getPos: () => number;
  /** The menu's items. Default `<BlockMenuItems />`. */
  children?: ReactNode | undefined;
}) {
  const [open, setOpen] = useState(false);
  const block = useEditorState(
    (state) => (open ? nodeRangeAt(state, getPos()) : null),
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  );
  const { focus, filter, state } = useBlockMenuState({ block, open });
  const say = usePhrase();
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
        <EditorMenuTrigger
          data-slot="block-menu-actions-button"
          aria-label={say("Block actions")}
          className={className}
          onMouseDown={keepFocus(onMouseDown)}
          {...props}
        >
          <EditorIcons.more aria-hidden className="size-(--editor-icon-size)" />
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
