import { composer, type SentMessage } from "@editor-components/composer";
import { Composer } from "@editor-components/composer/react";
import { createState, union } from "@editor-components/core";
import { useEditorDispatch } from "@editor-components/react";
import { ProseMirror, reactKeys } from "@handlewithcare/react-prosemirror";
import * as React from "react";
import { message } from "@/components/message-composer";

/** What was sent, in a list under the box. */
function Sent({ messages }: { messages: string[] }) {
  return messages.map((text, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
    <p key={i} data-testid="sent" className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
      {text}
    </p>
  ));
}

/** An issue's description: ⌘Enter saves, Enter starts a line; lists, quotes and code. */
const description = union(composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), message());

/**
 * An editor whose state the app keeps, as an app keeps an issue's description with its other
 * fields: react-prosemirror's controlled `ProseMirror`, with the composer's parts inside it.
 */
export function OwnedViewDemo() {
  const [initial] = React.useState(() => {
    const made = createState(description);
    return made.reconfigure({ plugins: [...made.plugins, reactKeys()] });
  });
  const [state, setState] = React.useState(initial);
  const [sent, setSent] = React.useState<string[]>([]);
  // Applies each transaction as Editor.Root does, then hands the new state to setState.
  const dispatchTransaction = useEditorDispatch(setState);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <ProseMirror state={state} dispatchTransaction={dispatchTransaction}>
        <Composer.Root
          placeholder="Describe the issue"
          onSend={({ text }: SentMessage) => setSent((s) => [...s, text])}
          className="flex flex-col gap-2 rounded-lg border border-input p-3 focus-within:border-ring"
        >
          <Composer.Content className="min-h-12 px-1 [--editor-block-gap:0]" />
          <Composer.Footer className="flex justify-end">
            <Composer.Send className="rounded-md bg-primary px-3 py-1 text-primary-foreground text-sm disabled:opacity-50">Send</Composer.Send>
          </Composer.Footer>
        </Composer.Root>
      </ProseMirror>
      <Sent messages={sent} />
    </div>
  );
}
