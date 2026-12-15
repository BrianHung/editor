import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import type { MediaUpload } from "@editor-components/media";
import { Editor } from "@editor-components/react";
import * as React from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { defineMessage, MessageComposer, useFilePicker } from "@/components/message-composer";

const failed = new Set<string>();

/**
 * Stands in for your storage: it reports progress for a second, then keeps the file in the page as
 * a blob: URL. A file whose name starts with `fail` fails the first time, so Retry has something to
 * do. Removing the file stops it.
 */
const upload: MediaUpload = (file, { onProgress, signal }) =>
  new Promise((resolve, reject) => {
    const steps = 12;
    let step = 0;
    const timer = setInterval(() => {
      onProgress({ loaded: ++step, total: steps });
      if (step < steps) return;
      clearInterval(timer);
      if (file.name.startsWith("fail") && !failed.has(file.name)) {
        failed.add(file.name);
        reject(new Error("The demo's storage turned this one away"));
      } else resolve({ src: URL.createObjectURL(file) });
    }, 1200 / steps);
    signal.addEventListener("abort", () => {
      clearInterval(timer);
      reject(signal.reason);
    });
  });

/** A button of the app's own that picks files for the tray: `useFilePicker` adds them through `useComposer().addFiles`. */
function AttachButton() {
  const [pick, input] = useFilePicker();
  return (
    <>
      <button
        type="button"
        aria-label="Attach files"
        onMouseDown={(e) => e.preventDefault()}
        onClick={pick}
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
      >
        <EditorIcons.plus className="size-4" />
      </button>
      {input}
    </>
  );
}

/**
 * Files in a tray above the text: paste or drop them, or pick them with the button. Each uploads as
 * it goes in, and the message goes out once they are all in. From the start of the text, ← goes
 * into the tray and Backspace removes the file there. A file named `fail…` fails once, for Retry.
 */
export function AttachmentsDemo() {
  const [sent, setSent] = React.useState<{ text: string; files: string[] }[]>([]);
  const [message] = React.useState(() => union(defineComposer({ attachments: true }), defineMessage()));
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      {sent.map((message, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} data-testid="sent" className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {[message.text, ...message.files.map((name) => `📎 ${name}`)].filter(Boolean).join("\n")}
        </p>
      ))}
      <Editor.Root extension={message}>
        <MessageComposer
          placeholder="Message, or paste a file"
          upload={upload}
          onSend={({ text, attachments }) => setSent((s) => [...s, { text, files: attachments.map((a) => a.file.name) }])}
        >
          <MessageComposer.Attachments />
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <AttachButton />
            </MessageComposer.Start>
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}
