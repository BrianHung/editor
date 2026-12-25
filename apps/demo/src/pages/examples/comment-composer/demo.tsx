import type { Node } from "prosemirror-model";
import * as React from "react";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { autocompletion } from "@editor-components/autocomplete";
import { composer } from "@editor-components/composer";
import { type Extension, union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { type BlockType, blockType } from "@editor-components/extensions/block-types";
import { code } from "@editor-components/extensions/code";
import { CommentComposer } from "@/components/comment-composer";
import { Message } from "@/components/message";
import { message } from "@/components/message-composer";
import { type Mentionable, MentionMenu, sectionsByKind } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { people } from "@/components/sample-data";
import { StylePortal } from "@/components/ui/color-palette";

const mentionable: Mentionable[] = [
  ...people.slice(0, 3),
  { id: "roadmap", kind: "page", label: "Roadmap", icon: "🗺️" },
  { id: "launch", kind: "page", label: "Launch plan", icon: "🚀" },
];
const mentionSectionsByKind = sectionsByKind(mentionable);

/**
 * Notion's `/` in a comment: what a comment holds, not a page's blocks (it takes none, so the block
 * list would be empty). A mention, an emoji, inline code.
 */
const notionCommentCommands: BlockType[] = [
  {
    id: "mention",
    title: "Mention a person or page",
    group: "Insert",
    icon: "at",
    keywords: ["@", "people", "user", "page"],
    insert: autocompletion.openWith("@"),
  },
  { id: "emoji", title: "Emoji", group: "Insert", icon: "emoji", keywords: ["smiley"], insert: autocompletion.openWith(":") },
  { id: "inline-code", title: "Inline code", group: "Style", icon: "code", shortcut: "Mod-e", keywords: ["code"], insert: code.toggle },
];
/** The comment's text: the message extension, with its look's classes as `shadcn add` installed it. */
type Text = typeof message;

/** The `/` menu offers only these: a comment's text is a paragraph, so "Text" would turn nothing into anything. */
const commentCommand = (type: BlockType) => notionCommentCommands.includes(type);

/** Linear's issue comment: ⌘Enter sends, and Enter (or Shift+Enter) starts a line; lists, quotes and code. */
const linearComment = (text: Text) => union(composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), text());

/** Notion's comment: Enter sends, Shift+Enter starts a line; text, mentions and inline marks, no blocks. */
const notionComment = (text: Text) =>
  union(composer(), composer.sendOnEnter(), composer.newLineOnShiftEnter(), text({ blocks: [] }), ...notionCommentCommands.map((type) => blockType.of(type)));

interface Comment {
  id: number;
  /** The comment as written, marks and mentions and all: shown with `Message`, and edited in place. */
  doc: Node | Record<string, unknown>;
}

/** A comment written before the page loaded, as a document. */
const plain = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

/** A thread: its comments, each of which can be edited in place, and a box for the next. */
function Thread({ styleId, keys, text, placeholder }: { styleId: "linear" | "notion"; keys: (text: Text) => Extension; text: Text; placeholder: string }) {
  // One host's keys and blocks, made once: each box's editor reads its extension as it mounts.
  const extension = React.useMemo(() => keys(text), [keys, text]);
  const shown = React.useMemo(() => text(), [text]);
  const [comments, setComments] = React.useState<Comment[]>([{ id: 1, doc: plain("Can we ship this on Friday?") }]);
  const [editing, setEditing] = React.useState<number | null>(null);
  return (
    <div data-style={styleId} className={`style-${styleId} flex w-full max-w-xl flex-col gap-3 text-foreground`}>
      <StylePortal look={styleId}>
        {comments.map((c) =>
          editing === c.id ? (
            <Editor.Root key={c.id} extension={extension} defaultContent={c.doc}>
              <CommentComposer
                editing
                autoFocus
                onSend={({ doc }) => {
                  setComments((cs) => cs.map((o) => (o.id === c.id ? { ...o, doc } : o)));
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            </Editor.Root>
          ) : (
            <div key={c.id} className="flex items-baseline gap-2 text-[14px]">
              <Message extension={shown} content={c.doc} className="flex-1" />
              <button type="button" onClick={() => setEditing(c.id)} className="text-muted-foreground text-[13px] hover:underline">
                Edit
              </button>
            </div>
          ),
        )}
        <Editor.Root extension={extension}>
          <CommentComposer
            placeholder={placeholder}
            onSend={({ doc }) => setComments((cs) => [...cs, { id: Date.now(), doc }])}
            actions={
              <button type="button" aria-label="Attach" className="flex size-6 items-center justify-center text-muted-foreground">
                <SFPaperclip size={14} />
              </button>
            }
          >
            <MentionMenu sections={mentionSectionsByKind} />
            {styleId === "notion" && <SlashMenu filter={commentCommand} />}
          </CommentComposer>
        </Editor.Root>
      </StylePortal>
    </div>
  );
}

/** Linear's issue comment: ⌘Enter sends, Enter starts a line. */
export function LinearCommentDemo({ text = message }: { text?: Text }) {
  return <Thread styleId="linear" keys={linearComment} text={text} placeholder="Leave a comment…" />;
}

/** Notion's page and block comments: Enter sends, @ mentions a person or a page. */
export function NotionCommentDemo({ text = message }: { text?: Text }) {
  return <Thread styleId="notion" keys={notionComment} text={text} placeholder="Add a comment…" />;
}
