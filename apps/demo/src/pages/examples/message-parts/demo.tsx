import { defineBasicExtension } from "@editor-components/basic";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { Message } from "@editor-components/message/react";
import { useEffect, useState } from "react";

const messages = union(defineBasicExtension(), defineExtensionsMarkdown(), defineCodeBlockMarkdown());

const reply =
  "A message is the **editor's schema**, read-only: Markdown in, the same blocks out.\n\n- lists\n- `code`\n- and links to [ProseMirror](https://prosemirror.net)";

export function MessagePartsDemo() {
  const [length, setLength] = useState(0);
  useEffect(() => {
    if (length >= reply.length) return;
    const timer = setTimeout(() => setLength((n) => n + 4), 30);
    return () => clearTimeout(timer);
  }, [length]);
  const streaming = length < reply.length;
  return (
    <div className="flex w-full max-w-xl flex-col items-start gap-2">
      <Message.Root
        extension={messages}
        markdown={reply.slice(0, length)}
        streaming={streaming}
        className="w-full rounded-lg border p-4 data-streaming:border-dashed"
      >
        <Message.Content aria-label="Message parts demo" />
      </Message.Root>
      <button type="button" className="rounded-md border px-2 py-1 text-sm" onClick={() => setLength(0)}>
        Stream again
      </button>
    </div>
  );
}
