// linear's copy of registry/block-menu.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { Menu } from "@base-ui/react/menu";
import { useNodePos } from "@handlewithcare/react-prosemirror";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import type { Palette } from "@editor-components/extensions/color";
import { keepFocus, useEditorState, usePhrase } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import {
  type BlockMenuKeysOptions,
  BlockMenuProvider,
  nodeRangeAt,
  useBlockInfo,
  useBlockKinds,
  useBlockMenu,
  useBlockMenuState,
  BlockActionItems,
  BlockMenuFilter,
  BlockMenuFooter,
  blockMenuList,
  blockMenuSurface,
  CodeBlockItems,
  ColorSubmenu,
  type LastEdited,
  MenuSearch,
  type MoveToOptions,
  ReviewItems,
  TurnIntoSubmenu,
} from "@/registry/styles/linear/block-menu-sections";
import {
  EditorMenu,
  EditorMenuContent,
  type EditorMenuContentProps,
  EditorMenuSeparator,
  EditorMenuTrigger,
  type useMenuFilter,
  useMenuFinalFocus,
} from "@/registry/styles/linear/editor-menu";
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
 * its rows, filtered by its search field. Focus goes back to the text after an
 * action, or where the action asked. Inside `BlockHandle.Menu` or `BlockActionsButton`; give it
 * the menu's `filter` from `useBlockMenuState`.
 */
export function BlockMenuContent({
  filter,
  className,
  ...props
}: EditorMenuContentProps & {
  /** The menu's search: its `useMenuFilter`. */
  filter: ReturnType<typeof useMenuFilter>;
}) {
  const { focusAfter } = useBlockMenu();
  const finalFocus = useMenuFinalFocus();
  const say = usePhrase();
  return (
    <EditorMenuContent
      data-slot="block-menu-content"
      aria-label={say("Block")}
      data-menu="block"
      {...props}
      {...filter.popup}
      className={cn(blockMenuSurface, className)}
      finalFocus={focusAfterClose(focusAfter, finalFocus)}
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

const sectionLabel = "pt-1.5 pb-1 font-medium text-xs leading-[calc(1/0.75)] px-2.5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pt-1.5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pb-1 cn-block-menu-section";

/**
 * A ⋯ button that opens the menu of the block it is in: `children`, the same actions as the
 * handle's (`BlockMenuItems`) by default. For a block's own header: a code block's.
 */
export function BlockActionsButton({
  className,
  children = <BlockMenuItems />,
  search = true,
  onMouseDown,
  ...props
}: Omit<ComponentProps<typeof EditorMenuTrigger>, "children"> & {
  /** The menu's items. Default `<BlockMenuItems />`. */
  children?: ReactNode | undefined;
  /** Whether the items have a search field that filters them, as `BlockMenuItems` has. Default true. */
  search?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);
  const pos = useNodePos();
  const block = useEditorState(
    (state) => (open ? nodeRangeAt(state, pos) : null),
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  );
  const { filter, state } = useBlockMenuState({ block, open });
  const say = usePhrase();
  return (
    <BlockMenuFilter search={search} {...filter.provider}>
      <EditorMenu {...filter.root} open={open} onOpenChange={setOpen}>
        <EditorMenuTrigger
          data-slot="block-menu-actions-button"
          aria-label={say("Block actions")}
          className={className}
          onMouseDown={keepFocus(onMouseDown)}
          {...props}
        >
          <EditorIcons.more aria-hidden className="size-4" />
        </EditorMenuTrigger>
        <BlockMenuProvider value={state}>
          <BlockMenuContent filter={filter} align="end">
            {children}
          </BlockMenuContent>
        </BlockMenuProvider>
      </EditorMenu>
    </BlockMenuFilter>
  );
}
