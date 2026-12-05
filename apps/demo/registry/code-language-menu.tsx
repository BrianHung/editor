"use client";

import { useEditorView, usePortalContainer } from "@editor-components/react";
import { Combobox } from "@base-ui/react/combobox";
import { type CodeLanguage, useCodeLanguageMenu } from "@editor-components/code-block/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { tokenPx } from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";

/**
 * A code block's language menu: a Base UI combobox under the block's language button, searching as
 * you type. Needs `defineCodeBlockView()`. Styled by the --editor-menu-* tokens, and its own
 * --editor-language-* ones: its width and gap from the button, the search field, rows and check.
 */
export function CodeLanguageMenu({
  languages,
  onPick,
  className,
}: {
  languages?: readonly CodeLanguage[];
  /** Hears each choice, to start the next block in it. */
  onPick?: (language: string) => void;
  className?: string;
}) {
  const menu = useCodeLanguageMenu({ languages, onPick });
  const container = usePortalContainer();
  const view = useEditorView();
  const value = menu.languages.find((l) => l.id === menu.language) ?? null;
  return (
    <Combobox.Root
      items={menu.languages}
      value={value}
      onValueChange={(next: CodeLanguage | null) => next && menu.pick(next.id)}
      itemToStringLabel={(l: CodeLanguage) => l.label}
      itemToStringValue={(l: CodeLanguage) => l.id}
      isItemEqualToValue={(a: CodeLanguage, b: CodeLanguage) => a.id === b.id}
      open={menu.open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the code.
        if (!next && menu.open) menu.close(reason === "escape-key");
      }}
      autoHighlight
    >
      <Combobox.Portal container={container}>
        <Combobox.Positioner
          anchor={menu.anchor}
          side="bottom"
          align="start"
          sideOffset={() => tokenPx(view?.dom, "--editor-language-menu-offset", 4)}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Combobox.Popup
            aria-label="Languages"
            className={cn(
              "flex max-h-[min(var(--available-height),var(--editor-language-menu-max-height,20rem))] w-(--editor-language-menu-width) flex-col overflow-hidden outline-none",
              "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
              className,
            )}
          >
            <Combobox.Input
              autoFocus
              aria-label="Search languages"
              placeholder="Search for a language…"
              data-slot="language-search"
              className="m-(--editor-language-search-margin) h-(--editor-language-search-height) flex-none rounded-(--editor-language-search-radius) bg-(--editor-language-search-background) px-(--editor-language-search-padding-x) text-(length:--editor-language-search-font-size) outline-none placeholder:text-(--editor-language-search-placeholder) focus:[box-shadow:var(--editor-language-search-focus-shadow)]"
            />
            <Combobox.Empty className="px-3 py-2 text-editor-menu-muted text-sm empty:hidden">No languages</Combobox.Empty>
            <Combobox.List className="flex min-h-0 flex-1 flex-col gap-(--editor-menu-item-spacing) overflow-y-auto overscroll-contain p-(--editor-menu-padding) empty:hidden">
              {(l: CodeLanguage) => (
                <Combobox.Item
                  key={l.id || "plain"}
                  value={l}
                  className="flex min-h-(--editor-language-item-height) flex-none cursor-default select-none items-center gap-2 rounded-editor-menu-item px-(--editor-language-item-padding-x) text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
                >
                  <span className="flex-1 truncate">{l.label}</span>
                  <Combobox.ItemIndicator>
                    <EditorIcons.check aria-hidden className="size-(--editor-language-check-size)" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
