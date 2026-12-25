import { autocompletion } from "@editor-components/autocomplete";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor, keepFocus, useCommand, useEditorState } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/lib/editor-icons";
import { SlashMenu } from "@/components/ui/slash-menu";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer } from "@/components/message-composer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TONES = ["Plain", "Friendly", "Formal"];

/** A control of the app's own, anywhere in the box: shadcn's Select, beside the text's length read through the editor's hooks. */
function ToneSelect({ value, onChange }: { value: string; onChange: (tone: string) => void }) {
  const words = useEditorState((state) => state.doc.textContent.split(/\s+/).filter(Boolean).length);
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {words} {words === 1 ? "word" : "words"} ·
      <Select value={value} onValueChange={(tone) => tone !== null && onChange(tone)}>
        <SelectTrigger size="sm" aria-label="Tone" className="border-transparent text-foreground text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TONES.map((tone) => (
            <SelectItem key={tone} value={tone}>
              {tone}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </span>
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

export function CustomControlsDemo() {
  const [tone, setTone] = React.useState("Plain");
  const [sent, setSent] = React.useState<{ doc: SentMessage["doc"]; tone: string }[]>([]);
  const [extension] = React.useState(() => union(composer(), message()));
  const [shown] = React.useState(() => messageView());
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {sent.map(({ doc, tone }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <Message key={i} variant="bubble" extension={shown} content={doc}>
          <Message.Content />
          <span className="text-muted-foreground text-xs">{tone}</span>
        </Message>
      ))}
      <Editor.Root extension={extension}>
        <MessageComposer placeholder="Write a reply" onSend={({ doc }) => setSent((s) => [...s, { doc, tone }])}>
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
