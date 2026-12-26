// notion's copy of registry/code-language-menu.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { Combobox } from "@base-ui/react/combobox";
import { type CodeLanguage, codeBlock } from "@editor-components/code-block";
import { CodeBlock, useCodeBlock } from "@editor-components/code-block/react";
import type { ComponentProps } from "react";
import { EditorIcons } from "@/lib/editor-icons";
import { menuEnter, menuItem } from "@/registry/styles/notion/editor-menu";
import { EditorPositioner } from "@/components/ui/editor-popover";
import { EditorTooltip } from "@/registry/styles/notion/editor-tooltip";
import { cn } from "@/lib/utils";

/** A square button in a code block's header, 1.5rem on a side; the header lets presses through to the code, and its buttons take them. */
export const codeHeaderButton = "cn-code-language-menu-header pointer-events-auto inline-flex size-6 items-center justify-center p-0";

/** The block's language, with a chevron, opening the language menu. */
export function CodeHeaderLanguage({ className, ...props }: Omit<ComponentProps<typeof CodeBlock.LanguageButton>, "children">) {
  const { label } = useCodeBlock();
  return (
    <CodeBlock.LanguageButton data-slot="code-language" className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)} {...props}>
      {label}
      <EditorIcons.dropdown aria-hidden />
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
        {copied ? <EditorIcons.check aria-hidden className="size-4" /> : <EditorIcons.copy aria-hidden className="size-4" />}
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
        <EditorIcons.wrap aria-hidden className="size-4" />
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
/** Where nothing was picked yet, as a new block starts: highlighted, not plain text. */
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
 * you type. Needs `codeBlock.views()`. Styled as the other menus (`menuSurface`, `menuItem`),
 * with a search field above its rows.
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
  const menu = usePopup(codeBlock.languageMenu);
  const view = useEditorView();
  const say = usePhrase();
  const language = menu.target?.language ?? "";
  const offered = codeBlock.offeredLanguages(languages ?? codeBlock.languages, language);
  const value = offered.find((l) => l.id === language) ?? null;
  return (
    <Combobox.Root
      items={offered}
      value={value}
      onValueChange={(next: CodeLanguage | null, details) => {
        if (!next || !view || !menu.target) return;
        onPick(next.id);
        codeBlock.pickLanguageAt(menu.target.pos, next.id, details)(view.state, view.dispatch);
        view.focus();
      }}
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
      <EditorPositioner
        parts={Combobox}
        anchor={menu.anchor}
        side="bottom"
        align="start"
        // The gap is the popup's margin, 4px, so a style sets it from CSS.
        sideOffset={0}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
      >
        <Combobox.Popup
          data-slot="code-language-menu"
          aria-label={say("Languages")}
          {...props}
          className={cn(
            "data-[side=bottom]:mt-2 data-[side=top]:mb-2",
            "flex flex-col overflow-hidden font-sans outline-none dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] max-h-[min(var(--available-height),_20rem)] w-[min(240px,_var(--available-width))]",
            "bg-popover font-normal text-popover-foreground rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)]",
            menuEnter,
            className,
          )}
        >
          <Combobox.Input
            autoFocus
            aria-label={say("Search languages")}
            placeholder={say("Search for a language…")}
            data-slot="code-language-menu-search"
            className="h-7 flex-none text-sm outline-none m-[12px_12px_8px] rounded-[6px] bg-accent/55 px-1.5 placeholder:text-current/66 dark:placeholder:text-current/53 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]"
          />
          <Combobox.Empty className="flex min-h-7 items-center px-3 text-sm empty:hidden text-foreground/68 dark:text-foreground/59 cn-code-language-menu-empty">
            {say("No languages")}
          </Combobox.Empty>
          <Combobox.List className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain py-1 px-1 [scrollbar-width:thin] empty:hidden gap-px cn-code-language-menu-list">
            {(l: CodeLanguage) => <LanguageItem key={l.id || "plain"} language={l} />}
          </Combobox.List>
        </Combobox.Popup>
      </EditorPositioner>
    </Combobox.Root>
  );
}

/** A language's row, checked while it is the block's. */
function LanguageItem({ language }: { language: CodeLanguage }) {
  return (
    <Combobox.Item data-slot="code-language-menu-item" value={language} className={cn(menuItem, "min-h-7 flex-none")}>
      <span className="flex-1 truncate">{language.label}</span>
      <Combobox.ItemIndicator>
        <EditorIcons.check aria-hidden className="size-3.5 flex-none w-5 h-5 cn-code-language-menu-item-icon" />
      </Combobox.ItemIndicator>
    </Combobox.Item>
  );
}
