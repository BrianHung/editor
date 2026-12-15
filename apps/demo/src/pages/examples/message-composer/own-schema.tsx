import { defineComposer, type SentMessage } from "@editor-components/composer";
import { createState, union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { Schema } from "prosemirror-model";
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
  const record = ({ text, doc }: SentMessage) => setSent((s) => [...s, `${text}${doc.type.schema === appSchema ? " (in the app's schema)" : ""}`]);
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
