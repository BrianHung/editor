import { openCompletionWith } from "@editor-components/autocomplete";
import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import type { MediaUpload } from "@editor-components/media";
import { Editor, useCommand } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger, useMenuFocus } from "@/components/ui/editor-menu";
import { type Mentionable, MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { defineMessage, MessageComposer, useFilePicker } from "@/components/message-composer";

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
  { id: "alan", kind: "person", label: "Alan Turing", detail: "Research" },
];

/** Where your storage puts a file; here, the page keeps it as a blob: URL. */
const upload: MediaUpload = async (file) => ({ src: URL.createObjectURL(file) });

const MODELS = ["Fast", "Balanced", "Thorough"];

/**
 * The app's own model dropdown, placed in the box like any other child: a Base UI menu of the app's,
 * not a part of the composer. Sending reads it.
 */
function ModelDropdown({ value, onChange }: { value: string; onChange: (model: string) => void }) {
  // A pick closes the menu and puts focus back in the text.
  const focus = useMenuFocus();
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <EditorMenuTrigger
        aria-label={`Model: ${value}`}
        className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-muted-foreground text-sm hover:bg-muted"
      >
        {value}
        <EditorIcons.chevronDown aria-hidden className="size-3" />
      </EditorMenuTrigger>
      <EditorMenuContent side="top" align="end" className="w-40" finalFocus={focus.finalFocus}>
        <EditorMenuRadioGroup value={value} onValueChange={(model) => onChange(model as string)}>
          {MODELS.map((model) => (
            <EditorMenuRadioItem key={model} value={model} closeOnClick>
              {model}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * The box is a part of an editor: `Editor.Root` holds the text and the key that sends
 * (`defineComposer()`), and everything inside `MessageComposer` is placed by you. Here the tray of files, the text, a button that picks files, one that
 * opens the `/` menu, the app's own model dropdown, and send.
 */
/** A button of the app's own that opens the `/` menu, as typing `/` would. */
function SlashButton() {
  const run = useCommand();
  return (
    <button
      type="button"
      aria-label="Commands"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => run(openCompletionWith("/"))}
      className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
    >
      <EditorIcons.shortcuts className="size-4" />
    </button>
  );
}

/** A button of the app's own that picks files for the tray: `useFilePicker` adds them through `useComposer().addFiles`. */
function AttachButton() {
  const [pick, input] = useFilePicker();
  return (
    <>
      <button
        type="button"
        aria-label="Attach files"
        onMouseDown={(e) => e.preventDefault()}
        onClick={pick}
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
      >
        <EditorIcons.plus className="size-4" />
      </button>
      {input}
    </>
  );
}

/**
 * The box is a part of an editor: `Editor.Root` holds the text and the key that sends
 * (`defineComposer()`), and everything inside `MessageComposer` is placed by you. Here the tray of files, the text, a button that picks files, one that
 * opens the `/` menu, the app's own model dropdown, and send.
 */
export function MessageComposerDemo() {
  const [model, setModel] = React.useState("Balanced");
  const [messages, setMessages] = React.useState<string[]>([]);
  const [message] = React.useState(() => union(defineComposer({ attachments: true }), defineMessage()));
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {messages.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ))}
      <Editor.Root extension={message}>
        <MessageComposer
          placeholder="Message"
          upload={upload}
          onSend={({ text, attachments }) =>
            setMessages((m) => [...m, [text, ...attachments.map((a) => `📎 ${a.file.name}`), `(${model})`].filter(Boolean).join("\n")])
          }
        >
          <MessageComposer.Attachments />
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <AttachButton />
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
