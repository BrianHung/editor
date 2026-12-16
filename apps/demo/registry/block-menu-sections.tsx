"use client";

import { Menu } from "@base-ui/react/menu";
import { codeLanguages, setCodeCaption, setCodeLanguage, setCodeWrap } from "@editor-components/code-block";
import { sequence } from "@editor-components/core";
import { type BlockRange, deleteBlock, duplicateBlock, moveBlockDown, moveBlockUp } from "@editor-components/extensions/block-actions";
import { type Palette, setBackground, setBlockColor, setColor } from "@editor-components/extensions/color";
import { useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { type ReactNode, useState } from "react";
import {
  type BlockMenuKeysOptions,
  codeOf,
  copyLink,
  onBlock,
  selectBlocks,
  type useBlockInfo,
  type useBlockKinds,
  useBlockMenu,
} from "@/components/ui/block-menu-state";
import { type BlockChoice, commandOf, useRunnable } from "@/components/ui/block-types";
import { rememberCodeLanguage } from "@/components/ui/code-language-menu";
import { ColorItems, rememberColor, useRecentColors } from "@/components/ui/color-menu";
import {
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useCloseSubmenu,
  useMenuFilter,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

const icon = "size-(--editor-block-menu-icon-size)";
/** A block menu's popup and its submenus': as wide as --editor-block-menu-width, its rows apart by --editor-menu-item-spacing. */
export const blockMenuSurface = "w-(--editor-block-menu-width) flex flex-col gap-(--editor-menu-item-spacing)";
/** A block menu's list of rows, under its search field. */
export const blockMenuList = "flex flex-col gap-(--editor-menu-item-spacing) outline-none";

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

/** Runs a row's command on the editor's current state. */
function useRun() {
  const view = useEditorView();
  return (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
}

type BlockInfoState = ReturnType<typeof useBlockInfo>;
type BlockKinds = ReturnType<typeof useBlockKinds>;

/** Turn into ▸, or while searching the kinds as rows of their own. */
export function TurnIntoSubmenu({ block, kinds, current }: { block: BlockRange } & BlockKinds) {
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
export function ColorSubmenu({ block, current, palette }: { block: BlockRange; current: BlockKinds["current"]; palette?: Palette | undefined }) {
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
export function CodeBlockItems({ block, info }: { block: BlockRange; info: BlockInfoState }) {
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
export function BlockActionItems({
  block,
  linked,
  linkTo,
  moveRows,
}: { block: BlockRange; linked: boolean; moveRows: boolean } & Pick<BlockMenuKeysOptions, "linkTo">) {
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
export function ReviewItems({ block, onComment, onSuggestEdits }: { block: BlockRange } & Pick<BlockMenuKeysOptions, "onComment" | "onSuggestEdits">) {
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
export function BlockMenuFooter({ edited, words, characters }: { edited: LastEdited | null; words: number; characters: number }) {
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
