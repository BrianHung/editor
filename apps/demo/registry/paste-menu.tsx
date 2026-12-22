"use client";

import { phrase } from "@editor-components/core";
import { type CompletionSource, completionSource, openCompletion } from "@editor-components/autocomplete";
import { pasteLinkAs, pasteLinkChoicesOf, pastedLinkOf } from "@editor-components/extensions/link";
import { shallowEqual, useEditorState, useEditorView, useExtension, usePhrase } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useEffect, useMemo } from "react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** How each choice reads, in Notion's order: what extensions offer and keeping the link. */
const CHOICES: Record<string, { label: string; icon: ReactNode }> = {
  mention: { label: "Mention", icon: <EditorIcons.at className="size-(--editor-icon-size-sm)" /> },
  link: { label: "URL", icon: <EditorIcons.link className="size-(--editor-icon-size-sm)" /> },
  bookmark: { label: "Bookmark", icon: <EditorIcons.bookmark className="size-(--editor-icon-size-sm)" /> },
  embed: { label: "Embed", icon: <EditorIcons.videoEmbed className="size-(--editor-icon-size-sm)" /> },
};
const ORDER = Object.keys(CHOICES);
const rank = (kind: string) => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);

/** The pasted link's choices, as a list the autocomplete menu shows under it. */
const pasteSource: CompletionSource<MenuCompletion> = (ctx) => {
  const kinds = pasteLinkChoicesOf(ctx.state);
  const link = kinds.length ? pastedLinkOf(ctx.state) : null;
  if (!link) return null;
  return {
    from: link.from,
    to: link.to,
    filter: false,
    options: [...kinds]
      .sort((a, b) => rank(a) - rank(b))
      .map((kind) => ({
        label: phrase(ctx.state, CHOICES[kind]?.label ?? kind),
        section: "Paste as",
        icon: CHOICES[kind]?.icon,
        apply: (view) => {
          pasteLinkAs(kind, link)(view.state, view.dispatch);
          view.focus();
        },
      })),
  };
};

/**
 * The menu under a web address just pasted over no selection, as Notion's: Mention (with
 * `mentions({ resolveLink })`), URL to keep the link, and, for a link alone on its line,
 * Bookmark and Embed (with `embed()`, Embed when a provider takes it). The arrows move, Enter
 * picks, and Escape or typing on keeps the link. On Autocomplete Menu, a listbox the text keeps
 * focus over; `pasteLinkChoice` from `@editor-components/extensions/link` is what it offers.
 */
export function PasteMenu({ className, ...props }: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "menu" | "aria-label" | "children">) {
  const view = useEditorView();
  const link = useEditorState(pastedLinkOf, shallowEqual);
  const say = usePhrase();
  useExtension(useMemo(() => completionSource.of(pasteSource), []));
  // A paste opens the list, as a key asking for it would.
  useEffect(() => {
    if (link && view && pasteLinkChoicesOf(view.state).length) openCompletion(view.state, view.dispatch, view);
  }, [link, view]);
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
