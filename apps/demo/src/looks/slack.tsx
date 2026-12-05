import { isActive } from "@editor-components/core";
import { toggleBlockquote, toggleBulletList, toggleOrderedList } from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/extensions/link";
import { shallowEqual, Toolbar, useEditorState, useEditorView } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";
import { SFAt } from "sf-symbols-lib/monochrome/SFAt";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaperplaneFill } from "sf-symbols-lib/monochrome/SFPaperplaneFill";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { SFTextQuote } from "sf-symbols-lib/monochrome/SFTextQuote";
import { SFVideo } from "sf-symbols-lib/monochrome/SFVideo";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { FormattingToolbar, MarkButtons, toolbarButton } from "@/components/ui/formatting-toolbar";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { type LookComposerProps, ld, SceneFrame } from "./kit";
import { people } from "./people";

type Message = { id: number; author: string; color: string; time: string; text: string };

const INITIAL: Message[] = [
  { id: 1, author: "Grace Hopper", color: "#2d9ee0", time: "9:58 AM", text: "standup in 2, who's taking notes?" },
  { id: 2, author: "Alan Turing", color: "#1264a3", time: "9:59 AM", text: "I can. Agenda's in the canvas." },
  {
    id: 3,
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
  const list = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls to the newest message
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);
  return (
    <SceneFrame
      label="Slack"
      look="slack"
      className="flex-row border-[#dddddd] dark:border-[#35373b]"
      style={{ background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3"), fontFamily: "Lato, ui-sans-serif, system-ui, sans-serif" }}
    >
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[49px] shrink-0 items-center gap-2 px-4" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
          <span className="font-black text-[18px] leading-6"># general</span>
          <span className="text-[13px]" style={{ color: MUTED }}>
            5 members
          </span>
        </div>
        <div ref={list} className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2">
          <div className="mt-auto flex flex-col">
            {messages.map((m) => (
              <div key={m.id} className="flex gap-2 px-5 py-2 hover:bg-[light-dark(#f8f8f8,#222529)]">
                <span
                  className="flex size-9 flex-none items-center justify-center rounded-[8px] font-bold text-[15px] text-white"
                  style={{ background: m.color }}
                  aria-hidden
                >
                  {m.author[0]}
                </span>
                <div className="-mt-1 min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-black text-[15px] leading-[22px]">{m.author}</span>
                    <span className="text-[12px] leading-[17.6px]" style={{ color: MUTED }}>
                      {m.time}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-[22px]">{m.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="shrink-0 px-5 pb-5">
          <SlackComposer onSend={(text) => setMessages((m) => [...m, { id: Date.now(), author: "Ada Lovelace", color: "#e8912d", time: "now", text }])}>
            <MentionMenu people={people} />
          </SlackComposer>
        </div>
      </div>
    </SceneFrame>
  );
}

const DIVIDER_LINE = "mx-1 h-5 w-px self-center bg-editor-toolbar-border";

/**
 * Slack's message box: the formatting row above the text, the actions under it. "Show formatting"
 * hides and shows the row; every button runs on the text, and the arrow keys move between them.
 */
export function SlackComposer({ placeholder = "Message #general", onSend, children }: LookComposerProps) {
  const [formatting, setFormatting] = useState(true);
  return (
    <MessageComposer
      placeholder={placeholder}
      onSend={onSend}
      className="group/composer"
      contentClassName="min-h-[38.5px] py-2"
      footerClassName="px-1.5 py-1.5"
      header={formatting ? <Formatting /> : null}
      actions={<Actions formatting={formatting} onFormatting={() => setFormatting((on) => !on)} />}
      sendIcon={<SFPaperplaneFill size={15} />}
    >
      {children}
    </MessageComposer>
  );
}

function Formatting() {
  const view = useEditorView();
  const lists = useEditorState((state) => ({ ordered: isActive(state, "ordered_list"), bullet: isActive(state, "bullet_list") }), shallowEqual);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  const linked = useEditorState((state) => isActive(state, "link"));
  return (
    <FormattingToolbar
      marks={["strong", "em", "underline", "strike"]}
      className="h-[38px] rounded-t-[8px] px-1 pt-1.5 opacity-60 group-focus-within/composer:opacity-100"
    >
      <Toolbar.Separator className={DIVIDER_LINE} />
      <Toolbar.Button
        aria-label="Link"
        title="Link ⌘⇧U"
        className={toolbarButton}
        active={linked}
        command={(state) => !state.selection.empty || linked}
        onClick={(e) => {
          // The link popover takes focus; the toolbar mustn't give it back to the text.
          e.preventDefault();
          if (view) openLinkEditor()(view.state, view.dispatch, view);
        }}
      >
        <SFLink size={16} />
      </Toolbar.Button>
      <Toolbar.Separator className={DIVIDER_LINE} />
      <Toolbar.Button aria-label="Ordered list" title="Ordered list ⌘⇧7" className={toolbarButton} active={lists.ordered} command={toggleOrderedList()}>
        <SFListNumber size={16} />
      </Toolbar.Button>
      <Toolbar.Button aria-label="Bulleted list" title="Bulleted list ⌘⇧8" className={toolbarButton} active={lists.bullet} command={toggleBulletList()}>
        <SFListBullet size={16} />
      </Toolbar.Button>
      <Toolbar.Separator className={DIVIDER_LINE} />
      <Toolbar.Button aria-label="Blockquote" title="Blockquote ⌘⇧9" className={toolbarButton} active={quoted} command={toggleBlockquote()}>
        <SFTextQuote size={16} />
      </Toolbar.Button>
      <Toolbar.Separator className={DIVIDER_LINE} />
      <MarkButtons marks={["code"]} />
      <Toolbar.Block node="code_block" aria-label="Code block" title="Code block ⌘⌥⇧C" className={toolbarButton}>
        <SFChevronLeftForwardslashChevronRight size={16} />
      </Toolbar.Block>
    </FormattingToolbar>
  );
}

const ICON =
  "inline-flex size-7 items-center justify-center rounded-[4px] text-editor-toolbar-foreground outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-[#1264a3] aria-pressed:text-editor-toolbar-active";

function Actions({ formatting, onFormatting }: { formatting: boolean; onFormatting: () => void }) {
  const view = useEditorView();
  return (
    <span className="flex items-center gap-1">
      <button type="button" aria-label="Attach" className={`${ICON} -mr-0.5 rounded-full bg-editor-toolbar-hover`}>
        <SFPlus size={13} />
      </button>
      <button
        type="button"
        aria-label="Show formatting"
        aria-pressed={formatting}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onFormatting}
        className={ICON}
      >
        <SFTextformat size={16} />
      </button>
      <EmojiPickerButton aria-label="Emoji" className={ICON}>
        <SFFaceSmiling size={16} />
      </EmojiPickerButton>
      <button
        type="button"
        aria-label="Mention someone"
        className={ICON}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          // As Slack does: an @ at the cursor, which opens the menu of people.
          if (!view) return;
          const { state } = view;
          const before = state.selection.$from.nodeBefore?.text?.slice(-1);
          view.dispatch(state.tr.insertText(before && !/\s/.test(before) ? " @" : "@"));
          view.focus();
        }}
      >
        <SFAt size={16} />
      </button>
      <span aria-hidden className={DIVIDER_LINE.replace("mx-1", "mx-1.5")} />
      <button type="button" aria-label="Record video clip" className={ICON}>
        <SFVideo size={15} />
      </button>
      <button type="button" aria-label="Record audio clip" className={ICON}>
        <SFMicrophone size={15} />
      </button>
    </span>
  );
}

function Sidebar() {
  return (
    <nav
      aria-hidden
      className="hidden w-[260px] shrink-0 flex-col @min-[880px]:flex"
      style={{ background: ld("#3f0e40", "#19171d"), color: ld("rgb(255 255 255 / 0.7)", "#ababad") }}
    >
      <div className="flex h-[49px] items-center gap-1 px-4 font-black text-[18px] text-white" style={{ borderBottom: "1px solid rgb(255 255 255 / 0.1)" }}>
        Atlas
        <SFChevronDown size={10} />
        <span className="ml-auto flex size-8 items-center justify-center rounded-full bg-white text-[#3f0e40]">
          <SFSquareAndPencil size={14} />
        </span>
      </div>
      <div className="mt-3 flex h-7 items-center gap-1.5 px-4 text-[15px]">
        <SFChevronDown size={9} />
        Channels
      </div>
      {CHANNELS.map((c) => (
        <div
          key={c}
          className="mx-2 flex h-7 items-center gap-2 rounded-[6px] px-2.5 text-[15px]"
          style={c === "general" ? { background: "#1164a3", color: "#fff", fontWeight: 700 } : undefined}
        >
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
