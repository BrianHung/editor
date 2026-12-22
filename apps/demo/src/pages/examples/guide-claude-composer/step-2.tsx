"use client";

import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { markdownMarks } from "@editor-components/extensions/markdown-marks";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { StylePortal } from "@/components/ui/style-portal";

const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code"],
  // ``` and a space (or ```lang and Shift+Enter) start a code block with a line after it; Tab leaves the box.
  code: { fenceOn: "space", lineAfterFence: true, indentUnit: null },
  leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
  // One ⌘Z takes back a word.
  history: { group: history.grouping.word },
};
const VIEW = messageView(TEXT);

const extension = union(
  composer(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  message(TEXT),
  // **bold** and *italic* show their asterisks while the caret is in them.
  markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
);

/** Step 2: `**bold**` keeps its asterisks while the caret is in it, and ``` and a space start a code block. */
export function ClaudeComposerStep2() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="claude">
      <div data-style="claude" className="style-claude flex w-full max-w-xl flex-col gap-2">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="How can I help you today?" onSend={(m) => setSent((all) => [...all, m])}>
            <MessageComposer.Content />
            <MessageComposer.Footer>
              <MessageComposer.End>
                <MessageComposer.Send />
              </MessageComposer.End>
            </MessageComposer.Footer>
          </MessageComposer>
        </Editor.Root>
      </div>
    </StylePortal>
  );
}
