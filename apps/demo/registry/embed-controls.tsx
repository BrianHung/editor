"use client";

import { type CompletionSource, completionSources, openCompletion } from "@editor-components/autocomplete";
import { type PasteAs, pasteAs, pasteChoicesOf, pastedLinkOf } from "@editor-components/embed";
import { useEmbedPicker, useEmbedToolbar, usePastedLink } from "@editor-components/embed/react";
import { useEditorView, useExtension } from "@editor-components/react";
import { type ReactNode, useEffect, useMemo } from "react";
import { AutocompleteMenu, type MenuCompletion } from "@/components/ui/autocomplete-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import {
  MediaAlignMenu,
  MediaCaptionButton,
  MediaDeleteButton,
  MediaLinkForm,
  MediaPicker,
  MediaReplaceButton,
  MediaToolbar,
  MediaToolbarButton,
  MediaViewOriginal,
} from "@/components/ui/media-controls";
import { cn } from "@/lib/utils";

/** The picker under an embed waiting for a link, or one being replaced: a field for the link and a button that embeds it. */
export function EmbedPicker({ className }: { className?: string }) {
  const picker = useEmbedPicker();
  return (
    <MediaPicker
      picker={picker}
      label={picker.replacing ? "Replace embed" : "Embed a link"}
      className={className}
      tabs={[
        {
          value: "link",
          label: "Link",
          content: (
            <MediaLinkForm
              initial={picker.src}
              placeholder="Paste in https://…"
              submitLabel={picker.replacing ? "Replace link" : "Embed link"}
              hint="Works with YouTube, Vimeo, Loom, Figma, Google Maps and more."
              error="This link can't be embedded. Try one from YouTube, Vimeo, Loom, Figma, CodePen, Google Maps, Spotify or X."
              onSubmit={picker.submit}
            />
          ),
        },
      ]}
    />
  );
}

/**
 * The toolbar of an embed or bookmark, inside its top corner while the pointer is on it or it is
 * selected: alignment, caption (⌘⌥M), the original page, show as a bookmark or an embed, replace
 * and delete. Media Controls' parts, on Base UI.
 * With `breakout`, its placements include Wide and Full width (its `layout`), for a page with room past its text column.
 */
export function EmbedToolbar({ className, breakout = false }: { className?: string; breakout?: boolean }) {
  const toolbar = useEmbedToolbar();
  const original = toolbar.provider ? `View on ${toolbar.provider}` : "View original";
  return (
    <MediaToolbar toolbar={toolbar} label={toolbar.kind === "bookmark" ? "Bookmark" : "Embed"} className={className}>
      {toolbar.kind === "embed" && <MediaAlignMenu toolbar={toolbar} breakout={breakout} />}
      <MediaCaptionButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.url} label={original} />
      {toolbar.canConvert && (
        <MediaToolbarButton label={toolbar.kind === "embed" ? "Show as bookmark" : "Show as embed"} onClick={toolbar.convert}>
          {toolbar.kind === "embed" ? <EditorIcons.convert className="size-3.5" /> : <EditorIcons.videoEmbed className="size-3.5" />}
        </MediaToolbarButton>
      )}
      {toolbar.kind === "embed" && <MediaReplaceButton toolbar={toolbar} />}
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
  );
}

const PASTE_ICONS: Record<PasteAs, ReactNode> = {
  embed: <EditorIcons.videoEmbed className="size-3.5" />,
  bookmark: <EditorIcons.bookmark className="size-3.5" />,
  link: <EditorIcons.link className="size-3.5" />,
};

const VIDEO = new Set(["youtube", "vimeo", "loom"]);

/** The pasted link's choices, as a list the autocomplete menu shows under it. */
const pasteSource: CompletionSource<MenuCompletion> = (ctx) => {
  const choices = pasteChoicesOf(ctx.state);
  const link = choices.length ? pastedLinkOf(ctx.state) : null;
  if (!link) return null;
  return {
    from: link.from,
    to: link.to,
    filter: false,
    options: choices.map(({ kind, provider }) => ({
      label: kind === "embed" ? (provider && VIDEO.has(provider.name) ? "Embed video" : "Embed") : kind === "bookmark" ? "Bookmark" : "URL",
      section: "Paste as",
      icon: PASTE_ICONS[kind],
      apply: (view) => {
        pasteAs(kind, link)(view.state, view.dispatch);
        view.focus();
      },
    })),
  };
};

/**
 * The "Paste as" menu under a link just pasted on an empty line: Embed (when a provider takes it),
 * Bookmark, or URL to keep the link. The arrows move, Enter picks, Escape keeps the link. On
 * Autocomplete Menu; needs `defineEmbed()` with its default `paste: "menu"`.
 */
export function PasteMenu({ className }: { className?: string }) {
  const view = useEditorView();
  const link = usePastedLink();
  useExtension(useMemo(() => completionSources.of(pasteSource), []));
  // A paste opens the list, as a key asking for it would.
  useEffect(() => {
    if (link && view && pasteChoicesOf(view.state).length) openCompletion()(view.state, view.dispatch, view);
  }, [link, view]);
  return <AutocompleteMenu<MenuCompletion> aria-label="Paste as" trigger="http" menu="paste" className={cn("w-50", className)} />;
}

/** Everything embeds and bookmarks need around them: the toolbar of a selected one, the picker of one waiting, and the paste menu. */
export function EmbedControls({ breakout = false }: { breakout?: boolean } = {}) {
  return (
    <>
      <EmbedToolbar breakout={breakout} />
      <EmbedPicker />
      <PasteMenu />
    </>
  );
}
