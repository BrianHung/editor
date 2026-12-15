import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { openCompletionWith } from "@editor-components/autocomplete";
import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor, useCommand, useEditorState } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger, useMenuFocus } from "@/components/ui/editor-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { defineMessage, MessageComposer } from "@/components/message-composer";
import { useFilePicker } from "@/lib/file-picker";
import { demoUpload } from "@/lib/upload";

const people = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
  { id: "alan", name: "Alan Turing", detail: "Research" },
];

const MODELS = ["Fast", "Balanced", "Thorough"];

/** A message box's editor: the composer's behaviour, with a tray of files or without, and a message's text. */
const useMessage = (attachments = false) => React.useState(() => union(defineComposer({ attachments }), defineMessage()))[0];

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
export function MessageComposerDemo() {
  const [model, setModel] = React.useState("Balanced");
  const [messages, setMessages] = React.useState<string[]>([]);
  const message = useMessage(true);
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
          <MentionMenu people={people} />
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}

const TONES = ["Plain", "Friendly", "Formal"];

/** A control of the app's own, anywhere in the box: a select that reads the text's length through the editor's hooks. */
function ToneSelect({ value, onChange }: { value: string; onChange: (tone: string) => void }) {
  const words = useEditorState((state) => state.doc.textContent.split(/\s+/).filter(Boolean).length);
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {words} {words === 1 ? "word" : "words"} ·
      <select aria-label="Tone" value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md bg-transparent py-1 text-foreground">
        {TONES.map((tone) => (
          <option key={tone}>{tone}</option>
        ))}
      </select>
    </label>
  );
}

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

export function CustomControlsDemo() {
  const [tone, setTone] = React.useState("Plain");
  const [sent, setSent] = React.useState<string[]>([]);
  const message = useMessage();
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {sent.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ))}
      <Editor.Root extension={message}>
        <MessageComposer placeholder="Write a reply" onSend={({ text }) => setSent((s) => [...s, `${text} (${tone})`])}>
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <SlashButton />
            </MessageComposer.Start>
            <MessageComposer.End className="gap-2">
              <ToneSelect value={tone} onChange={setTone} />
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
          <SlashMenu />
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}

const ANCHORS = [
  { value: "caret", label: "Caret" },
  { value: "box", label: "Box" },
  { value: "element", label: "Element" },
] as const;
type Anchor = (typeof ANCHORS)[number]["value"];

/**
 * Where the `/` and `@` menus open: at the caret, above the whole box at its edge (as Slack's and
 * Claude's do), or against an element of the app's, here the strip above the box.
 */
export function MenuAnchorDemo() {
  const [anchor, setAnchor] = React.useState<Anchor>("caret");
  const [strip, setStrip] = React.useState<HTMLDivElement | null>(null);
  const message = useMessage();
  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pt-40">
      <div ref={setStrip} data-testid="anchor-element" className="flex items-center justify-between gap-2 self-end rounded-lg border border-dashed px-2 py-1">
        <span className="text-muted-foreground text-xs">Menus open against</span>
        <ToggleGroup
          aria-label="Menus open against"
          value={[anchor]}
          onValueChange={(value) => value[0] && setAnchor(value[0] as Anchor)}
          className="flex gap-0.5"
        >
          {ANCHORS.map((a) => (
            <Toggle key={a.value} value={a.value} className="rounded-md px-2 py-0.5 text-xs data-pressed:bg-muted">
              {a.label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      <Editor.Root extension={message}>
        <MessageComposer placeholder="Type / or @" menuAnchor={anchor === "element" ? (strip ?? "caret") : anchor}>
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start />
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
          <SlashMenu />
          <MentionMenu people={people} />
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}

/** A button of the app's own that picks files for the tray, through `useComposer().addFiles`. */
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

const upload = demoUpload();

/**
 * Files in a tray above the text: paste or drop them, or pick them with the button. Each uploads as
 * it goes in, and the message goes out once they are all in. From the start of the text, ← goes
 * into the tray and Backspace removes the file there. A file named `fail…` fails once, for Retry.
 */
export function AttachmentsDemo() {
  const [sent, setSent] = React.useState<{ text: string; files: string[] }[]>([]);
  const message = useMessage(true);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {sent.map((message, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} data-testid="sent" className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {[message.text, ...message.files.map((name) => `📎 ${name}`)].filter(Boolean).join("\n")}
        </p>
      ))}
      <Editor.Root extension={message}>
        <MessageComposer
          placeholder="Message, or paste a file"
          upload={upload}
          onSend={({ text, attachments }) => setSent((s) => [...s, { text, files: attachments.map((a) => a.file.name) }])}
        >
          <MessageComposer.Attachments />
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <AttachButton />
            </MessageComposer.Start>
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}
