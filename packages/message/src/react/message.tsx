import { createState, type Extension, facetValue, parseContent } from "@editor-components/core";
import { type Markdown, type MarkdownStream, markdownOf, markdownRules, streamMarkdown } from "@editor-components/markdown";
import { copyOf } from "@editor-components/message";
import { Editor } from "@editor-components/react";
import { type WidgetViewComponentProps, widget } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import { type EditorState, Selection } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import {
  type ClipboardEvent,
  type ComponentProps,
  type ComponentPropsWithoutRef,
  forwardRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MessageContext, useMessage } from "./use-message";

/** Props for `Message.Root`: what it shows, `content` or `markdown`, and how. */
export interface RootProps extends Omit<ComponentPropsWithoutRef<"div">, "content"> {
  /**
   * What the message is drawn with: the composer's nodes and marks (`defineMessage` in the registry),
   * its node views (`defineMentionViews()`, `defineCodeBlockViews()`), and for `markdown` each
   * package's Markdown rules. Read once; every message given the same extension value shares one
   * schema, so make it once, outside the component.
   */
  extension: Extension;
  /** The message as a document: a ProseMirror node (a composer's `onSend` gives one) or its JSON. */
  content?: Node | Record<string, unknown>;
  /**
   * The message as Markdown, read by the extension's rules. While `streaming`, give it each time with
   * more on the end, as it arrives: only the block being written is read again, and the blocks
   * before it keep their elements.
   */
  markdown?: string;
  /**
   * More of `markdown` is coming. The block being written reads as it will once finished (an open
   * `**` is closed, a lone `-` waits for its text), a caret (`[data-slot=message-caret]`) follows the
   * last character, and the root has `data-streaming`. Set it false when the text is complete: the
   * message is read exactly, as `Markdown.parse` reads it.
   */
  streaming?: boolean;
}

/** What an extension draws messages with: its schema, and its Markdown when it has rules. */
interface Made {
  schema: Schema;
  markdown: Markdown | null;
}

/** What each extension was first drawn with, so every message drawn with it shares one schema and one Markdown. */
const made = new WeakMap<Extension, Made>();

function madeFor(extension: Extension): Made {
  let found = made.get(extension);
  if (!found) {
    const state = createState(extension);
    found = { schema: state.schema, markdown: facetValue(state, markdownRules).length ? markdownOf(state) : null };
    made.set(extension, found);
  }
  return found;
}

/** Markdown read so far: a stream while it comes, then the finished document. */
type Read = { text: string; stream: MarkdownStream | null; doc: Node };

/**
 * The document `markdown` reads as, from what was read before: a stream goes on while the text
 * grows from where it was; anything else is read afresh. Called again with the same text, it gives
 * the same read.
 */
function readMarkdown(read: Read | null, markdown: Markdown, text: string, streaming: boolean): Read {
  if (read?.text === text && (streaming ? read.stream : !read.stream)) return read;
  const goesOn = read?.stream && text.startsWith(read.text);
  if (!streaming && !goesOn) return { text, stream: null, doc: markdown.parse(text) };
  const stream = goesOn && read.stream ? read.stream : streamMarkdown(markdown);
  if (text.length > stream.text.length) stream.push(text.slice(stream.text.length));
  return streaming ? { text, stream, doc: stream.doc } : { text, stream: null, doc: stream.done() };
}

const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * `markdown` read, the first time as the component is made and after that in a layout effect, where
 * the stream is pushed: rendering writes nothing, and the new document is drawn before paint.
 */
function useMarkdown(md: Markdown | null, markdown: string | undefined, streaming: boolean): Read | null {
  const [read, setRead] = useState(() => (md && markdown !== undefined ? readMarkdown(null, md, markdown, streaming) : null));
  const last = useRef(read);
  useLayout(() => {
    if (!md || markdown === undefined) return;
    last.current = readMarkdown(last.current, md, markdown, streaming);
    setRead(last.current);
  }, [md, markdown, streaming]);
  return read;
}

/** The caret while a message streams: an empty element after the last character, drawn by its styles. */
const Caret = forwardRef<HTMLSpanElement, WidgetViewComponentProps>(function Caret(_, ref) {
  return <span ref={ref} data-slot="message-caret" aria-hidden contentEditable={false} />;
});

/** The caret at the end of the last block's text. */
const caretAtEnd = (state: EditorState) =>
  DecorationSet.create(state.doc, [widget(Selection.atEnd(state.doc).to, Caret, { side: 1, key: "message-caret", ignoreSelection: true })]);

/**
 * A message, shown and not edited: a document or Markdown, finished or still `streaming`, drawn with
 * the same schema and node views as the box that wrote it (mentions, emoji, code blocks with Copy),
 * and with no `EditorView` (`Editor.Static`), so a list of hundreds costs a React tree each and
 * renders on a server. Put `Message.Content` inside for its text, and anything of yours around it: a
 * name, a time, actions that read `useMessage()`. `[data-slot=message]`, with `data-streaming` while
 * more is coming.
 *
 * ```tsx
 * <Message.Root extension={message} markdown={reply} streaming={!finished}>
 *   <Message.Content />
 * </Message.Root>
 * ```
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ extension, content, markdown, streaming = false, children, ...props }, ref) {
  const [{ schema, markdown: md }] = useState(() => madeFor(extension));
  if (markdown !== undefined && !md) throw new Error("Message.Root: `markdown` needs Markdown rules in the extension (each package's define*Markdown()).");
  const read = useMarkdown(md, markdown, streaming);
  const fromContent = useMemo(() => (content === undefined ? null : parseContent(schema, content)), [schema, content]);
  const doc = markdown === undefined ? fromContent : read?.doc;
  if (!doc) throw new Error("Message.Root: give it the message, as `content` or `markdown`.");
  const value = useMemo(() => ({ doc, streaming, markdown: md }), [doc, streaming, md]);
  return (
    <div ref={ref} data-slot="message" data-streaming={streaming ? "" : undefined} {...props}>
      <Editor.Static extension={extension} schema={schema} content={doc} decorations={streaming ? caretAtEnd : undefined}>
        <MessageContext.Provider value={value}>{children}</MessageContext.Provider>
      </Editor.Static>
    </div>
  );
});

/** Props for `Message.Content`: `Editor.Content`'s. */
export type ContentProps = ComponentProps<typeof Editor.Content>;

/**
 * The message's text: an `Editor.Content`, so `[data-slot=editor-content]`, drawn by the same styles
 * as the composer's text (`base.css` and each package's `styles.css`). Its text selects as any page's;
 * copied from inside one block it is that block's text (a code block's code, exactly), and across
 * blocks Markdown, with the HTML for an editor to paste with its marks and mentions.
 */
export function Content({ onCopy, ...props }: ContentProps) {
  const { doc, markdown } = useMessage();
  const copy = (event: ClipboardEvent<HTMLDivElement>) => {
    onCopy?.(event);
    const selection = event.currentTarget.ownerDocument.getSelection();
    if (event.defaultPrevented || !selection?.rangeCount) return;
    const copied = copyOf(selection.getRangeAt(0), event.currentTarget, doc.type.schema, markdown);
    if (!copied) return;
    event.clipboardData.setData("text/plain", copied.text);
    event.clipboardData.setData("text/html", copied.html);
    event.preventDefault();
  };
  return <Editor.Content {...props} onCopy={copy} />;
}
