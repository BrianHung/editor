"use client";

import { usePortalContainer } from "@editor-components/react";
import { Combobox } from "@base-ui/react/combobox";
import { type CodeLanguage, useCodeLanguageMenu } from "@editor-components/code-block/react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A code block's language menu: a Base UI combobox under the block's language button, searching as
 * you type. Needs `defineCodeBlockView()`. Styled by the --editor-menu-* tokens.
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
          sideOffset={4}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Combobox.Popup
            aria-label="Languages"
            className={cn(
              "flex max-h-[min(var(--available-height),20rem)] w-56 flex-col overflow-hidden outline-none",
              "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
              className,
            )}
          >
            <Combobox.Input
              autoFocus
              aria-label="Search languages"
              placeholder="Search for a language…"
              className="m-(--editor-menu-padding) mb-0 h-7 rounded-editor-menu-item bg-editor-menu-highlight/40 px-2 text-base outline-none placeholder:text-editor-menu-muted sm:text-sm"
            />
            <Combobox.Empty className="px-3 py-2 text-editor-menu-muted text-sm empty:hidden">No languages</Combobox.Empty>
            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-(--editor-menu-padding) empty:hidden">
              {(l: CodeLanguage) => (
                <Combobox.Item
                  key={l.id || "plain"}
                  value={l}
                  className="flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
                >
                  <span className="flex-1 truncate">{l.label}</span>
                  <Combobox.ItemIndicator>
                    <Check aria-hidden className="size-4" />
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
