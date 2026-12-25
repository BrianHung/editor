// chatgpt's copy of registry/embed-controls.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import type { ComponentProps } from "react";

import { embedProvider, embed } from "@editor-components/embed";
import { useMediaToolbar } from "@editor-components/media/react";
import { useEditorState, useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { mediaBlock } from "@editor-components/media";
import { shallowEqual } from "@editor-components/react/utils";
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
  mediaPickerActions,
} from "@/registry/styles/chatgpt/media-controls";

/** "A, B and C", or "A, B or C": the sites the editor embeds, listed as the reader's language lists them. */
const listed = (titles: readonly string[], type: "conjunction" | "disjunction" = "conjunction") => new Intl.ListFormat(undefined, { type }).format(titles);

/**
 * The picker under an embed waiting for a link, or one being replaced: a field for the link and a
 * button that embeds it. Its hint names the sites the editor's providers embed.
 */
export function EmbedPicker({ className, ...props }: Omit<ComponentProps<typeof MediaPicker>, "picker" | "label" | "tabs" | "width">) {
  const picker = usePopup(mediaBlock.picker("embed"));
  const { submit } = mediaPickerActions(useEditorView(), picker);
  // The providers' names; the generic one, which takes any page, as "*".
  const sites = useEditorState((state) => embedProvider.get(state).map((p) => (p === embed.genericProvider ? "*" : p.title)), shallowEqual);
  const named = sites.filter((site) => site !== "*");
  const any = named.length < sites.length;
  const say = usePhrase();
  return (
    <MediaPicker
      picker={picker}
      label={say(picker.target?.replacing ? "Replace embed" : "Embed a link")}
      data-slot="embed-controls-picker"
      className={className}
      {...props}
      tabs={[
        {
          value: "link",
          label: say("Link"),
          content: (
            <MediaLinkForm
              initial={picker.target?.src ?? ""}
              placeholder={say("Paste in https://…")}
              submitLabel={say(picker.target?.replacing ? "Replace link" : "Embed link")}
              hint={any ? say("Works with most sites that allow it.") : named.length ? say("Works with $1.", listed(named)) : undefined}
              error={
                named.length && !any ? say("This link can't be embedded. Try one from $1.", listed(named, "disjunction")) : say("This link can't be embedded.")
              }
              onSubmit={submit}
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
  const toolbar = useMediaToolbar(["embed", "bookmark"]);
  const say = usePhrase();
  const original = toolbar.provider ? say("View on $1", toolbar.provider) : say("View original");
  return (
    <MediaToolbar
      toolbar={toolbar}
      label={say(toolbar.type === "bookmark" ? "Bookmark" : "Embed")}
      className={className}
      data-slot="embed-controls-toolbar"
      {...props}
    >
      {toolbar.type === "embed" && <MediaAlignMenu toolbar={toolbar} breakout={breakout} />}
      <MediaCaptionButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.src} label={original} />
      {toolbar.convertsTo && (
        <MediaToolbarButton label={say(toolbar.type === "embed" ? "Show as bookmark" : "Show as embed")} onClick={toolbar.convert}>
          {toolbar.type === "embed" ? <EditorIcons.convert className="size-3.5" /> : <EditorIcons.videoEmbed className="size-3.5" />}
        </MediaToolbarButton>
      )}
      {toolbar.type === "embed" && <MediaReplaceButton toolbar={toolbar} />}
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
