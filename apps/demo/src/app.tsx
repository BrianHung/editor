import { Check, Copy } from "lucide-react";
import { type ComponentType, useState } from "react";
import { ChatGPTScene } from "./looks/chatgpt";
import { ClaudeScene } from "./looks/claude";
import { LinearScene } from "./looks/linear";
import { NotionScene } from "./looks/notion";
import { SlackScene } from "./looks/slack";

import { version } from "../../../packages/react/package.json";

// Served from the npm package by jsDelivr, so installing needs no site of ours.
const REGISTRY = `https://cdn.jsdelivr.net/npm/@editor-components/react@${version}/r`;

const LOOKS: { id: string; label: string; surface: string; item: string; Scene: ComponentType }[] = [
  { id: "notion", label: "Notion", surface: "A page: / menu, toolbar over the selection, Notion's keys", item: "page-editor", Scene: NotionScene },
  { id: "linear", label: "Linear", surface: "An issue's description and a comment box, with @mentions", item: "page-editor", Scene: LinearScene },
  { id: "slack", label: "Slack", surface: "A message box with a formatting row; Enter sends, @ mentions", item: "message-composer", Scene: SlackScene },
  { id: "claude", label: "Claude", surface: "A prompt box", item: "message-composer", Scene: ClaudeScene },
  { id: "chatgpt", label: "ChatGPT", surface: "A prompt box", item: "message-composer", Scene: ChatGPTScene },
];

function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="group flex max-w-full items-center gap-2 rounded-md border bg-muted px-3 py-1.5 text-left font-mono text-[13px] active:scale-[0.99]"
    >
      <span className="truncate">{text}</span>
      {copied ? <Check className="size-3.5 flex-none" /> : <Copy className="size-3.5 flex-none text-muted-foreground" />}
    </button>
  );
}

export function App() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-14 px-4 py-14 sm:px-8">
      <header className="flex flex-col gap-4">
        <h1 className="font-semibold text-3xl tracking-tight">editor-components</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          shadcn for ProseMirror. Unstyled React parts on react-prosemirror, extensions that are plain ProseMirror, and Tailwind components you copy into your
          app. Every look below is the same components with different tokens.
        </p>
        <Command text={`npx shadcn@latest add ${REGISTRY}/page-editor.json`} />
      </header>
      {LOOKS.map(({ id, label, surface, item, Scene }) => (
        <section key={id} aria-label={label} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-medium text-lg">{label}</h2>
            <p className="text-muted-foreground text-sm">{surface}</p>
          </div>
          <div className="overflow-hidden rounded-xl border">
            <Scene />
          </div>
          <Command text={`npx shadcn@latest add ${REGISTRY}/${item}.json`} />
        </section>
      ))}
    </main>
  );
}
