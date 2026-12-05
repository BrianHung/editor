import { ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import type { ComponentProps } from "react";

export type EditorContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & { as?: ComponentProps<typeof ProseMirrorDoc>["as"] };

/** The editable text. Style it with `[data-slot=editor-content]`; it has no classes of its own. */
export function EditorContent(props: EditorContentProps) {
  return <ProseMirrorDoc data-slot="editor-content" {...props} />;
}
