"use client";

import { usePhrase, usePortalContainer } from "@editor-components/react";
import { Combobox } from "@base-ui/react/combobox";
import type { CodeLanguage } from "@editor-components/code-block";
import { CodeBlock, useCodeBlock, useCodeLanguageMenu } from "@editor-components/code-block/react";
import type { ComponentProps } from "react";
import { EditorIcons } from "@/lib/editor-icons";
import { menuMotion } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

/** A square button in a code block's header, --editor-code-header-height on a side. */
export const codeHeaderButton = "inline-flex size-(--editor-code-header-height) items-center justify-center p-0";

/** The block's language, with a chevron, opening the language menu. */
export function CodeHeaderLanguage({ className, ...props }: Omit<ComponentProps<typeof CodeBlock.LanguageButton>, "children">) {
  const { label } = useCodeBlock();
  return (
    <CodeBlock.LanguageButton data-slot="code-language" className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)} {...props}>
      {label}
      <EditorIcons.chevronDown aria-hidden className="size-(--editor-icon-size-sm)" />
    </CodeBlock.LanguageButton>
  );
}

/** Copy, an icon that turns to a check once copied, with a tooltip. */
export function CodeHeaderCopy({ className, ...props }: Omit<ComponentProps<typeof CodeBlock.CopyButton>, "children">) {
  const { copied } = useCodeBlock();
  const say = usePhrase();
  return (
    <EditorTooltip label={say(copied ? "Copied" : "Copy code")}>
      <CodeBlock.CopyButton data-slot="code-copy" className={cn(codeHeaderButton, className)} {...props}>
        {copied ? (
          <EditorIcons.check aria-hidden className="size-(--editor-icon-size)" />
        ) : (
          <EditorIcons.copy aria-hidden className="size-(--editor-icon-size)" />
        )}
      </CodeBlock.CopyButton>
    </EditorTooltip>
  );
}

/** Wrap long lines, pressed while they do, with a tooltip; none in a read-only editor. */
export function CodeHeaderWrap({ className, ...props }: Omit<ComponentProps<typeof CodeBlock.WrapButton>, "children">) {
  const { editable } = useCodeBlock();
  const say = usePhrase();
  if (!editable) return null;
  return (
    <EditorTooltip label={say("Wrap code")}>
      <CodeBlock.WrapButton data-slot="code-wrap" className={cn(codeHeaderButton, className)} {...props}>
        <EditorIcons.wrap aria-hidden className="size-(--editor-icon-size)" />
      </CodeBlock.WrapButton>
    </EditorTooltip>
  );
}

/**
 * A code block's header: the language at the start, which opens `CodeLanguageMenu`, and Copy and
 * Wrap at the end as icon buttons with tooltips, shown while the block is hovered or focused, laid
 * out as the header's own (`display: contents`). Pass it to `codeBlock.views({ header: CodeHeader })`,
 * or compose the parts with your own.
 */
export function CodeHeader({ className, ...props }: Omit<ComponentProps<"span">, "children">) {
  return (
    <span data-slot="code-language-menu-header" className={cn("contents", className)} {...props}>
      <CodeHeaderLanguage />
      <span data-slot="code-actions" className="flex">
        <CodeHeaderCopy />
        <CodeHeaderWrap />
      </span>
    </span>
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

/**
 * The language picked last, from a code block's menu, kept across visits, for the next block to
 * start in; JavaScript before any: `codeBlock({ defaultLanguage: lastCodeLanguage })`.
 */
export const lastCodeLanguage = () => storage()?.getItem(storageKey) ?? firstLanguage;

/** Note a language picked, for `lastCodeLanguage`. */
export function rememberCodeLanguage(language: string) {
  try {
    storage()?.setItem(storageKey, language);
  } catch {}
}

/**
 * A code block's language menu: a Base UI combobox under the block's language button, searching as
 * you type. Needs `codeBlock.views()`. Styled as the other menus, by the --editor-menu-* tokens
 * (surface, rows, highlight, motion), and its own --editor-language-* ones: its width, height and
 * gap from the button, the search field, rows and check.
 *
 * It is Base UI's combobox rather than your shadcn/ui `combobox`: its field is in the popup, not
 * the trigger, which shadcn/ui's `ComboboxContent` and `ComboboxInput` don't compose, and the popup
 * portals into the editor's container, which `ComboboxContent` doesn't pass on.
 */
export function CodeLanguageMenu({
  languages,
  onPick = rememberCodeLanguage,
  className,
  ...props
}: Omit<ComponentProps<typeof Combobox.Popup>, "children"> & {
  /** The languages offered, in order. Default `codeLanguages` from `@editor-components/code-block`. */
  languages?: readonly CodeLanguage[] | undefined;
  /** Hears each choice, to start the next block in it. Default `rememberCodeLanguage`. */
  onPick?: ((language: string) => void) | undefined;
}) {
  const menu = useCodeLanguageMenu({ languages, onPick });
  const container = usePortalContainer();
  const say = usePhrase();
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
        if (!next && menu.open) menu.close({ focus: reason === "escape-key" });
      }}
      autoHighlight
    >
      <Combobox.Portal container={container}>
        <Combobox.Positioner
          anchor={menu.anchor}
          side="bottom"
          align="start"
          // The gap is the popup's margin, --editor-language-menu-offset.
          sideOffset={0}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Combobox.Popup
            data-slot="code-language-menu"
            aria-label={say("Languages")}
            {...props}
            className={cn(
              "data-[side=bottom]:mt-(--editor-language-menu-offset) data-[side=top]:mb-(--editor-language-menu-offset)",
              "flex max-h-[min(var(--available-height),var(--editor-language-menu-max-height,15rem))] w-[min(var(--editor-language-menu-width),var(--available-width))] flex-col overflow-hidden font-editor outline-none",
              "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
              menuMotion,
              className,
            )}
          >
            <Combobox.Input
              autoFocus
              aria-label={say("Search languages")}
              placeholder={say("Search for a language…")}
              data-slot="code-language-menu-search"
              className="m-[var(--editor-language-search-margin,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline)_0)] h-(--editor-language-search-height) flex-none rounded-[var(--editor-language-search-radius,var(--editor-menu-item-radius))] bg-[var(--editor-language-search-background,color-mix(in_srgb,var(--editor-menu-highlight,var(--editor-hover))_40%,transparent))] px-(--editor-language-search-padding-x) text-[length:var(--editor-language-search-font-size,var(--editor-menu-font-size))] outline-none placeholder:text-[var(--editor-language-search-placeholder,var(--editor-menu-muted))] focus:[box-shadow:var(--editor-language-search-focus-shadow)]"
            />
            <Combobox.Empty className="flex min-h-[var(--editor-language-item-height)] items-center px-[calc(var(--editor-menu-padding-inline)+var(--editor-language-item-padding-x))] text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden">
              {say("No languages")}
            </Combobox.Empty>
            <Combobox.List className="flex min-h-0 flex-1 flex-col gap-(--editor-menu-item-spacing) overflow-y-auto overscroll-contain py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) [scrollbar-width:thin] empty:hidden">
              {(l: CodeLanguage) => <LanguageItem key={l.id || "plain"} language={l} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

/** A language's row, checked while it is the block's. */
function LanguageItem({ language }: { language: CodeLanguage }) {
  return (
    <Combobox.Item
      data-slot="code-language-menu-item"
      value={language}
      className="flex min-h-[var(--editor-language-item-height)] flex-none cursor-default select-none items-center gap-2 rounded-editor-menu-item px-[var(--editor-language-item-padding-x)] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
    >
      <span className="flex-1 truncate">{language.label}</span>
      <Combobox.ItemIndicator>
        <EditorIcons.check aria-hidden className="size-[var(--editor-language-check-size,var(--editor-icon-size-sm))] flex-none" />
      </Combobox.ItemIndicator>
    </Combobox.Item>
  );
}
