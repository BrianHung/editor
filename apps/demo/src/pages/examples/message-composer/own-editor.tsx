import { defineComposer, type Message, newLineOnEnter, sendOnModEnter } from "@editor-components/composer";
import { Composer } from "@editor-components/composer/react";
import { createState, filterDispatch, union } from "@editor-components/core";
import { logTransactions } from "@editor-components/core/binding";
import { Editor } from "@editor-components/react";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import { Schema } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import * as React from "react";
import { defineMessage, MessageComposer } from "@/components/message-composer";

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
const description = union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage());

/** Hands the view react-prosemirror mounted up to the app that owns it. */
function ViewOut({ onView }: { onView: (view: EditorView | null) => void }) {
  useEditorEffect((view) => {
    onView(view);
    return () => onView(null);
  }, []);
  return null;
}

/**
 * A view the app owns, as an app keeps an issue's description with its other fields: its own
 * `ProseMirror` and state, and the composer's parts on it through `Editor.Provider`.
 */
export function OwnedViewDemo() {
  const [initial] = React.useState(() => {
    const made = createState(description);
    return made.reconfigure({ plugins: [...made.plugins, reactKeys()] });
  });
  const [state, setState] = React.useState(initial);
  const latest = React.useRef(initial);
  const [view, setView] = React.useState<EditorView | null>(null);
  const [sent, setSent] = React.useState<string[]>([]);
  const dispatch = React.useCallback(function dispatch(this: EditorView, tr: Transaction) {
    const next = filterDispatch(latest.current, tr);
    if (!next) return;
    // Recorded for the parts' listeners (the composer's events), as a view's dispatch records it.
    const applied = latest.current.applyTransaction(next);
    logTransactions(this, latest.current, applied);
    latest.current = applied.state;
    setState(latest.current);
  }, []);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <ProseMirror state={state} dispatchTransaction={dispatch}>
        <ViewOut onView={setView} />
        <Editor.Provider view={view} state={state}>
          <Composer.Root
            placeholder="Describe the issue"
            onSend={({ text }: Message) => setSent((s) => [...s, text])}
            className="flex flex-col gap-2 rounded-editor-composer border border-editor-composer-border p-(--editor-composer-padding) focus-within:border-editor-composer-focus-border"
          >
            <Composer.Content className="min-h-12 px-(--editor-composer-text-inset) [--editor-block-gap:0]" />
            <Composer.Footer className="flex justify-end">
              <Composer.Send className="rounded-md bg-primary px-3 py-1 text-primary-foreground text-sm disabled:opacity-50">Send</Composer.Send>
            </Composer.Footer>
          </Composer.Root>
        </Editor.Provider>
      </ProseMirror>
      <Sent messages={sent} />
    </div>
  );
}

/** The message's nodes and marks, as `defineMessage()` makes them. */
const messageSchema: Schema = createState(defineMessage()).schema;

/**
 * A schema the app made apart from the box, as a collaboration binding's is: the message's nodes,
 * and one of the app's own (a reference to an issue) that the box doesn't know.
 */
const appSchema = new Schema({
  nodes: messageSchema.spec.nodes.addToEnd("issue_ref", {
    group: "inline",
    inline: true,
    atom: true,
    attrs: { id: { default: "" } },
    toDOM: (node) => ["span", { "data-issue-ref": node.attrs.id }, `#${node.attrs.id}`],
    parseDOM: [{ tag: "span[data-issue-ref]", getAttrs: (dom) => ({ id: (dom as HTMLElement).dataset.issueRef }) }],
  }),
  marks: messageSchema.spec.marks,
});

/** A box in the app's own schema: `Editor.Root`'s `schema`, and the message sent in it. */
export function OwnSchemaDemo() {
  const [message] = React.useState(() => union(defineComposer(), defineMessage()));
  const [sent, setSent] = React.useState<string[]>([]);
  const record = ({ text, doc }: Message) => setSent((s) => [...s, `${text}${doc.type.schema === appSchema ? " (in the app's schema)" : ""}`]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <Editor.Root extension={message} schema={appSchema}>
        <MessageComposer placeholder="Message in the app's schema" onSend={record}>
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start />
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
        </MessageComposer>
      </Editor.Root>
      <Sent messages={sent} />
    </div>
  );
}
