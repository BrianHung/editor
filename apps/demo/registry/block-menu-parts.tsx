"use client";

import { Menu } from "@base-ui/react/menu";
import { useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { ReactNode } from "react";
import { useCloseSubmenu } from "@/components/ui/editor-menu";

/** A row's icon, sized by --editor-block-menu-icon-size. */
export const rowIcon = "size-(--editor-block-menu-icon-size)";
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
