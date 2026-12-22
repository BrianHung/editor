"use client";

import { type CompletionSource, completionSource } from "@editor-components/autocomplete";
import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { keymap, Prec, union } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { markdownMarks } from "@editor-components/extensions/markdown-marks";
import { editLink } from "@editor-components/link-popover";
import { insertMention, mentions } from "@editor-components/mentions";
import { Editor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions, useFilePicker } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { StylePortal } from "@/components/ui/style-portal";

const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code"],
  // ``` and a space (or ```lang and Shift+Enter) start a code block with a line after it; Tab leaves the box.
  code: { fenceOn: "space", lineAfterFence: true, indentUnit: null },
  leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
  // One ⌘Z takes back a word.
  history: { group: history.grouping.word },
  // A skill in the text is a mention, written `/name`.
  mentions: { kinds: { ...mentions.defaultKinds, skill: { prefix: "/" } } },
};
const VIEW = messageView(TEXT);

interface Command extends MenuCompletion {
  skill?: boolean | undefined;
}

const COMMANDS: Command[] = [
  { label: "add-files", detail: "Add files from your computer" },
  { label: "research", detail: "Search the web and cite sources" },
  ...["docx", "pdf", "pptx", "xlsx"].map((name) => ({ label: name, detail: `Use the ${name} skill`, skill: true })),
];

/** `/` at a line's start or after a space: the commands and skills. A skill goes in as a mention; a command takes the query out. */
const commands: CompletionSource<Command> = (context) => {
  const at = context.trigger("/");
  if (!at) return null;
  const options = COMMANDS.map((command) => ({
    ...command,
    apply: (view: EditorView, _: unknown, from: number, to: number) => {
      if (command.skill) insertMention({ id: command.label, kind: "skill", label: command.label }, { from, to })(view.state, view.dispatch);
      else view.dispatch(view.state.tr.delete(from, to));
    },
  }));
  return { from: at.from, queryFrom: at.queryFrom, options, validFor: /^[\w-]*$/, placeholder: "Type to filter" };
};

const MODELS = ["Fast", "Smart"];

/** +: files from your computer. */
function AddMenu() {
  const [pickFiles, picker] = useFilePicker();
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" size="icon" />} aria-label="Add files, connectors, and more" className="size-8 rounded-[8px]">
        <EditorIcons.plus className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent side="bottom" align="start" className="w-60">
        <EditorMenuItem icon={<EditorIcons.attach className="size-4" />} onClick={pickFiles}>
          Add files or photos
        </EditorMenuItem>
      </EditorMenuContent>
      {picker}
    </EditorMenu>
  );
}

/** The model, under the box at its end. */
function ModelMenu() {
  const [model, setModel] = useState(MODELS[0]);
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" />} aria-label={`Model: ${model}`} className="ml-auto h-7 rounded-[8px] px-2.5 text-(--editor-muted)">
        {model}
      </EditorMenuTrigger>
      <EditorMenuContent side="bottom" align="end" className="w-40">
        <EditorMenuRadioGroup value={model} onValueChange={(value) => setModel(value as string)}>
          {MODELS.map((m) => (
            <EditorMenuRadioItem key={m} value={m} closeOnClick>
              {m}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

const extension = union(
  composer({ attachments: true }),
  // A long paste goes to the tray as a file.
  composer.pasteAsAttachment(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  // ⌘B and ⌘I do nothing, and ⌘K is the app's: the box leaves them alone.
  Prec.high(keymap.of({ "Mod-b": () => true, "Mod-i": () => true })),
  editLink.keys([]),
  completionSource.of(commands),
  message(TEXT),
  // **bold** and *italic* show their asterisks while the caret is in them.
  markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
);

/** Step 6: ⌘B and ⌘I do nothing and ⌘K goes to the app, as the box leaves them alone. */
export function ClaudeComposerStep6() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="claude">
      <div data-style="claude" className="style-claude flex w-full max-w-xl flex-col gap-2">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="How can I help you today?" onSend={(m) => setSent((all) => [...all, m])} upload={blobUpload} emoji={false}>
            <MessageComposer.Attachments className="basis-full">
              {(attachment) => (attachment.pasted ? <MessageComposer.PastedAttachment icon={null} /> : <MessageComposer.Attachment />)}
            </MessageComposer.Attachments>
            <MessageComposer.Content />
            <MessageComposer.Footer>
              <MessageComposer.Start>
                <AddMenu />
              </MessageComposer.Start>
              <MessageComposer.End>
                <MessageComposer.Send />
              </MessageComposer.End>
            </MessageComposer.Footer>
            <AutocompleteMenu trigger="/" aria-label="Commands" />
          </MessageComposer>
        </Editor.Root>
        <div className="flex px-1.5">
          <ModelMenu />
        </div>
      </div>
    </StylePortal>
  );
}
