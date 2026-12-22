"use client";

import { setCodeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { toggleCode } from "@editor-components/extensions/code";
import { heading } from "@editor-components/extensions/heading";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { toggleStrike } from "@editor-components/extensions/strike";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { BlockTypeButton, CodeBlockButton, FormattingToolbar, MarkButtons, QuoteButton, ToolbarSeparator } from "@/components/ui/formatting-toolbar";
import { StylePortal } from "@/components/ui/style-portal";

// What a message holds, in the box and once sent: `*bold*` and `_italic_` as chat apps write them.
const TEXT: MessageOptions = { inlineSyntax: "chat" };
const VIEW = messageView(TEXT);

const extension = union(
  // Enter sends, Shift+Enter starts a line, and Enter in a list starts the next item.
  composer(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  composer.continueListOnSend(),
  // The keys for strike, code and a code block, moved to where chat apps have them.
  toggleStrike.keys(["Mod-Shift-x"]),
  toggleCode.keys(["Mod-Shift-c"]),
  setCodeBlock.keys(["Mod-Alt-Shift-c"]),
  message(TEXT),
  heading(),
  horizontalRule(),
);

/** Formatting, folded behind `Aa` until it is asked for or the text is formatted. */
function Formatting() {
  return (
    <FormattingToolbar collapsible>
      <MarkButtons marks={["strong", "em", "underline", "strike"]} />
      <ToolbarSeparator />
      <BlockTypeButton id="numbered-list" label="Ordered list" />
      <BlockTypeButton id="bulleted-list" />
      <ToolbarSeparator />
      <QuoteButton label="Blockquote" />
      <MarkButtons marks={["code"]} />
      <CodeBlockButton />
      <BlockTypeButton id="divider" />
    </FormattingToolbar>
  );
}

/** The box. */
function Box({ onSend }: { onSend: (message: SentMessage) => void }) {
  return (
    <MessageComposer placeholder="Message #general" onSend={onSend}>
      <MessageComposer.Content className="min-h-[38.5px] py-2" />
      <MessageComposer.Footer className="p-1.5">
        <MessageComposer.Start>
          <Formatting />
        </MessageComposer.Start>
        <MessageComposer.End>
          <MessageComposer.Send aria-label="Send now" />
        </MessageComposer.End>
      </MessageComposer.Footer>
    </MessageComposer>
  );
}

/** Step 2: formatting behind `Aa`, and the keys chat apps use for it. */
export function SlackComposerStep2() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="slack">
      <div data-style="slack" className="style-slack flex w-full max-w-xl flex-col gap-3">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <Box onSend={(m) => setSent((all) => [...all, m])} />
        </Editor.Root>
      </div>
    </StylePortal>
  );
}
