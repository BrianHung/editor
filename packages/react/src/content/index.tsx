import { ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import type { ComponentProps } from "react";

/** Props for `Editor.Content`: `ProseMirrorDoc`'s. */
export type EditorContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & { as?: ComponentProps<typeof ProseMirrorDoc>["as"] };

/**
 * The editable text: `role="textbox"` with `aria-multiline`, which lets a menu point its
 * `aria-activedescendant` at an option while focus stays here. Style it with
 * `[data-slot=editor-content]`; it has no classes of its own.
 */
export function EditorContent(props: EditorContentProps) {
  return <ProseMirrorDoc role="textbox" aria-multiline="true" data-slot="editor-content" {...props} />;
}
