"use client";

import type { ComponentProps } from "react";
import { facetValue } from "@editor-components/core";
import { embedProvider, embed } from "@editor-components/embed";
import { useEmbedPicker, useEmbedToolbar } from "@editor-components/embed/react";
import { shallowEqual, useEditorState, usePhrase } from "@editor-components/react";
import { EditorIcons } from "@/lib/editor-icons";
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
  const sites = useEditorState((state) => facetValue(state, embedProvider).map((p) => (p === embed.genericProvider ? "*" : p.title)), shallowEqual);
  const named = sites.filter((site) => site !== "*");
  const any = named.length < sites.length;
  const say = usePhrase();
  return (
    <MediaPicker
      picker={picker}
      label={say(picker.replacing ? "Replace embed" : "Embed a link")}
      data-slot="embed-controls-picker"
      className={className}
      {...props}
      tabs={[
        {
          value: "link",
          label: say("Link"),
          content: (
            <MediaLinkForm
              initial={picker.src}
              placeholder={say("Paste in https://…")}
              submitLabel={say(picker.replacing ? "Replace link" : "Embed link")}
              hint={any ? say("Works with most sites that allow it.") : named.length ? say("Works with $1.", listed(named, say("and"))) : undefined}
              error={
                named.length && !any ? say("This link can't be embedded. Try one from $1.", listed(named, say("or"))) : say("This link can't be embedded.")
              }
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
  const say = usePhrase();
  const original = toolbar.provider ? say("View on $1", toolbar.provider) : say("View original");
  return (
    <MediaToolbar
      toolbar={toolbar}
      label={say(toolbar.kind === "bookmark" ? "Bookmark" : "Embed")}
      className={className}
      data-slot="embed-controls-toolbar"
      {...props}
    >
      {toolbar.kind === "embed" && <MediaAlignMenu toolbar={toolbar} breakout={breakout} />}
      <MediaCaptionButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.url} label={original} />
      {toolbar.canConvert && (
        <MediaToolbarButton label={say(toolbar.kind === "embed" ? "Show as bookmark" : "Show as embed")} onClick={toolbar.convert}>
          {toolbar.kind === "embed" ? (
            <EditorIcons.convert className="size-(--editor-icon-size-sm)" />
          ) : (
            <EditorIcons.videoEmbed className="size-(--editor-icon-size-sm)" />
          )}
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
