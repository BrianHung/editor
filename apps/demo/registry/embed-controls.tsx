"use client";

import { useEmbedPicker, useEmbedToolbar } from "@editor-components/embed/react";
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

/**
 * Everything embeds and bookmarks need around them: the toolbar of a selected one and the picker of
 * one waiting. Paste Menu offers a pasted link as a bookmark or an embed.
 */
export function EmbedControls({ breakout = false }: { breakout?: boolean } = {}) {
  return (
    <>
      <EmbedToolbar breakout={breakout} />
      <EmbedPicker />
    </>
  );
}
