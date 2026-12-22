"use client";

import { type CompletionSource, completionSource } from "@editor-components/autocomplete";
import { setCodeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { emojiCompletions } from "@editor-components/emoji";
import { toggleCode } from "@editor-components/extensions/code";
import { heading } from "@editor-components/extensions/heading";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { toggleStrike } from "@editor-components/extensions/strike";
import { editLink } from "@editor-components/link-popover";
import { mentions } from "@editor-components/mentions";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { blobUpload, people } from "@/components/sample-data";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import {
  BlockTypeButton,
  CodeBlockButton,
  FormattingToolbar,
  LinkButton,
  MarkButtons,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
} from "@/components/ui/formatting-toolbar";
import { LinkDialog } from "@/components/ui/link-dialog";
import { applyMention, MentionMenu } from "@/components/ui/mention-menu";
import { StylePortal } from "@/components/ui/style-portal";

// What a message holds, in the box and once sent: `*bold*` and `_italic_` as chat apps write them,
// and `#channel` mentions beside `@person`.
const TEXT: MessageOptions = { inlineSyntax: "chat", mentions: { kinds: { ...mentions.defaultKinds, channel: { prefix: "#" } } } };
const VIEW = messageView(TEXT);

const CHANNELS = ["announcements", "design", "general", "random"];

// `#` lists the channels; a pick is a channel mention.
const channels: CompletionSource<MenuCompletion> = (context) => {
  const at = context.trigger("#");
  if (!at) return null;
  const options = CHANNELS.map((name) => ({ label: name, apply: applyMention({ id: name, kind: "channel", label: name }) }));
  return { from: at.from, queryFrom: at.queryFrom, options, validFor: /^[\w-]*$/ };
};

const extension = union(
  // Enter sends, Shift+Enter starts a line, and Enter in a list starts the next item.
  composer({ attachments: true }),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  composer.continueListOnSend(),
  // The keys for strike, code and a code block and a link, moved to where chat apps have them.
  toggleStrike.keys(["Mod-Shift-x"]),
  toggleCode.keys(["Mod-Shift-c"]),
  setCodeBlock.keys(["Mod-Alt-Shift-c"]),
  editLink.keys(["Mod-Shift-u"]),
  completionSource.of(channels),
  // `:smi` lists the shortest shortcodes first: smile, then smiley.
  emojiCompletions({ rank: "shortest" }),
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
      <LinkButton onLink={(view) => editLink(view.state, view.dispatch, view)} />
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
    <MessageComposer placeholder="Message #general" onSend={onSend} upload={blobUpload}>
      <MessageComposer.Content className="min-h-[38.5px] py-2" />
      <MessageComposer.Attachments className="mx-2" />
      <MessageComposer.Footer className="p-1.5">
        <MessageComposer.Start>
          <MessageComposer.Attach aria-label="Attach" />
          <EmojiPickerButton aria-label="Emoji" className={toolbarButton}>
            <EditorIcons.emoji className="size-[18px]" />
          </EmojiPickerButton>
          <Formatting />
        </MessageComposer.Start>
        <MessageComposer.End>
          <MessageComposer.Send aria-label="Send now" />
        </MessageComposer.End>
      </MessageComposer.Footer>
      <MentionMenu sections={[{ items: people }]} />
      <AutocompleteMenu trigger="#" aria-label="Channels" />
      <LinkDialog />
    </MessageComposer>
  );
}

/** Step 6: files attached, pasted or dropped wait under the text until sent. */
export function SlackComposerStep6() {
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
