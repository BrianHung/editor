import { basicSetup } from "@editor-components/basic";
import { composer } from "@editor-components/composer";
import { Composer } from "@editor-components/composer/react";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { editorText } from "@/components/editor-text";
import { Message } from "@/components/message";

const text = union(basicSetup(), editorText);
const box = union(text, composer());

export function ComposerPartsDemo() {
  const [sent, setSent] = useState<{ id: number; content: Record<string, unknown> }[]>([]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <ul className="flex flex-col gap-1 text-sm">
        {sent.map(({ id, content }) => (
          <li key={id} className="rounded-md bg-muted px-3 py-1.5">
            <Message extension={text} content={content} />
          </li>
        ))}
      </ul>
      <Editor.Root extension={box}>
        <Composer.Root
          placeholder="Write a message"
          onSend={({ doc }) => setSent((list) => [...list, { id: list.length, content: doc.toJSON() }])}
          className="flex flex-col rounded-lg border data-focused:border-foreground/40"
        >
          <Composer.Content aria-label="Composer parts demo" className="px-3 py-2" />
          <Composer.Footer className="flex justify-end px-2 pb-2">
            <Composer.End>
              <Composer.Send className="rounded-md bg-foreground px-3 py-1 text-background text-sm data-disabled:opacity-40 disabled:opacity-40">
                Send
              </Composer.Send>
            </Composer.End>
          </Composer.Footer>
        </Composer.Root>
      </Editor.Root>
    </div>
  );
}
