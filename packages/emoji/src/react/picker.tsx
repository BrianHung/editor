import { insertEmoji } from "@editor-components/emoji";
import { useEditorView } from "@editor-components/react";
import { type EmojiPickerRootProps, type EmojiSelection, EmojiPicker as Parts } from "emoji-components";
import type { EditorView } from "prosemirror-view";
import { forwardRef } from "react";
import { useEditorEmojiStore } from "./store";

/** Props for `EmojiPicker.Root`. */
export interface EmojiPickerProps extends Omit<EmojiPickerRootProps, "onSelect" | "frequent"> {
  /**
   * A "Frequently used" section first, of the emoji picked most and most recently here, in the `:`
   * menu and by `:shortcode:`. emoji-components keeps them in `localStorage`; wrap the editor in its
   * `EmojiProvider` with `frequents` and `onFrequentsChange` to keep them elsewhere. A number is how
   * many it shows. Defaults to `true`, 16 of them; `false` leaves the section out.
   */
  recents?: boolean | number;
  /** Do what was picked. Defaults to inserting the emoji at the editor's selection. */
  onSelect?: (selection: EmojiSelection, view: EditorView) => void;
}

/**
 * emoji-components' picker root, inserting what is picked into the editor it is inside. Compose it
 * from the other `EmojiPicker` parts: `SearchInput`, `CategoryNav`, `Viewport`, `SkinTone`, `Preview`.
 */
const Root = forwardRef<HTMLElement, EmojiPickerProps>(function EmojiPickerRoot({ recents = true, onSelect, ...props }, ref) {
  const view = useEditorView();
  useEditorEmojiStore();
  return (
    <Parts.Root
      {...props}
      ref={ref}
      frequent={recents === true ? 16 : recents}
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
