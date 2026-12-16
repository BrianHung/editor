import { useMemo, useState } from "react";
import { Editor } from "@editor-components/react";
import { CommentComposer, defineCommentComposer } from "@/components/comment-composer";
import { defineMessageView, Message } from "@/components/message";
import { type Mentionable, MentionMenu, sectionsByKind } from "@/components/ui/mention-menu";

/** Every comment is drawn with this: the composer's nodes and marks, as Markdown. Made once. */
const view = defineMessageView();

/** The box for the next comment: ⌘Enter sends. */
const comment = defineCommentComposer();

/** A comment: written before the page loaded (Markdown), or sent from the box (its document's JSON). */
interface Comment {
  id: number;
  author: string;
  markdown?: string | undefined;
  content?: Record<string, unknown> | undefined;
}

/** The issue's activity: the comments so far, each a `Message`, and a box for the next. */
export function IssueComments({ mentionable }: { mentionable: Mentionable[] }) {
  const sections = useMemo(() => sectionsByKind(mentionable), [mentionable]);
  const [comments, setComments] = useState<Comment[]>([
    { id: 1, author: "Grace Hopper", markdown: "Reproduced on a **slow network**: the second save wins." },
    { id: 2, author: "Ada Lovelace", markdown: "Same root cause as the retry loop. I'll take it." },
  ]);
  return (
    <section aria-label="Comments" className="flex flex-col gap-3">
      {comments.map((comment) => (
        <article key={comment.id} className="flex flex-col gap-0.5 text-sm">
          <span className="font-medium text-(--editor-foreground)">{comment.author}</span>
          <Message extension={view} markdown={comment.markdown} content={comment.content} />
        </article>
      ))}
      <Editor.Root extension={comment}>
        <CommentComposer
          placeholder="Leave a comment…"
          onSend={({ doc }) => setComments((cs) => [...cs, { id: Date.now(), author: "You", content: doc.toJSON() }])}
        >
          <MentionMenu sections={sections} />
        </CommentComposer>
      </Editor.Root>
    </section>
  );
}
