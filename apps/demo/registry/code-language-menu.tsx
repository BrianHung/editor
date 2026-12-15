"use client";

import { useEditorView, usePortalContainer } from "@editor-components/react";
import { Combobox } from "@base-ui/react/combobox";
import type { CodeLanguage } from "@editor-components/code-block";
import { CodeBlockCopyButton, CodeBlockLanguageButton, CodeBlockWrapButton, useCodeBlock, useCodeLanguageMenu } from "@editor-components/code-block/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { menuMotion, tokenPx } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

/** A square button in a code block's header, --editor-code-header-height on a side. */
export const codeHeaderButton = "inline-flex size-(--editor-code-header-height) items-center justify-center p-0";

/** The block's language, with a chevron, opening the language menu. */
export function CodeHeaderLanguage() {
  const { label } = useCodeBlock();
  return (
    <CodeBlockLanguageButton className="inline-flex items-center gap-1 whitespace-nowrap">
      {label}
      <EditorIcons.chevronDown aria-hidden className="size-2.5" />
    </CodeBlockLanguageButton>
  );
}

/** Copy, an icon that turns to a check once copied, with a tooltip. */
export function CodeHeaderCopy() {
  const { copied } = useCodeBlock();
  return (
    <EditorTooltip label={copied ? "Copied" : "Copy code"}>
      <CodeBlockCopyButton className={codeHeaderButton}>
        {copied ? <EditorIcons.check aria-hidden className="size-4" /> : <EditorIcons.copy aria-hidden className="size-4" />}
      </CodeBlockCopyButton>
    </EditorTooltip>
  );
}

/** Wrap long lines, pressed while they do, with a tooltip; none in a read-only editor. */
export function CodeHeaderWrap() {
  const { editable } = useCodeBlock();
  if (!editable) return null;
  return (
    <EditorTooltip label="Wrap code">
      <CodeBlockWrapButton className={codeHeaderButton}>
        <EditorIcons.wrap aria-hidden className="size-4" />
      </CodeBlockWrapButton>
    </EditorTooltip>
  );
}

/**
 * A code block's header: the language at the start, which opens `CodeLanguageMenu`, and Copy and
 * Wrap at the end as icon buttons with tooltips, shown while the block is hovered or focused. Pass
 * it to `defineCodeBlockViews({ header: CodeHeader })`, or compose the parts with your own.
 */
export function CodeHeader() {
  return (
    <>
      <CodeHeaderLanguage />
      <span data-slot="code-actions" className="flex">
        <CodeHeaderCopy />
        <CodeHeaderWrap />
      </span>
    </>
  );
}

const storageKey = "editor-components:code-language";
/** Where nothing was picked yet, as a new block starts in Notion: highlighted, not plain text. */
const firstLanguage = "javascript";

/** Storage that may be missing (a server render) or refuse (a private window): null then. */
const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

let last: string | null = null;

/**
 * The language picked last, from a code block's menu, kept across visits, for the next block to
 * start in; JavaScript before any: `defineCodeBlock({ defaultLanguage: lastCodeLanguage })`.
 */
export const lastCodeLanguage = () => (last ??= storage()?.getItem(storageKey) ?? firstLanguage);

/** Note a language picked, for `lastCodeLanguage`. */
export function rememberCodeLanguage(language: string) {
  last = language;
  try {
    storage()?.setItem(storageKey, language);
  } catch {}
}

/**
 * A code block's language menu: a Base UI combobox under the block's language button, searching as
 * you type. Needs `defineCodeBlockViews()`. Styled as the other menus, by the --editor-menu-* tokens
 * (surface, rows, highlight, motion), and its own --editor-language-* ones: its width, height and
 * gap from the button, the search field, rows and check.
 */
export function CodeLanguageMenu({
  languages,
  onPick = rememberCodeLanguage,
  className,
}: {
  /** The languages offered, in order. Default `codeLanguages` from `@editor-components/code-block`. */
  languages?: readonly CodeLanguage[];
  /** Hears each choice, to start the next block in it. Default `rememberCodeLanguage`. */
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
              "flex max-h-[min(var(--available-height),var(--editor-language-menu-max-height,15rem))] w-[min(var(--editor-language-menu-width),var(--available-width))] flex-col overflow-hidden font-editor outline-none",
              "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
              menuMotion,
              className,
            )}
          >
            <Combobox.Input
              autoFocus
              aria-label="Search languages"
              placeholder="Search for a language…"
              data-slot="language-search"
              className="m-[var(--editor-language-search-margin,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline)_0)] h-(--editor-language-search-height) flex-none rounded-[var(--editor-language-search-radius,var(--editor-menu-item-radius))] bg-[var(--editor-language-search-background,color-mix(in_srgb,var(--editor-menu-highlight)_40%,transparent))] px-(--editor-language-search-padding-x) text-[length:var(--editor-language-search-font-size,var(--editor-menu-font-size))] outline-none placeholder:text-[var(--editor-language-search-placeholder,var(--editor-menu-muted))] focus:[box-shadow:var(--editor-language-search-focus-shadow)]"
            />
            <Combobox.Empty className="flex min-h-[var(--editor-language-item-height,var(--editor-menu-item-height))] items-center px-[calc(var(--editor-menu-padding-inline)+var(--editor-language-item-padding-x,var(--editor-menu-item-padding-x)))] text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden">
              No languages
            </Combobox.Empty>
            <Combobox.List className="flex min-h-0 flex-1 flex-col gap-(--editor-menu-item-spacing) overflow-y-auto overscroll-contain py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) [scrollbar-width:thin] empty:hidden">
              {(l: CodeLanguage) => (
                <Combobox.Item
                  key={l.id || "plain"}
                  value={l}
                  className="flex min-h-[var(--editor-language-item-height,var(--editor-menu-item-height))] flex-none cursor-default select-none items-center gap-2 rounded-editor-menu-item px-[var(--editor-language-item-padding-x,var(--editor-menu-item-padding-x))] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
                >
                  <span className="flex-1 truncate">{l.label}</span>
                  <Combobox.ItemIndicator>
                    <EditorIcons.check aria-hidden className="size-[var(--editor-language-check-size,1rem)] flex-none" />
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
