import { insertEmoji } from "@editor-components/emoji";
import { useEditorView } from "@editor-components/react";
import { type EmojiPickerRootProps, type EmojiSelection, EmojiPicker as Parts } from "emoji-components";
import type { EditorView } from "prosemirror-view";
import { forwardRef } from "react";
import { useEditorEmojiStore } from "./use-editor-emoji-store";

/**
 * emoji-components' picker root, inserting what is picked into the editor it is inside. Compose it
 * from the other `EmojiPicker` parts: `SearchInput`, `CategoryNav`, `Viewport`, `SkinTone`, `Preview`.
 */
const Root = forwardRef<HTMLElement, EmojiPicker.RootProps>(function EmojiPickerRoot({ frequent = 16, onSelect, ...props }, ref) {
  const view = useEditorView();
  useEditorEmojiStore();
  return (
    <Parts.Root
      {...props}
      ref={ref}
      frequent={frequent}
      onSelect={(selection) => {
        if (!view || !selection.emoji) return;
        if (onSelect) onSelect(selection, view);
        else insertEmoji(selection.emoji)(view.state, view.dispatch);
        view.focus();
      }}
    />
  );
});

/** emoji-components' `EmojiPicker` parts, with a `Root` that inserts into the editor. */
export const EmojiPicker: Omit<typeof Parts, "Root"> & { Root: typeof Root } = { ...Parts, Root };

// The parts' props by name, as every package's parts have them: `EmojiPicker.RootProps`.
export declare namespace EmojiPicker {
  /** Props for `EmojiPicker.Root`. */
  interface RootProps extends Omit<EmojiPickerRootProps, "onSelect" | "frequent"> {
    /**
     * A "Frequently used" section first, of the emoji picked most and most recently here, in the `:`
     * menu and by `:shortcode:`: how many it shows, which ones, or `false` to leave it out. Defaults to
     * 16. emoji-components keeps them in `localStorage`; wrap the editor in its `EmojiProvider` with
     * `frequents` and `onFrequentsChange` to keep them elsewhere.
     */
    frequent?: EmojiPickerRootProps["frequent"] | undefined;
    /** Do what was picked. Defaults to inserting the emoji at the editor's selection. */
    onSelect?: ((selection: EmojiSelection, view: EditorView) => void) | undefined;
  }
}
