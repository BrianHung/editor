import { composer, type SentMessage } from "@editor-components/composer";
import { Composer } from "@editor-components/composer/react";
import { createState } from "@editor-components/core";
import { ownedView, viewComponentsOf } from "@editor-components/react";
import { useEditorDispatch } from "@editor-components/react/utils";
import { ProseMirror } from "@handlewithcare/react-prosemirror";
import * as React from "react";
import { Message, messageView } from "@/components/message";
import { message } from "@/components/message-composer";

const shown = messageView();

/** What was sent, in a list under the box, drawn as it was written. */
function Sent({ messages }: { messages: SentMessage["doc"][] }) {
  return messages.map((doc, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
    <Message key={i} data-testid="sent" variant="bubble" extensions={shown} content={doc} />
  ));
}

/** An issue's description: ⌘Enter saves, Enter starts a line; lists, quotes and code. */
const description = [composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), message(), ownedView()];

/**
 * An editor whose state the app keeps, as an app keeps an issue's description with its other
 * fields: react-prosemirror's controlled `ProseMirror`, with the composer's parts inside it.
 */
export function OwnedViewDemo() {
  const [state, setState] = React.useState(() => createState(description));
  const [sent, setSent] = React.useState<SentMessage["doc"][]>([]);
  // Applies each transaction as Editor.Root does, then hands the new state to setState.
  const dispatchTransaction = useEditorDispatch(setState);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <ProseMirror state={state} dispatchTransaction={dispatchTransaction} {...viewComponentsOf(state)}>
        <Composer.Root
          placeholder="Describe the issue"
          onSend={({ doc }: SentMessage) => setSent((s) => [...s, doc])}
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
