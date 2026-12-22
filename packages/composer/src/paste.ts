import { type Extension, isEditable, plugins, Prec } from "@editor-components/core";
import { leafText } from "@editor-components/core/internal";

import { Plugin } from "prosemirror-state";
import { attachText, pastedFile } from "./commands";
import { handlersOf } from "./handlers";

/** Options for `pasteAsAttachment`. */
export interface PasteAsAttachmentOptions {
  /**
   * How long pasted text must be to go to the tray, in characters: 5,000 by default, about where
   * chat boxes that do this switch (between 4,000 and 10,000).
   */
  minLength?: number | undefined;
}

export function pasteAsAttachment({ minLength = 5000 }: PasteAsAttachmentOptions = {}): Extension {
  // Before the text's own paste handling (Markdown, code from an editor, at high priority), which would
  // take it inline, whatever order the extensions come in.
  return Prec.highest(
    plugins.of(
      new Plugin({
        props: {
          handlePaste(view, event, slice) {
            const data = event.clipboardData;
            const table = !view.state.schema.nodes.table && /<table[\s>]/i.test(data?.getData("text/html") ?? "");
            const text = table ? slice.content.textBetween(0, slice.content.size, "\n", leafText) : (data?.getData("text/plain") ?? "");
            if (text.length < minLength || !isEditable(view.state)) return false;
            const { onFiles } = handlersOf(view);
            if (!onFiles) return attachText(text)(view.state, view.dispatch, view);
            const file = pastedFile(text, view);
            if (file) onFiles([file]);
            return !!file;
          },
        },
      }),
    ),
  );
}
