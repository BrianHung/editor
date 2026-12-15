import { AiEdit } from "@/components/ai-edit";
import { textOf } from "@/components/ai-chat";
import { mockChatTransport } from "@/components/mock-chat-transport";
import { PageEditor } from "@/components/page-editor";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";

const TYPOS: Record<string, string> = { Teh: "The", teh: "the", recieve: "receive", definately: "definitely", wich: "which" };

/** Answers in the browser: a few edits done by rule, as a model would do them, on the selection's Markdown. */
const transport = mockChatTransport({
  reply: (messages) => {
    const [instruction = "", selection = ""] = textOf(messages.filter((m) => m.role === "user").at(-1)).split(/\n\n([\s\S]*)/);
    const fixed = selection.replace(/\b\w+\b/g, (word) => TYPOS[word] ?? word);
    if (/shorter/i.test(instruction)) return /^[^.!?]*[.!?]?/.exec(fixed)?.[0] ?? fixed;
    if (/longer/i.test(instruction)) return `${fixed} Each one waits for the calls before it to stop, so a burst of keystrokes saves once.`;
    if (/simplify/i.test(instruction)) return fixed.replace(/\b(very|really|definitely|actually) /gi, "");
    return fixed;
  },
});

const PAGE =
  "<h2>Saving drafts</h2><p>Teh editor saves a draft after you stop typing, wich means you definately recieve every change. It is really very quick.</p><p>Select a sentence and press <strong>Ask AI</strong> in the toolbar.</p>";

/** Select text, press Ask AI, pick an edit: the reply streams in under the selection, then replaces it or goes below. */
export function AiEditDemo() {
  return (
    <div className="w-full max-w-2xl">
      <PageEditor.Root defaultContent={PAGE}>
        <PageEditor.Content />
        <AiEdit transport={transport}>
          <BubbleToolbar actions={<AiEdit.Trigger />} />
        </AiEdit>
      </PageEditor.Root>
    </div>
  );
}
