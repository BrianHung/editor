"use client";

import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineCodeBlockViews } from "@editor-components/code-block/react";
import { union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMentionsMarkdown } from "@editor-components/mentions/markdown";
import { Message as MessagePrimitive } from "@editor-components/message/react";
import { type ComponentProps, type ComponentRef, forwardRef } from "react";
import { defineMessage, type MessageOptions } from "@/components/message-composer";
import { cn } from "@/lib/utils";

/**
 * A message as it is shown: the box's nodes and marks (`defineMessage`, with the same options as the
 * box, so a sent message draws as it was written), their Markdown, for a reply that comes as
 * Markdown, and code blocks drawn with their language and Copy. Make it once, outside the component:
 * every message drawn with it shares its schema.
 */
export function defineMessageView(options: MessageOptions = {}) {
  return union(
    defineMessage(options),
    defineCodeBlockViews(),
    defineExtensionsMarkdown(),
    defineCodeBlockMarkdown(),
    defineMentionsMarkdown({ kinds: options.mentions?.kinds }),
  );
}

export interface MessageProps extends ComponentProps<typeof MessagePrimitive.Root> {
  /**
   * `plain`, text on the page (a reply, a channel's message), or `bubble`, at the end of its row in a
   * bubble (your own, in a conversation), by the --editor-message-bubble-* tokens.
   */
  variant?: "plain" | "bubble" | undefined;
}

/**
 * A message, finished or streaming: `<Message extension={view} markdown={reply} streaming />`. Its
 * text is `Message.Content` by default; give children to put a name, a time or actions around it.
 * The text reads the --editor-message-* tokens (its font, size, weight, line height and the gap
 * between its blocks, each the editor's own when unset), and a caret follows the last character
 * while it streams.
 */
const Root = forwardRef<ComponentRef<typeof MessagePrimitive.Root>, MessageProps>(function Root({ variant = "plain", className, children, ...props }, ref) {
  return (
    <MessagePrimitive.Root
      ref={ref}
      data-variant={variant}
      className={cn(
        "min-w-0",
        variant === "bubble" &&
          "ml-auto w-fit max-w-(--editor-message-bubble-max-width) rounded-editor-message-bubble bg-editor-message-bubble-background p-(--editor-message-bubble-padding) text-editor-message-bubble-foreground",
        // A bubble's text is the box's own (the editor's font, weight and gaps), at the bubble's size where a style sets one.
        variant === "bubble" &&
          "[--editor-message-block-gap:initial] [--editor-message-font-size:var(--editor-message-bubble-font-size)] [--editor-message-font-weight:initial] [--editor-message-font:initial] [--editor-message-letter-spacing:initial] [--editor-message-line-height:var(--editor-message-bubble-line-height)]",
        className,
      )}
      {...props}
    >
      {children ?? <Content />}
    </MessagePrimitive.Root>
  );
});

/** The message's text. */
const Content = forwardRef<ComponentRef<typeof MessagePrimitive.Content>, ComponentProps<typeof MessagePrimitive.Content>>(function Content(
  { className, ...props },
  ref,
) {
  return <MessagePrimitive.Content ref={ref} className={cn("break-words", className)} {...props} />;
});

export const Message = Object.assign(Root, { Content });
