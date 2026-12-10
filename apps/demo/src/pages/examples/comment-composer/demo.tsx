import type { Node } from "prosemirror-model";
import * as React from "react";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { CommentComposer } from "@/components/comment-composer";
import { type Mentionable, MentionMenu, personMention } from "@/components/ui/mention-menu";
import { StylePortal } from "@/styles/kit";
import { people } from "@/styles/people";

const mentionable: Mentionable[] = [
  ...people.slice(0, 3).map(personMention),
  { id: "roadmap", kind: "page", label: "Roadmap", icon: "🗺️" },
  { id: "launch", kind: "page", label: "Launch plan", icon: "🚀" },
];

interface Comment {
  id: number;
  text: string;
  /** The comment as written, to edit it with its marks and mentions. */
  doc?: Node;
}

/** A comment written before the page loaded, as a document. */
const plain = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

/** A thread: its comments, each of which can be edited in place, and a box for the next. */
function Thread({ styleId, sendKey, placeholder }: { styleId: "linear" | "notion"; sendKey: "enter" | "mod-enter"; placeholder: string }) {
  const [comments, setComments] = React.useState<Comment[]>([{ id: 1, text: "Can we ship this on Friday?" }]);
  const [editing, setEditing] = React.useState<number | null>(null);
  return (
    <div data-style={styleId} className={`style-${styleId} flex w-full max-w-xl flex-col gap-3 text-(--editor-foreground)`}>
      <StylePortal styleId={styleId}>
        {comments.map((c) =>
          editing === c.id ? (
            <CommentComposer
              key={c.id}
              editing
              autoFocus
              defaultContent={c.doc ?? plain(c.text)}
              sendKey={sendKey}
              onSend={({ text, doc }) => {
                setComments((cs) => cs.map((o) => (o.id === c.id ? { ...o, text, doc } : o)));
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <p key={c.id} className="flex items-baseline gap-2 text-[14px]">
              <span className="flex-1 whitespace-pre-wrap">{c.text}</span>
              <button type="button" onClick={() => setEditing(c.id)} className="text-(--editor-muted) text-[13px] hover:underline">
                Edit
              </button>
            </p>
          ),
        )}
        <CommentComposer
          placeholder={placeholder}
          sendKey={sendKey}
          onSend={({ text, doc }) => setComments((cs) => [...cs, { id: Date.now(), text, doc }])}
          actions={
            <button type="button" aria-label="Attach" className="flex size-6 items-center justify-center text-(--editor-muted)">
              <SFPaperclip size={14} />
            </button>
          }
        >
          <MentionMenu entities={mentionable} />
        </CommentComposer>
      </StylePortal>
    </div>
  );
}

/** Linear's issue comment: ⌘Enter sends, Enter starts a line. */
export function LinearCommentDemo() {
  return <Thread styleId="linear" sendKey="mod-enter" placeholder="Leave a comment…" />;
}

/** Notion's page and block comments: Enter sends, @ mentions a person or a page. */
export function NotionCommentDemo() {
  return <Thread styleId="notion" sendKey="enter" placeholder="Add a comment…" />;
}
