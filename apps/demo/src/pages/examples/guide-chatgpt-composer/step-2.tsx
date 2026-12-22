"use client";

import { codeBlock } from "@editor-components/code-block";
import { codeHighlights, cssVariablesTheme } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { guessLanguage } from "@/components/guess-language";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { StylePortal } from "@/components/ui/style-portal";

// Lists, quotes, code and headings; Tab in code is a tab, and a closing ``` or ↓ at the end leaves it.
const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code", "heading"],
  code: { indentUnit: "\t" },
  leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
};
const VIEW = messageView(TEXT);

const extension = union(
  composer(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  message(TEXT),
  // A fence names no language here: the code is highlighted as what it looks like.
  codeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
);

/** Step 2: Markdown as you type, and code highlighted as what it looks like. */
export function ChatGPTComposerStep2() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="chatgpt">
      <div data-style="chatgpt" className="style-chatgpt flex w-full max-w-xl flex-col gap-4">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="Ask anything" onSend={(m) => setSent((all) => [...all, m])}>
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
