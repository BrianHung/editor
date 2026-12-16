import { type Attachment, type AttachmentFile, attachmentFilesOf, uploadProgressOf } from "@editor-components/composer";
import { useEditorView } from "@editor-components/react";
import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** The file the view holds for `attachment`: its preview and text, which come after it does. */
export function useAttachmentFile(attachment: Attachment): AttachmentFile | null {
  const view = useEditorView();
  const files = view && attachmentFilesOf(view);
  return useSyncExternalStore(
    files?.subscribe ?? noSubscribe,
    () => files?.get(attachment.id) ?? null,
    () => null,
  );
}

/** What a chip calls its file: pasted text by its first line, which both chat apps show. */
export function nameOf(attachment: Attachment, text: string | null | undefined): string {
  // Capped, as one line pasted can be a whole minified file, and the name is read out.
  return (attachment.pasted && text?.trim().split("\n", 1)[0]?.trim().slice(0, 100)) || attachment.name;
}

/**
 * How far `attachment`'s upload has got, 0 to 1, or null until it says. It reads the composer's
 * progress store beside the view (`uploadProgressOf`), not the editor's state: a tick redraws only what calls this.
 */
export function useAttachmentProgress(attachment: Attachment): number | null {
  const view = useEditorView();
  const store = view ? uploadProgressOf(view) : null;
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.get(attachment.id) ?? null,
    () => null,
  );
}
