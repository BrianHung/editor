import { type Extension, parseContent, resolve } from "@editor-components/core";
import { fromMarkdown, type MarkdownStream, streamMarkdown } from "@editor-components/markdown";
import { copyOf } from "@editor-components/message";
import { Editor } from "@editor-components/react";
import { type WidgetViewComponentProps, widget } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import { type EditorState, Selection } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import { type ClipboardEvent, type ComponentProps, type ComponentPropsWithoutRef, forwardRef, useMemo, useRef, useState } from "react";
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
   * message is read exactly, as `fromMarkdown` reads it.
   */
  streaming?: boolean;
}

/** The schema each extension was first drawn with, so every message drawn with it shares one, and its Markdown parser. */
const schemas = new WeakMap<Extension, Schema>();

function schemaFor(extension: Extension): Schema {
  let schema = schemas.get(extension);
  if (!schema) schemas.set(extension, (schema = resolve(extension).schema));
  return schema;
}

/** Markdown read so far: a stream while it comes, then the finished document. */
type Read = { text: string; stream: MarkdownStream | null; doc: Node };

/**
 * The document `markdown` reads as, from what was read before: a stream goes on while the text
 * grows from where it was; anything else is read afresh. Each render can call it again with the same
 * text and gets the same document, so a render React throws away costs nothing.
 */
function readMarkdown(read: Read | null, schema: Schema, markdown: string, streaming: boolean): Read {
  if (read?.text === markdown && (streaming ? read.stream : !read.stream)) return read;
  const goesOn = read?.stream && markdown.startsWith(read.text);
  if (!streaming && !goesOn) return { text: markdown, stream: null, doc: fromMarkdown(markdown, schema) };
  const stream = goesOn && read.stream ? read.stream : streamMarkdown(schema);
  if (markdown.length > stream.text.length) stream.push(markdown.slice(stream.text.length));
  return streaming ? { text: markdown, stream, doc: stream.doc } : { text: markdown, stream: null, doc: stream.done() };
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
  const [schema] = useState(() => schemaFor(extension));
  const read = useRef<Read | null>(null);
  const fromContent = useMemo(() => (content === undefined ? null : parseContent(schema, content)), [schema, content]);
  let doc = fromContent;
  if (markdown !== undefined) {
    read.current = readMarkdown(read.current, schema, markdown, streaming);
    doc = read.current.doc;
  }
  if (!doc) throw new Error("Message.Root: give it the message, as `content` or `markdown`.");
  const value = useMemo(() => ({ doc, streaming }), [doc, streaming]);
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
  const { doc } = useMessage();
  const copy = (event: ClipboardEvent<HTMLDivElement>) => {
    onCopy?.(event);
    const selection = event.currentTarget.ownerDocument.getSelection();
    if (event.defaultPrevented || !selection?.rangeCount) return;
    const copied = copyOf(selection.getRangeAt(0), event.currentTarget, doc.type.schema);
    if (!copied) return;
    event.clipboardData.setData("text/plain", copied.text);
    event.clipboardData.setData("text/html", copied.html);
    event.preventDefault();
  };
  return <Editor.Content {...props} onCopy={copy} />;
}
