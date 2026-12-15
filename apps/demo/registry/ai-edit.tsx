"use client";

import { Popover } from "@base-ui/react/popover";
import { useChat } from "@ai-sdk/react";
import { markdownOf } from "@editor-components/markdown";
import { rangeAnchor, useEditorView, usePortalContainer, type VirtualAnchor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { ChatTransport, UIMessage } from "ai";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, type ReactNode, useContext, useState } from "react";
import { textOf } from "@/components/ai-chat";
import { defineMessageView, Message } from "@/components/message";
import { toolbarButton } from "@/components/ui/formatting-toolbar";
import { cn } from "@/lib/utils";

/** What the menu offers before anything is typed: Notion's edits on a selection. */
export const AI_EDITS = ["Improve writing", "Fix spelling & grammar", "Make shorter", "Make longer", "Simplify language"];

const replies = defineMessageView();

/** The selection as Markdown, read by the editor's own rules. */
export function selectionMarkdown(state: EditorState): string {
  return markdownOf(state).serialize(state.schema.topNodeType.create(null, state.selection.content().content));
}

/** What `aiEditPrompt` writes and a model is asked: the instruction, a blank line, then the selection's Markdown. */
export const aiEditPrompt = (instruction: string, selection: string) => `${instruction}\n\n${selection}`;

/** Puts Markdown in the document, read by the editor's own rules: in place of the selection, or after its block. */
export function insertMarkdown(view: EditorView, text: string, where: "replace" | "below") {
  const { state } = view;
  const doc = markdownOf(state).parse(text);
  const tr = state.tr;
  // Open at both ends, so a reply of one paragraph joins the text around the selection.
  if (where === "replace") tr.replaceSelection(doc.slice(1, doc.content.size - 1));
  else tr.insert(state.selection.$to.after(1), doc.content);
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

interface AiEditContextValue {
  open: (view: EditorView) => void;
}

const AiEditContext = createContext<AiEditContextValue | null>(null);

export interface AiEditProps {
  /** Where the instruction goes: your route's `DefaultChatTransport`. Its messages are `aiEditPrompt(instruction, selection)`. */
  transport: ChatTransport<UIMessage>;
  /** The edits offered before anything is typed. Default `AI_EDITS`. */
  edits?: string[];
  /** Inside: the toolbar that has `AiEdit.Trigger`. */
  children?: ReactNode;
}

/**
 * Ask AI on a selection: an instruction, typed or picked, goes with the selection's Markdown; the reply
 * streams in under it as a message, and goes in place of the selection, below it, again, or away.
 * Inside an editor whose extension has Markdown rules; put `AiEdit.Trigger` in the toolbar's `actions`.
 */
function Root({ transport, edits = AI_EDITS, children }: AiEditProps) {
  const [target, setTarget] = useState<{ view: EditorView; anchor: VirtualAnchor; selection: string } | null>(null);
  const [instruction, setInstruction] = useState("");
  const { messages, sendMessage, regenerate, setMessages, status, stop } = useChat({ transport });
  const container = usePortalContainer();
  const reply = textOf(messages.filter((m) => m.role === "assistant").at(-1));
  const busy = status === "submitted" || status === "streaming";
  const close = () => {
    stop();
    setMessages([]);
    setInstruction("");
    target?.view.focus();
    setTarget(null);
  };
  const ask = (text: string) => target && text.trim() && sendMessage({ text: aiEditPrompt(text.trim(), target.selection) });
  const use = (where: "replace" | "below") => {
    if (target) insertMarkdown(target.view, reply, where);
    close();
  };
  return (
    <AiEditContext.Provider
      value={{
        open: (view) => {
          const { from, to } = view.state.selection;
          setTarget({ view, anchor: rangeAnchor(view, { from, to }), selection: selectionMarkdown(view.state) });
        },
      }}
    >
      {children}
      <Popover.Root open={!!target} onOpenChange={(next) => !next && close()}>
        <Popover.Portal container={container}>
          <Popover.Positioner anchor={target?.anchor} side="bottom" align="start" sideOffset={8} collisionPadding={8} className="z-50">
            <Popover.Popup
              aria-label="Ask AI"
              className="flex w-[min(var(--available-width),32rem)] flex-col gap-2 rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background p-2 text-editor-menu-foreground text-sm shadow-editor-menu outline-none"
            >
              {messages.length > 0 && (
                <div className="max-h-72 overflow-y-auto px-2 py-1">
                  <Message extension={replies} markdown={reply} streaming={busy} />
                </div>
              )}
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) return;
                  ask(instruction);
                  setInstruction("");
                }}
              >
                <input
                  // biome-ignore lint/a11y/noAutofocus: the popover opens to take an instruction
                  autoFocus
                  aria-label="Instruction"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder={messages.length ? "Tell AI what to do next…" : "Ask AI to edit…"}
                  className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-2 outline-none placeholder:text-editor-menu-muted"
                />
                {busy && (
                  <button type="button" onClick={stop} className={action}>
                    Stop
                  </button>
                )}
              </form>
              {!busy && (
                <div role="group" aria-label={messages.length ? "Use the reply" : "Edits"} className="flex flex-col border-editor-menu-border border-t pt-1">
                  {messages.length
                    ? [
                        <button key="replace" type="button" className={item} onClick={() => use("replace")}>
                          Replace selection
                        </button>,
                        <button key="below" type="button" className={item} onClick={() => use("below")}>
                          Insert below
                        </button>,
                        <button key="again" type="button" className={item} onClick={() => regenerate()}>
                          Try again
                        </button>,
                        <button key="discard" type="button" className={item} onClick={close}>
                          Discard
                        </button>,
                      ]
                    : edits.map((edit) => (
                        <button key={edit} type="button" className={item} onClick={() => ask(edit)}>
                          {edit}
                        </button>
                      ))}
                </div>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </AiEditContext.Provider>
  );
}

const item = "flex h-8 items-center rounded-md px-2 text-left outline-none hover:bg-editor-menu-hover focus-visible:bg-editor-menu-hover";
const action = "h-7 rounded-md px-2 font-medium text-editor-menu-muted hover:bg-editor-menu-hover hover:text-editor-menu-foreground";

/** "Ask AI", for the formatting toolbar's `actions`: opens the menu on the selection. */
function Trigger({ className }: { className?: string }) {
  const context = useContext(AiEditContext);
  const view = useEditorView();
  if (!context) throw new Error("AiEdit.Trigger must be inside AiEdit.");
  return (
    <Toolbar.Button
      className={cn(toolbarButton, "px-2 font-medium", className)}
      command={(state) => !state.selection.empty}
      onClick={(e) => {
        e.preventDefault();
        if (view) context.open(view);
      }}
    >
      Ask AI
    </Toolbar.Button>
  );
}

export const AiEdit = Object.assign(Root, { Trigger });
