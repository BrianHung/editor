import { openSlashMenu } from "@editor-components/composer";
import { useCommand, useEditorState } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { MessageComposer } from "@/components/message-composer";

const people = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
  { id: "alan", name: "Alan Turing", detail: "Research" },
];

export function MessageComposerDemo() {
  const [messages, setMessages] = React.useState<string[]>([]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {messages.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ))}
      <MessageComposer placeholder="Message" onSend={({ text }) => setMessages((m) => [...m, text])}>
        <MessageComposer.Content />
        <MessageComposer.Footer>
          <MessageComposer.Start />
          <MessageComposer.End>
            <MessageComposer.Send />
          </MessageComposer.End>
        </MessageComposer.Footer>
        <MentionMenu people={people} />
      </MessageComposer>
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
      onClick={() => run(openSlashMenu())}
      className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
    >
      <EditorIcons.shortcuts className="size-4" />
    </button>
  );
}

export function CustomControlsDemo() {
  const [tone, setTone] = React.useState("Plain");
  const [sent, setSent] = React.useState<string[]>([]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {sent.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ))}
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
    </div>
  );
}
