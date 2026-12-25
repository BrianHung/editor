import { autocompletion } from "@editor-components/autocomplete";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import type { MediaUploader } from "@editor-components/media";
import { Editor, keepFocus, useCommand } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { type Mentionable, MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer } from "@/components/message-composer";

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
  { id: "alan", kind: "person", label: "Alan Turing", detail: "Research" },
];

/** Where your storage puts a file; here, the page keeps it as a blob: URL. */
const upload: MediaUploader = async (file) => ({ src: URL.createObjectURL(file) });

const MODELS = ["Fast", "Balanced", "Thorough"];

/**
 * The app's own model dropdown, placed in the box like any other child: a Base UI menu of the app's,
 * not a part of the composer. Sending reads it.
 */
function ModelDropdown({ value, onChange }: { value: string; onChange: (model: string) => void }) {
  // A pick closes the menu and puts focus back in the text.
  return (
    <EditorMenu>
      <EditorMenuTrigger
        aria-label={`Model: ${value}`}
        className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-muted-foreground text-sm hover:bg-muted"
      >
        {value}
        <EditorIcons.chevronDown aria-hidden className="size-3.5" />
      </EditorMenuTrigger>
      <EditorMenuContent side="top" align="end" className="w-40">
        <EditorMenuRadioGroup value={value} onValueChange={(model) => onChange(model as string)}>
          {MODELS.map((model) => (
            <EditorMenuRadioItem key={model} value={model}>
              {model}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** A button of the app's own that opens the `/` menu, as typing `/` would. */
function SlashButton() {
  const run = useCommand();
  return (
    <button
      type="button"
      aria-label="Commands"
      onMouseDown={keepFocus()}
      onClick={() => run(autocompletion.openWith("/"))}
      className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
    >
      <EditorIcons.shortcuts className="size-4" />
    </button>
  );
}

/**
 * The box is a part of an editor: `Editor.Root` holds the text and the key that sends
 * (`composer()`), and everything inside `MessageComposer` is placed by you. Here the tray of files,
 * the text, a button that picks files, one that opens the `/` menu, the app's own model dropdown, and send.
 */
export function MessageComposerDemo() {
  const [model, setModel] = React.useState("Balanced");
  const [messages, setMessages] = React.useState<{ doc: SentMessage["doc"]; files: string[]; model: string }[]>([]);
  const [extension] = React.useState(() => union(composer({ attachments: true }), message()));
  const [shown] = React.useState(() => messageView());
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {messages.map(({ doc, files, model }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <Message key={i} variant="bubble" extension={shown} content={doc}>
          <Message.Content />
          {files.map((name) => (
            <span key={name} className="block text-sm">
              📎 {name}
            </span>
          ))}
          <span className="text-muted-foreground text-xs">{model}</span>
        </Message>
      ))}
      <Editor.Root extension={extension}>
        <MessageComposer
          placeholder="Message"
          upload={upload}
          onSend={({ doc, attachments }) => setMessages((m) => [...m, { doc, files: attachments.map((a) => a.file.name), model }])}
        >
          <MessageComposer.Attachments />
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <MessageComposer.Attach />
              <SlashButton />
            </MessageComposer.Start>
            <MessageComposer.End className="gap-1">
              <ModelDropdown value={model} onChange={setModel} />
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
          <SlashMenu />
          <MentionMenu sections={[{ items: people }]} />
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}
