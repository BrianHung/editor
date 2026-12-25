// chatgpt's copy of registry/message.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { cva } from "class-variance-authority";
import { codeBlock } from "@editor-components/code-block/react";
import { union } from "@editor-components/core";
import { Message as MessagePrimitive } from "@editor-components/message/react";
import type { ComponentProps } from "react";
import { message, type MessageOptions } from "@/registry/styles/chatgpt/message-composer";
import { cn } from "@/lib/utils";

/**
 * A message as it is shown: the box's nodes and marks (`message`, with the same options as the
 * box, so a sent message draws as it was written), their Markdown, for a reply that comes as
 * Markdown, and code blocks drawn with their language and Copy. Make it once, outside the component:
 * every message drawn with it shares its schema.
 */
export function messageView(options: MessageOptions = {}) {
  return union(message(options), codeBlock.views());
}

export interface MessageProps extends ComponentProps<typeof MessagePrimitive.Root> {
  /**
   * `plain`, text on the page (a reply, a channel's message), or `bubble`, at the end of its row in a
   * bubble (your own, in a conversation), filled `--muted`.
   */
  variant?: "plain" | "bubble" | undefined;
}

/**
 * A message, finished or streaming: `<Message extension={view} markdownSource={reply} streaming />`. Its
 * text is `Message.Content` by default; give children to put a name, a time or actions around it.
 * The text takes the editor's type (--font-sans, --editor-font-size, --editor-block-gap), and a caret follows the last character
 * while it streams.
 */
/** A message's classes by its variant, for an element of your own that should look like one. */
export const messageVariants = cva("min-w-0", {
  variants: {
    variant: {
      plain: "",
      bubble: [
        "ml-auto w-fit p-[0.5rem_1rem] max-w-[70%] rounded-[22px] bg-primary/8.5 dark:bg-blue-600/40 px-4 py-2.5 text-sky-950 dark:text-white/97.5 cn-message-root",
        // A bubble's text is the box's own (the editor's font, weight and gaps), at the bubble's size where a style sets one.
        "cn-message-bubble",
      ],
    },
  },
  defaultVariants: { variant: "plain" },
});

function Root({ variant = "plain", className, children, ...props }: MessageProps) {
  return (
    <MessagePrimitive.Root data-variant={variant} className={cn(messageVariants({ variant }), className)} {...props}>
      {children ?? <Content />}
    </MessagePrimitive.Root>
  );
}

/** The message's text. */
function Content({ className, ...props }: ComponentProps<typeof MessagePrimitive.Content>) {
  return <MessagePrimitive.Content className={cn("break-words [&>*+*]:mt-editor-block not-in-[.cn-message-bubble]:[&>*+*]:mt-2 in-[.cn-message-bubble]:leading-6 [--code-radius:6px] [--code-padding-x:--spacing(1.5)] [--code-padding-y:1px] [--code-font-size:0.92em] [--code-background:var(--muted)] dark:[--code-background:--alpha(var(--muted-foreground)/17.5%)] cn-message-content", className)} {...props} />;
}

export const Message = Object.assign(Root, { Content });
