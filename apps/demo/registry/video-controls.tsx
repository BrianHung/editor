"use client";

import { useVideoPicker, useVideoToolbar } from "@editor-components/media/react";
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
} from "@/components/ui/media-controls";

/**
 * The picker of a video block waiting for a video (or one being replaced), flush under it: Upload,
 * or a Link to a video file or a video site. A YouTube, Vimeo or Loom link makes an embed, when the
 * editor has `defineEmbed()`.
 */
export function VideoPicker({ className }: { className?: string | undefined }) {
  const picker = useVideoPicker();
  return (
    <MediaPicker
      picker={picker}
      label={picker.replacing ? "Replace video" : "Add a video"}
      className={className}
      tabs={[
        { value: "upload", label: "Upload", content: <MediaUploadButton accept="video/*" label="Choose a video" onFile={(file) => picker.upload(file)} /> },
        {
          value: "link",
          label: "Link",
          content: (
            <MediaLinkForm
              placeholder="Paste the video link…"
              submitLabel="Embed video"
              hint="Works with YouTube, Vimeo, Loom and video files."
              error="Paste a link to a video file, or to YouTube, Vimeo or Loom."
              onSubmit={picker.submit}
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
export function VideoToolbar({ className, breakout = false }: { className?: string | undefined; breakout?: boolean | undefined }) {
  const toolbar = useVideoToolbar();
  return (
    <MediaToolbar toolbar={toolbar} label="Video" className={className}>
      <MediaAlignMenu toolbar={toolbar} sizes breakout={breakout} />
      <MediaCaptionButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.src} />
      <MediaReplaceButton toolbar={toolbar} />
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
  );
}

/** Everything a video needs around it: the toolbar of a selected one, and the picker of one waiting. Needs `defineVideo()` and `defineVideoViews()` from `@editor-components/media`. */
export function VideoControls({ breakout = false }: { breakout?: boolean | undefined } = {}) {
  return (
    <>
      <VideoToolbar breakout={breakout} />
      <VideoPicker />
    </>
  );
}
