// chatgpt's copy of registry/video-controls.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { mediaBlock } from "@editor-components/media";
import type { ComponentProps } from "react";
import { useMediaToolbar } from "@editor-components/media/react";
import {
  MediaAlignMenu,
  MediaCaptionButton,
  MediaDeleteButton,
  MediaLinkForm,
  MediaPicker,
  MediaReplaceButton,
  MediaToolbar,
  MediaUploadButton,
  MediaViewOriginal,
  mediaPickerActions,
} from "@/registry/styles/chatgpt/media-controls";

/**
 * The picker of a video block waiting for a video (or one being replaced), flush under it: Upload,
 * or a Link to a video file or a video site. A YouTube, Vimeo or Loom link makes an embed, when the
 * editor has `embed()`.
 */
export function VideoPicker({ className, ...props }: Omit<ComponentProps<typeof MediaPicker>, "picker" | "label" | "tabs" | "width">) {
  const picker = usePopup(mediaBlock.picker("video"));
  const { submit, upload } = mediaPickerActions(useEditorView(), picker);
  const say = usePhrase();
  return (
    <MediaPicker
      picker={picker}
      label={say(picker.target?.replacing ? "Replace video" : "Add a video")}
      data-slot="video-controls-picker"
      className={className}
      {...props}
      tabs={[
        {
          value: "upload",
          label: say("Upload"),
          content: <MediaUploadButton accept="video/*" label={say("Choose a video")} onFile={upload} />,
        },
        {
          value: "link",
          label: say("Link"),
          content: (
            <MediaLinkForm
              placeholder={say("Paste the video link…")}
              submitLabel={say("Embed video")}
              hint={say("Works with YouTube, Vimeo, Loom and video files.")}
              error={say("Paste a link to a video file, or to YouTube, Vimeo or Loom.")}
              onSubmit={submit}
            />
          ),
        },
      ]}
    />
  );
}

/**
 * The toolbar of a video, in its top corner while the pointer is on it or it is selected:
 * alignment and size, caption (⌘⌥M), the original file, replace and delete. Media Controls' parts,
 * on Base UI.
 * With `breakout`, its placements include Wide and Full width (its `layout`), for a page with room past its text column.
 */
export function VideoToolbar({
  className,
  breakout = false,
  ...props
}: Omit<ComponentProps<typeof MediaToolbar>, "toolbar" | "label" | "children"> & {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
}) {
  const toolbar = useMediaToolbar("video");
  const say = usePhrase();
  return (
    <MediaToolbar toolbar={toolbar} label={say("Video")} className={className} data-slot="video-controls-toolbar" {...props}>
      <MediaAlignMenu toolbar={toolbar} sizes breakout={breakout} />
      <MediaCaptionButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.src} />
      <MediaReplaceButton toolbar={toolbar} />
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
  );
}

/** Everything a video needs around it: the toolbar of a selected one, and the picker of one waiting. Needs `video()` from `@editor-components/media/react`. */
export function VideoControls({
  breakout = false,
}: {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
} = {}) {
  return (
    <>
      <VideoToolbar breakout={breakout} />
      <VideoPicker />
    </>
  );
}
