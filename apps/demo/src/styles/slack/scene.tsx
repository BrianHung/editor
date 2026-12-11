import { Editor } from "@editor-components/react";
import { DOMSerializer, type Node } from "prosemirror-model";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SFBubbleLeft } from "sf-symbols-lib/monochrome/SFBubbleLeft";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFDocumentBadgePlus } from "sf-symbols-lib/monochrome/SFDocumentBadgePlus";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { cn } from "@/lib/utils";
import { ld, SceneFrame } from "../kit";
import { people } from "../people";
import { MessageComposer } from "@/components/message-composer";
import { SlackComposer, slackMessage } from "./composer";

type Message = { id: number; author: string; color: string; time: string; text: string; doc?: Node };

const INITIAL: Message[] = [
  { id: 1, author: "Grace Hopper", color: "#2d9ee0", time: "9:58 AM", text: "standup in 2, who's taking notes?" },
  { id: 2, author: "Alan Turing", color: "#1264a3", time: "9:59 AM", text: "I can." },
  { id: 3, author: "Alan Turing", color: "#1264a3", time: "9:59 AM", text: "Agenda's in the canvas." },
  {
    id: 4,
    author: "Ada Lovelace",
    color: "#e8912d",
    time: "10:02 AM",
    text: "Shipping the editor gallery today 🎉 Try ⌘B, a list, or an @mention in the box below.",
  },
];

const MUTED = ld("#616061", "#ababad");
const DIVIDER = ld("#dddddd", "#35373b");
const CHANNELS = ["announcements", "design", "general", "random"];

export function SlackScene() {
  const [messages, setMessages] = useState(INITIAL);
  // The message open to edit: ↑ in the empty box opens your last, as in Slack.
  const [editing, setEditing] = useState<number | null>(null);
  const save = (id: number, text: string, doc: Node) => {
    setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, text, doc } : m)));
    setEditing(null);
  };
  const list = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls to the newest message
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);
  return (
    <SceneFrame
      label="Slack"
      styleId="slack"
      className="flex-row border-[#dddddd] dark:border-[#35373b]"
      style={{ background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3"), fontFamily: "Lato, ui-sans-serif, system-ui, sans-serif" }}
    >
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[49px] shrink-0 items-center gap-2 px-4">
          <span className="font-black text-[18px] leading-6"># general</span>
          <span className="text-[13px]" style={{ color: MUTED }}>
            5 members
          </span>
        </div>
        <Tabs />
        <div ref={list} className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2">
          <div className="mt-auto flex flex-col">
            {messages.map((m, i) => {
              // A message after one of the same author's reads on under it, as in Slack: no avatar or
              // name, its time in the avatar's place while hovered, 4px between them.
              const continues = messages[i - 1]?.author === m.author;
              const continued = messages[i + 1]?.author === m.author;
              const row = cn("group flex gap-2 px-5 hover:bg-[light-dark(#f8f8f8,#222529)]", continues ? "pt-1" : "pt-2", continued ? "pb-1" : "pb-2");
              return continues ? (
                <div key={m.id} className={row}>
                  <span className="w-9 flex-none text-right text-[12px] leading-[22px] opacity-0 group-hover:opacity-100" style={{ color: MUTED }}>
                    {m.time.replace(/ [AP]M$/, "")}
                  </span>
                  <div className="min-w-0 flex-1">
                    {editing === m.id ? <EditBox message={m} onSave={save} onCancel={() => setEditing(null)} /> : <MessageText text={m.text} doc={m.doc} />}
                  </div>
                </div>
              ) : (
                <div key={m.id} className={row}>
                  <span
                    className="flex size-9 flex-none items-center justify-center rounded-[8px] font-bold text-[15px] text-white"
                    style={{ background: m.color }}
                    aria-hidden
                  >
                    {m.author[0]}
                  </span>
                  <div className="-mt-1 min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-black text-[15px] text-[light-dark(#1d1c1d,#f8f8f8)] leading-[22.5px]">{m.author}</span>
                      <span className="text-[12px] leading-[18px]" style={{ color: MUTED }}>
                        {m.time}
                      </span>
                    </div>
                    {editing === m.id ? <EditBox message={m} onSave={save} onCancel={() => setEditing(null)} /> : <MessageText text={m.text} doc={m.doc} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {/* The hint under the box ("Shift + Return to add a new line") takes the 24px below it. */}
        <div className="shrink-0 px-5 pb-1">
          <SlackComposer
            onSend={({ text, doc }) => setMessages((m) => [...m, { id: Date.now(), author: "Ada Lovelace", color: "#e8912d", time: "now", text, doc }])}
            onEditLast={() => setEditing([...messages].reverse().find((m) => m.author === ME)?.id ?? null)}
          />
        </div>
      </div>
    </SceneFrame>
  );
}

/**
 * The channel's tabs under its name, measured in Slack: 38px tabs of a 16px icon and 13px bold
 * label, 8px in and 4px apart, the open one underlined 2px in the theme's purple; the header's
 * rule under them. Drawn, not working, like the sidebar.
 */
const TAB = { color: ld("rgb(69 68 71)", "rgb(185 186 189)") };
const OPEN_TAB = { color: ld("#1d1c1d", "#f8f8f8"), boxShadow: `inset 0 -2px 0 0 ${ld("rgb(131 56 138)", "rgb(227 206 235)")}` };

function Tabs() {
  return (
    <div aria-hidden className="flex h-[38px] shrink-0 gap-1 pl-4 font-bold text-[13px] leading-[16.25px]" style={{ boxShadow: `inset 0 -1px 0 0 ${DIVIDER}` }}>
      <span className="flex items-center gap-1 p-2" style={OPEN_TAB}>
        <SFBubbleLeft size={16} />
        Messages
      </span>
      <span className="flex items-center gap-1 p-2" style={TAB}>
        <SFDocumentBadgePlus size={16} />
        Add canvas
      </span>
      <span className="flex w-8 items-center justify-center" style={TAB}>
        <SFPlus size={14} />
      </span>
    </div>
  );
}

/** You, in the demo: the messages ↑ edits. */
const ME = "Ada Lovelace";

/** A plain message as a document, to edit. */
const plain = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] });

/** Your message, open to edit in place: Slack's keys, with Cancel and Save; Escape cancels, Enter saves. */
function EditBox({ message, onSave, onCancel }: { message: Message; onSave: (id: number, text: string, doc: Node) => void; onCancel: () => void }) {
  const [extension] = useState(slackMessage);
  return (
    <Editor.Root extension={extension} defaultContent={message.doc ?? plain(message.text)}>
      <MessageComposer editing autoFocus onSend={({ text, doc }) => onSave(message.id, text, doc)} onCancel={onCancel} className="mt-1">
        <MessageComposer.Content className="min-h-[38.5px] py-2" />
        <MessageComposer.Footer className="px-1.5 py-1.5">
          <MessageComposer.Start />
          <MessageComposer.End className="gap-2">
            <MessageComposer.Cancel />
            <MessageComposer.Send />
          </MessageComposer.End>
        </MessageComposer.Footer>
      </MessageComposer>
    </Editor.Root>
  );
}

/** A message's text: as typed, or as the box drew it (marks, lists, mentions) for one just sent. */
function MessageText({ text, doc }: { text: string; doc?: Node }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !doc) return;
    element.replaceChildren(DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content, { document: element.ownerDocument }));
  }, [doc]);
  return (
    <div ref={ref} data-slot="message-text" className="whitespace-pre-wrap break-words text-[15px] leading-[22.5px]">
      {doc ? null : text}
    </div>
  );
}

/** Measured in Slack's default theme: a sidebar tinted by the workspace's purple, the open channel in its deeper purple. */
const SIDEBAR = { background: ld("rgb(254 252 255)", "rgb(30 15 33)"), color: ld("rgb(57 6 58 / 0.8)", "rgb(227 206 235 / 0.8)") };
const SELECTED = { background: ld("#611f69", "#7d3986"), color: ld("#f9edff", "#efe1f5"), fontWeight: 700 };

function Sidebar() {
  return (
    <nav aria-hidden className="hidden w-[260px] shrink-0 flex-col @min-[880px]:flex" style={SIDEBAR}>
      <div className="flex h-[49px] items-center gap-1 px-4 font-black text-[18px]" style={{ color: ld("#39063a", "#f8f8f8") }}>
        Atlas
        <SFChevronDown size={10} />
        <span className="ml-auto flex size-7 items-center justify-center rounded-[8px]" style={{ color: SIDEBAR.color }}>
          <SFSquareAndPencil size={14} />
        </span>
      </div>
      <div className="mt-3 flex h-7 items-center gap-1.5 px-4 text-[15px]">
        <SFChevronDown size={9} />
        Channels
      </div>
      {CHANNELS.map((c) => (
        <div key={c} className="mx-2 flex h-7 items-center gap-2 rounded-[6px] px-2.5 text-[15px]" style={c === "general" ? SELECTED : undefined}>
          <span className="w-3 text-center opacity-80">#</span>
          {c}
        </div>
      ))}
      <div className="mt-3 flex h-7 items-center gap-1.5 px-4 text-[15px]">
        <SFChevronDown size={9} />
        Direct messages
      </div>
      {people.slice(1, 4).map((p) => (
        <div key={p.id} className="mx-2 flex h-7 items-center gap-2 rounded-[6px] px-2.5 text-[15px]">
          <span className="flex size-5 items-center justify-center rounded-[4px] bg-[#e8912d] font-bold text-[11px] text-white">{p.name[0]}</span>
          {p.name}
        </div>
      ))}
    </nav>
  );
}
