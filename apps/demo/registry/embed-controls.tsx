"use client";

import type { ComponentProps } from "react";
import { facetValue } from "@editor-components/core";
import { embedProvider, genericProvider } from "@editor-components/embed";
import { useEmbedPicker, useEmbedToolbar } from "@editor-components/embed/react";
import { shallowEqual, useEditorState } from "@editor-components/react";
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

/** "A, B and C", or with "or": the sites the editor embeds, as people list them. */
const listed = (titles: readonly string[], and = "and") =>
  titles.length < 2 ? (titles[0] ?? "") : `${titles.slice(0, -1).join(", ")} ${and} ${titles.at(-1)}`;

/**
 * The picker under an embed waiting for a link, or one being replaced: a field for the link and a
 * button that embeds it. Its hint names the sites the editor's providers embed.
 */
export function EmbedPicker({ className, ...props }: Omit<ComponentProps<typeof MediaPicker>, "picker" | "label" | "tabs" | "width">) {
  const picker = useEmbedPicker();
  // The providers' names; the generic one, which takes any page, as "*".
  const sites = useEditorState((state) => facetValue(state, embedProvider).map((p) => (p === genericProvider ? "*" : p.title)), shallowEqual);
  const named = sites.filter((site) => site !== "*");
  const any = named.length < sites.length;
  return (
    <MediaPicker
      picker={picker}
      label={picker.replacing ? "Replace embed" : "Embed a link"}
      data-slot="embed-controls-picker"
      className={className}
      {...props}
      tabs={[
        {
          value: "link",
          label: "Link",
          content: (
            <MediaLinkForm
              initial={picker.src}
              placeholder="Paste in https://…"
              submitLabel={picker.replacing ? "Replace link" : "Embed link"}
              hint={any ? "Works with most sites that allow it." : named.length ? `Works with ${listed(named)}.` : undefined}
              error={named.length && !any ? `This link can't be embedded. Try one from ${listed(named, "or")}.` : "This link can't be embedded."}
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
export function EmbedToolbar({
  className,
  breakout = false,
  ...props
}: Omit<ComponentProps<typeof MediaToolbar>, "toolbar" | "label" | "children"> & {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
}) {
  const toolbar = useEmbedToolbar();
  const original = toolbar.provider ? `View on ${toolbar.provider}` : "View original";
  return (
    <MediaToolbar
      toolbar={toolbar}
      label={toolbar.kind === "bookmark" ? "Bookmark" : "Embed"}
      className={className}
      data-slot="embed-controls-toolbar"
      {...props}
    >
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
export function EmbedControls({
  breakout = false,
}: {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
} = {}) {
  return (
    <>
      <EmbedToolbar breakout={breakout} />
      <EmbedPicker />
    </>
  );
}
