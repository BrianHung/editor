// notion's copy of registry/comment-threads.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
import { composer, type SentMessage } from "@editor-components/composer";
import { comments as commentsExtension, commentsOf } from "@editor-components/comments";
import type { Node } from "prosemirror-model";
import { Editor, rangeAnchor, useEditorState, useEditorView, useEffectListener, usePhrase } from "@editor-components/react";
import { useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CommentComposer, useEditorPhrases } from "@/registry/styles/notion/comment-composer";
import { message } from "@/registry/styles/notion/message-composer";
import { messageView, Message } from "@/registry/styles/notion/message";
import { EditorPopoverContent, type EditorPopoverContentProps, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { EditorIcons } from "@/lib/editor-icons";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

/** A comment as the page keeps it: who wrote it, and what they wrote. */
export interface ThreadMessage {
  author: string;
  message: SentMessage;
}

/** Each comment's thread, by its anchor's id: the comment, then its replies. */
export type Threads = ReadonlyMap<string, readonly ThreadMessage[]>;

const VIEW = messageView();

/** `CommentThreads`' props; the rest go to the open thread's popup (`EditorPopoverContent`). */
export interface CommentThreadsProps extends Omit<EditorPopoverContentProps, "children" | "container"> {
  threads: Threads;
  onReply: (id: string, message: SentMessage) => void;
  /**
   * The page's scroller, where the counts go, so they scroll with their blocks. Give it (or a parent)
   * `@container`: the counts show once it is 640px wide, and below that a
   * click on the commented text opens its thread. A breakpoint, not a token: a container query can't
   * read a CSS variable. For another width, change `@min-[640px]` on `comment-threads-margin`.
   */
  container: HTMLElement | null;
  /** A comment's author, beside their name. Default their initials. */
  avatar?: ((author: string) => ReactNode) | undefined;
}

const initials = (author: string) => <UserAvatar name={author} size={20} color="var(--primary)" fontSize={11} />;

/**
 * The page's comments (`comments`), with their threads kept by the app: a count in the margin
 * beside each block with any posted, and the thread of the comment clicked (its text, or its count)
 * under that text, with a box to reply. Render it inside the editor.
 */
export function CommentThreads({ threads, onReply, container, avatar = initials, ...props }: CommentThreadsProps) {
  return (
    <>
      <Margin threads={threads} container={container} />
      <ActiveThread threads={threads} onReply={onReply} avatar={avatar} {...props} />
    </>
  );
}

/** The thread of the active comment, in a popover under its text. Focus stays in the page until the reply box is clicked, or Alt+Enter. */
function ActiveThread({
  threads,
  onReply,
  avatar,
  className,
  ...props
}: Omit<CommentThreadsProps, "container" | "avatar"> & { avatar: (author: string) => ReactNode }) {
  const finalFocus = useFinalFocus();
  const view = useEditorView();
  const { comments, active } = useEditorState(commentsOf);
  const say = usePhrase();
  const words = useEditorPhrases();
  const reply = useMemo(() => [composer(), composer.sendOnEnter(), composer.newLineOnShiftEnter(), message(), words], [words]);
  const comment = comments.find((c) => c.id === active && !c.orphaned);
  const thread = comment && threads.get(comment.id);
  const anchor = useMemo(() => (view && comment ? rangeAnchor(view, comment) : undefined), [view, comment]);
  // Alt+Enter in commented text (comments.openThread) puts focus in the reply box: the way in by
  // keyboard, and at any width, as below 640px the margin's counts are hidden.
  const popup = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(0);
  useEffectListener(commentsExtension.threadOpened, () => setOpened((n) => n + 1));
  useEffect(() => {
    if (!opened) return;
    const frame = requestAnimationFrame(() => popup.current?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [opened]);
  return (
    <Popover open={!!thread} onOpenChange={(open) => !open && view && commentsExtension.setActive(null)(view.state, view.dispatch)}>
      <EditorPopoverContent
        ref={popup}
        data-slot="comment-threads"
        aria-label={say("Comments")}
        anchor={anchor}
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        initialFocus={false}
        finalFocus={finalFocus}
        className={cn(
          "flex w-[min(var(--available-width),24rem)] flex-col gap-3 bg-popover p-3 text-popover-foreground text-sm ring-0 outline-none data-open:animate-none data-closed:animate-none rounded-[10px] shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
          className,
        )}
        {...props}
      >
        {thread?.map(({ author, message }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a thread only grows at its end.
          <article key={i} data-slot="comment-threads-comment" aria-label={say("Comment by $1", author)} className="flex flex-col gap-1">
            <header data-slot="comment-threads-comment-header" className="flex items-center gap-2">
              {avatar(author)}
              <span className="font-medium">{author}</span>
              <span className="text-xs text-foreground/68 dark:text-foreground/59 cn-comment-threads-active-thread">{say("Just now")}</span>
            </header>
            <Message extensions={VIEW} content={message.doc} className="pl-7" />
          </article>
        ))}
        {comment && (
          <Editor.Root key={comment.id} extensions={reply}>
            <CommentComposer placeholder={say("Reply…")} onSend={(message) => onReply(comment.id, message)} />
          </Editor.Root>
        )}
      </EditorPopoverContent>
    </Popover>
  );
}

/** Where a block's count goes: its top, and the column's right edge past it, in `container`'s scrolled box. */
interface Marker {
  ids: string[];
  count: number;
  top: number;
  left: number;
}

/** The top-level block around `pos`, where its count goes. */
const blockAt = (doc: Node, pos: number) => {
  const $pos = doc.resolve(pos);
  return $pos.depth ? $pos.before(1) : pos;
};

/** The count of comments beside each block that has any, in the page's right margin. A click opens its first. */
function Margin({ threads, container }: { threads: Threads; container: HTMLElement | null }) {
  const view = useEditorView();
  const say = usePhrase();
  const { comments } = useEditorState(commentsOf);
  const [markers, setMarkers] = useState<Marker[]>([]);

  useIsomorphicLayoutEffect(() => {
    if (!view || !container) return;
    const measure = () => {
      const blocks = new Map<number, string[]>();
      for (const c of comments) {
        if (c.orphaned || !threads.has(c.id)) continue;
        const pos = blockAt(view.state.doc, c.from);
        blocks.set(pos, [...(blocks.get(pos) ?? []), c.id]);
      }
      const box = container.getBoundingClientRect();
      setMarkers(
        [...blocks].flatMap(([pos, ids]) => {
          const dom = view.nodeDOM(pos);
          if (!(dom instanceof HTMLElement)) return [];
          const rect = dom.getBoundingClientRect();
          const count = ids.reduce((sum, id) => sum + (threads.get(id)?.length ?? 0), 0);
          // On the block's first line, below its padding, centred on it.
          const top = rect.top - box.top + container.scrollTop + Number.parseFloat(getComputedStyle(dom).paddingTop);
          return [{ ids, count, top, left: rect.right - box.left + 8 }];
        }),
      );
    };
    measure();
    // Blocks above move it as they grow, and the window as it narrows.
    const observer = new ResizeObserver(measure);
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [view, container, comments, threads]);

  if (!container) return null;
  // In the page's scroller, so the counts scroll with their blocks.
  return createPortal(
    <div
      data-slot="comment-threads-margin"
      aria-label={say("Comments in the margin")}
      role="group"
      className="pointer-events-none absolute inset-x-0 top-0 hidden @min-[640px]:block"
    >
      {markers.map((marker) => (
        <button
          key={marker.ids[0]}
          type="button"
          data-slot="comment-threads-marker"
          aria-label={say(marker.count === 1 ? "$1 comment" : "$1 comments", marker.count)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => view && commentsExtension.setActive(marker.ids[0] ?? null)(view.state, view.dispatch)}
          className="pointer-events-auto absolute flex h-6 items-center gap-1 px-1 text-sm text-muted-foreground hover:bg-accent rounded-[6px]"
          style={{ top: marker.top, left: marker.left }}
        >
          <EditorIcons.comment aria-hidden className="size-4" />
          {marker.count}
        </button>
      ))}
    </div>,
    container,
  );
}
