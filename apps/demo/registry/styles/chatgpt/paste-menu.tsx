// chatgpt's copy of registry/paste-menu.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { phrase } from "@editor-components/core";
import { type CompletionSource, completionSource, autocompletion } from "@editor-components/autocomplete";
import { link } from "@editor-components/extensions/link";
import { useEditorState, useEditorView, useExtension, usePhrase } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { type ComponentProps, type ReactNode, useEffect, useMemo } from "react";
import { AutocompleteMenu } from "@/registry/styles/chatgpt/autocomplete-menu";
import type { MenuCompletion } from "@/registry/styles/chatgpt/autocomplete-row";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** How each choice reads, in the menu's order: what extensions offer, then keeping the link. */
const CHOICES: Record<string, { label: string; icon: ReactNode }> = {
  mention: { label: "Mention", icon: <EditorIcons.at className="size-3.5" /> },
  link: { label: "URL", icon: <EditorIcons.link className="size-3.5" /> },
  bookmark: { label: "Bookmark", icon: <EditorIcons.bookmark className="size-3.5" /> },
  embed: { label: "Embed", icon: <EditorIcons.videoEmbed className="size-3.5" /> },
};
const ORDER = Object.keys(CHOICES);
const rank = (kind: string) => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);

/** The pasted link's choices, as a list the autocomplete menu shows under it. */
const pasteSource: CompletionSource<MenuCompletion> = (ctx) => {
  const kinds = link.pasteChoicesOf(ctx.state);
  const pasted = kinds.length ? link.pastedOf(ctx.state) : null;
  if (!pasted) return null;
  return {
    from: pasted.from,
    to: pasted.to,
    filter: false,
    options: [...kinds]
      .sort((a, b) => rank(a) - rank(b))
      .map((kind) => ({
        label: phrase(ctx.state, CHOICES[kind]?.label ?? kind),
        section: "Paste as",
        icon: CHOICES[kind]?.icon,
        apply: (view) => {
          link.pasteAs(kind, pasted)(view.state, view.dispatch);
          view.focus();
        },
      })),
  };
};

/**
 * The menu under a web address just pasted over no selection: Mention (with
 * `mentions({ resolveLink })`), URL to keep the link, and, for a link alone on its line,
 * Bookmark and Embed (with `embed()`, Embed when a provider takes it). The arrows move, Enter
 * picks, and Escape or typing on keeps the link. On Autocomplete Menu, a listbox the text keeps
 * focus over; `link.pasteChoice` from `@editor-components/extensions/link` is what it offers.
 */
export function PasteMenu({ className, ...props }: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "menu" | "aria-label" | "children">) {
  const view = useEditorView();
  const pasted = useEditorState(link.pastedOf, shallowEqual);
  const say = usePhrase();
  useExtension(useMemo(() => completionSource.of(pasteSource), []));
  // A paste opens the list, as a key asking for it would: in a microtask, as an effect of the paste's
  // render runs inside React's commit, which the dispatch would flush in the middle of.
  useEffect(() => {
    if (!pasted || !view) return;
    queueMicrotask(() => {
      if (!view.isDestroyed && link.pasteChoicesOf(view.state).length) autocompletion.open(view.state, view.dispatch, view);
    });
  }, [pasted, view]);
  return (
    <AutocompleteMenu<MenuCompletion>
      data-slot="paste-menu"
      aria-label={say("Paste as")}
      trigger="http"
      menu="paste"
      className={cn("w-50", className)}
      {...props}
    />
  );
}
