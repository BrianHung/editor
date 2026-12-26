"use client";

import { Menu } from "@base-ui/react/menu";
import { useChat } from "@ai-sdk/react";
import { markdownOf, markdownSlice } from "@editor-components/markdown";
import { rangeAnchor, usePhrase, type VirtualAnchor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { type ChatStatus, type ChatTransport, isTextUIPart, type UIMessage } from "ai";
import type { EditorState } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuSeparator, useMenuFilter } from "@/components/ui/editor-menu";
import { messageView, Message } from "@/components/message";
import { toolbarButton } from "@/components/ui/formatting-toolbar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useFinalFocus } from "@/components/ui/editor-popover";

/** The edits offered on a selection before anything is typed. */
export const aiEdits = ["Improve writing", "Fix spelling & grammar", "Make shorter", "Make longer", "Simplify language"];

const replies = messageView();

/** A turn's text: its text parts, in order. */
export const textOf = (message?: UIMessage) =>
  message?.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("") ?? "";

/** The selection as Markdown, read by the editor's own rules. */
export function selectionMarkdown(state: EditorState): string {
  return markdownOf(state).serialize(state.schema.topNodeType.create(null, state.selection.content().content));
}

/** The message sent: the instruction, a blank line, then the selection's Markdown. */
export const aiEditPrompt = (instruction: string, selection: string) => `${instruction}\n\n${selection}`;

/**
 * Puts Markdown in the document, read by the editor's own rules as a paste of it is: in place of the
 * selection, joining the text around it, or after the selection's block. Empty Markdown changes nothing.
 */
export function insertMarkdown(view: EditorView, text: string, where: "replace" | "below") {
  if (!text.trim()) return;
  const { state } = view;
  const slice = markdownSlice(state, text);
  const tr = where === "replace" ? state.tr.replaceSelection(slice) : state.tr.insert(state.selection.$to.after(1), slice.content);
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/** What the menu offers on a reply: its uses once it is in and not empty, else asking again and leaving. */
export function replyActions(status: ChatStatus, reply: string): ("replace" | "below" | "again" | "discard")[] {
  if (status === "submitted" || status === "streaming") return [];
  return status === "ready" && reply.trim() ? ["replace", "below", "again", "discard"] : ["again", "discard"];
}

const ACTION_LABELS = { replace: "Replace selection", below: "Insert below", again: "Try again", discard: "Discard" };

const AiEditContext = createContext<{ open: (view: EditorView) => void } | null>(null);

/** `AiEdit`'s props; the rest go to its menu's popup (`EditorMenuContent`). */
export interface AiEditProps extends Omit<ComponentProps<typeof EditorMenuContent>, "children" | "anchor"> {
  /** Where the instruction goes: your route's `DefaultChatTransport`. Its messages are `aiEditPrompt(instruction, selection)`. */
  transport: ChatTransport<UIMessage>;
  /** The edits offered before anything is typed. Default `aiEdits`. */
  edits?: string[] | undefined;
  /** Inside: the toolbar that has `AiEdit.Trigger`. */
  children?: ReactNode | undefined;
}

/** The menu's session: the selection it edits, the chat about it, and what each choice does to them. */
function useAiEditSession(transport: AiEditProps["transport"]) {
  const [target, setTarget] = useState<{ view: EditorView; anchor: VirtualAnchor; selection: string } | null>(null);
  const filter = useMenuFilter();
  const { messages, sendMessage, regenerate, setMessages, status, stop, error } = useChat({ transport });
  const reply = textOf(messages.filter((m) => m.role === "assistant").at(-1));
  const busy = status === "submitted" || status === "streaming";
  const instruction = filter.query.trim();
  const context = useMemo(
    () => ({
      open(view: EditorView) {
        const { from, to } = view.state.selection;
        setTarget({ view, anchor: rangeAnchor(view, { from, to }), selection: selectionMarkdown(view.state) });
      },
    }),
    [],
  );
  const close = () => {
    stop();
    setMessages([]);
    filter.provider.onValueChange("");
    target?.view.focus();
    setTarget(null);
  };
  const ask = (text: string) => {
    if (!target) return;
    filter.provider.onValueChange("");
    sendMessage({ text: aiEditPrompt(text, target.selection) });
  };
  const act = (action: keyof typeof ACTION_LABELS) => {
    if (action === "again") return regenerate();
    if (action !== "discard" && target) insertMarkdown(target.view, reply, action);
    close();
  };
  return { target, filter, messages, status, error, stop, reply, busy, instruction, context, close, ask, act, asked: messages.length > 0 };
}

/**
 * Ask AI on a selection: an instruction, typed or picked, goes with the selection's Markdown; the reply
 * streams in under it as a message, and goes in place of the selection, below it, again, or away.
 * Typing filters the edits; Enter on what was typed asks it. Inside an editor whose extension has
 * Markdown rules; put `AiEdit.Trigger` in the toolbar's `actions`.
 */
function Root({ transport, edits = aiEdits, children, className, ...props }: AiEditProps) {
  const finalFocus = useFinalFocus();
  const { target, filter, status, error, stop, reply, busy, instruction, context, close, ask, act, asked } = useAiEditSession(transport);
  const say = usePhrase();
  return (
    <AiEditContext.Provider value={context}>
      {children}
      <Menu.FilterProvider {...filter.provider}>
        <EditorMenu {...filter.root} open={!!target} onOpenChange={(next: boolean) => !next && close()}>
          <EditorMenuContent
            aria-label={say("Ask AI")}
            data-menu="ask-ai"
            anchor={target?.anchor}
            sideOffset={8}
            className={cn("flex w-[min(var(--available-width),32rem)] flex-col", className)}
            finalFocus={finalFocus}
            {...filter.popup}
            {...props}
          >
            {asked && (
              <div data-slot="ai-edit-reply" className="max-h-72 overflow-y-auto px-2 py-1">
                <Message extensions={replies} markdownSource={reply} streaming={busy} />
              </div>
            )}
            {error && (
              <p data-slot="ai-edit-error" role="alert" className="px-2 py-1 text-muted-foreground">
                {error.message || say("Something went wrong.")}
              </p>
            )}
            <Menu.Input
              data-slot="ai-edit-input"
              aria-label={say("Instruction")}
              placeholder={say(asked ? "Tell AI what to do next…" : "Ask AI to edit…")}
              autoComplete="off"
              className="h-8 rounded-md bg-transparent px-2 text-popover-foreground outline-none placeholder:text-muted-foreground"
            />
            <EditorMenuSeparator />
            <Menu.List aria-label={say(asked ? "Use the reply" : "Edits")} className="flex flex-col outline-none">
              {busy ? (
                <EditorMenuItem label={say("Stop")} closeOnClick={false} onClick={stop}>
                  {say("Stop")}
                </EditorMenuItem>
              ) : (
                <>
                  {(asked ? replyActions(status, reply) : []).map((action) => (
                    <EditorMenuItem key={action} closeOnClick={false} onClick={() => act(action)}>
                      {say(ACTION_LABELS[action])}
                    </EditorMenuItem>
                  ))}
                  {!asked &&
                    edits.map((edit) => (
                      <EditorMenuItem key={edit} closeOnClick={false} onClick={() => ask(edit)}>
                        {say(edit)}
                      </EditorMenuItem>
                    ))}
                  {instruction && (
                    <EditorMenuItem label={instruction} closeOnClick={false} onClick={() => ask(instruction)}>
                      {say("Ask AI: $1", instruction)}
                    </EditorMenuItem>
                  )}
                </>
              )}
            </Menu.List>
          </EditorMenuContent>
        </EditorMenu>
      </Menu.FilterProvider>
    </AiEditContext.Provider>
  );
}

/** "Ask AI", for the formatting toolbar's `actions`: opens the menu on the selection, where the text can be edited. */
function Trigger({ className, ...props }: Omit<ComponentProps<typeof Toolbar.Button>, "command">) {
  const context = useContext(AiEditContext);
  if (!context) throw new Error("AiEdit.Trigger must be inside AiEdit.");
  const { open } = context;
  const say = usePhrase();
  const command = useCallback<Command>(
    (state, dispatch, view) => {
      if (state.selection.empty) return false;
      if (dispatch && view) open(view);
      return true;
    },
    [open],
  );
  return (
    <Toolbar.Button
      data-slot="ai-edit-trigger"
      render={<Button variant="ghost" />}
      className={cn(toolbarButton, "px-2 font-medium", className)}
      command={command}
      {...props}
    >
      {say("Ask AI")}
    </Toolbar.Button>
  );
}

export const AiEdit = Object.assign(Root, { Trigger });
