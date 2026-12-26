"use client";

import { codeBlock } from "@editor-components/code-block";
import { usePhrase } from "@editor-components/react";
import { useCopy } from "@editor-components/react/utils";
import type { ComponentProps } from "react";
import { Streamdown, type StreamdownProps } from "streamdown";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** A fenced block drawn as a message's is: our code block header, with its language and Copy, over the code. */
function CodeBlock({ language, code }: { language: string; code: string }) {
  const { copied, copy } = useCopy();
  const say = usePhrase();
  const label = codeBlock.languageLabel(language) || say("Plain text");
  return (
    <pre data-language={language || undefined}>
      <div data-slot="code-header">
        <button type="button" data-slot="code-language" aria-label={say("Language: $1", label)} aria-disabled>
          {label}
        </button>
        <span data-slot="code-actions">
          <button type="button" data-slot="code-copy" data-copied={copied ? "" : undefined} aria-label={say("Copy code")} onClick={() => copy(code)}>
            {copied ? <EditorIcons.check className="size-4" /> : <EditorIcons.copy className="size-4" />}
          </button>
        </span>
      </div>
      <code spellCheck={false}>{code}</code>
    </pre>
  );
}

/**
 * Streamdown parses and streams; the editor's content styles draw. A tag named as a string renders
 * bare, without Streamdown's classes, so a reply looks as a `Message` does.
 */
export const streamdownComponents: StreamdownProps["components"] = {
  p: "p",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  h4: "h4",
  h5: "h5",
  h6: "h6",
  img: "img",
  ul: "ul",
  ol: "ol",
  li: "li",
  blockquote: "blockquote",
  hr: "hr",
  strong: "strong",
  sup: "sup",
  sub: "sub",
  section: "section",
  a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
  inlineCode: ({ node: _, ...props }) => <code {...props} />,
  table: ({ node: _, ...props }) => (
    <div data-node="table">
      <table {...props} />
    </div>
  ),
  thead: "thead",
  tbody: "tbody",
  tr: "tr",
  th: "th",
  td: "td",
  pre: ({ node }) => {
    const code = node?.children[0];
    if (code?.type !== "element") return null;
    const [, language = ""] = /language-([^\s,]+)/.exec(String(code.properties.className ?? "")) ?? [];
    const text = code.children.map((child) => (child.type === "text" ? child.value : "")).join("");
    return <CodeBlock language={codeBlock.normalizeLanguage(language)} code={text.replace(/\n$/, "")} />;
  },
};

/**
 * An assistant's reply through Streamdown, inside the slots a `Message` has, so the message tokens
 * and content styles apply. Streamdown closes an open `**`, link or fence as it is drawn. For
 * `AiChat`'s `renderReply`: `(markdown, streaming) => <StreamdownReply markdown={markdown} streaming={streaming} />`.
 */
export function StreamdownReply({
  markdown,
  streaming,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  /** The reply's Markdown so far. */
  markdown: string;
  /** More is still coming: the last block may be cut off, and a caret follows it. */
  streaming: boolean;
}) {
  return (
    <div data-slot="message" data-streaming={streaming ? "" : undefined} className={cn("min-w-0", className)} {...props}>
      <Streamdown
        data-slot="editor-content"
        // In place of Streamdown's space-y-4: the gap between blocks a message has.
        className="cn-streamdown-reply-streamdown space-y-(--editor-block-gap) break-words"
        components={streamdownComponents}
        isAnimating={streaming}
      >
        {markdown}
      </Streamdown>
    </div>
  );
}
