import { Menu } from "@base-ui/react/menu";
import { defineAutocomplete, openCompletion } from "@editor-components/autocomplete";
import { defineKeymap, enter, isActive, Priority, union, withPriority } from "@editor-components/core";
import {
  defineHeading,
  defineHorizontalRule,
  insertHorizontalRule,
  splitListItem,
  toggleBlockquote,
  toggleBulletList,
  toggleOrderedList,
} from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/link-popover";
import { defaultMentionKinds, mentionBeforeToText } from "@editor-components/mentions";
import { shallowEqual, useCommand, useEditorState, useEditorView, usePortalContainer } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { restyle, TEXT_BLOCKS } from "@/components/ui/block-types";
import { FormattingToolbar, markTypes, toolbarButton } from "@/components/ui/formatting-toolbar";
import { defineMessage, MessageComposer, send } from "@/components/message-composer";
import { MenuAnchor } from "@/components/ui/autocomplete-menu";
import type { StyleComposerProps } from "../style";
import { loadDirectory, SlackMenus, slackSource } from "./menus";
import { type Tip, Tips, WithTip } from "./tips";

/** A line between groups of buttons: 1px of --editor-toolbar-border, 20px tall. */
const DIVIDER_LINE = "h-5 w-px flex-none bg-editor-toolbar-border";

export function SlackComposer({ placeholder = "Message #general", onSend, children }: StyleComposerProps) {
  // On a phone the box starts as one line, its formatting a tap on "Aa" away, as Slack's mobile one does.
  const [formatting, setFormatting] = useState(() => typeof matchMedia === "undefined" || !matchMedia("(max-width: 639px)").matches);
  const [text, setText] = useState<HTMLElement | null>(null);
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  // The members and channels start loading with the box, as Slack's do with the app.
  useEffect(() => {
    loadDirectory();
  }, []);
  const [extension] = useState(() =>
    union(
      // `@` and `#` are lists that load: the members and channels, as a server would answer; `/` is Slack's shortcuts.
      defineAutocomplete({ sources: [slackSource] }),
      // Backspace after a mention turns it back into its text, less a letter, and opens the list on it.
      withPriority(
        defineKeymap({
          Backspace: (state, dispatch, view) => {
            if (!mentionBeforeToText()(state, dispatch)) return false;
            if (view) openCompletion()(view.state, view.dispatch, view);
            return true;
          },
        }),
        Priority.high,
      ),
      defineMessage({
        placeholder,
        onSend: (message, doc) => latest.current(message, doc),
        mentions: { kinds: { ...defaultMentionKinds, channel: { prefix: "#" }, broadcast: { prefix: "@" } } },
      }),
      defineHeading(),
      defineHorizontalRule(),
      // In a list, Shift+Enter (the box's Enter) starts the next item, and on an empty one, however deep, leaves the whole list.
      withPriority(enter.handler(splitListItem({ leave: "list" })), Priority.high),
    ),
  );
  // Menus open over the box, their bottom edge just inside the text's top, and along the line at the
  // trigger: their left edge 17px left of its glyph.
  const anchor = useMemo(() => ({ element: text, sideOffset: -3, alignOffset: -17, followChip: true }), [text]);
  return (
    <MenuAnchor.Provider value={anchor}>
      <Tips>
        {/* The hint under the box shows while it has focus. */}
        <div className="group/slack-input @container">
          <MessageComposer
            placeholder={placeholder}
            onSend={onSend}
            extension={extension}
            className="group/composer focus-within:shadow-[0_1px_2px_rgb(0_0_0/0.047)]"
            contentClassName="min-h-[38.5px] py-2"
            footerClassName="px-1.5 py-1.5"
            header={formatting ? <Formatting /> : null}
            actions={<Actions formatting={formatting} onFormatting={() => setFormatting((on) => !on)} />}
            sendButton={
              <>
                <ManageDrafts />
                <SendNow onSend={onSend} />
              </>
            }
            sendOptions={<ScheduleButton />}
          >
            <TextElement onElement={setText} />
            <SlackMenus />
            <NewLineHint />
            {children}
          </MessageComposer>
        </div>
      </Tips>
    </MenuAnchor.Provider>
  );
}

function TextElement({ onElement }: { onElement: (element: HTMLElement | null) => void }) {
  const view = useEditorView();
  useEffect(() => onElement(view?.dom ?? null), [view, onElement]);
  return null;
}

/** "Shift + Return to add a new line", under the box's right edge, while it has focus and text. */
function NewLineHint() {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  return (
    <p
      aria-hidden
      className="invisible mt-1 h-4 truncate pr-2 text-right font-editor text-(--editor-hint-foreground) text-[10.5px] leading-4 group-focus-within/slack-input:visible"
    >
      {!empty && (
        <>
          <b>Shift + Return</b> to add a new line
        </>
      )}
    </p>
  );
}

/** The marks in Slack's order, with its keys spelled as its tooltips spell them. */
const MARKS = restyle(markTypes(["strong", "em", "underline", "strike"]), [
  { keys: ["⌘", "B"] },
  { keys: ["⌘", "I"] },
  { keys: ["⌘", "U"] },
  { keys: ["⌘", "Shift", "X"] },
]);

/** A toolbar button and its tooltip: name and keys. */
function TipButton({ tip, children }: { tip: Tip; children: ReactElement }) {
  return <WithTip tip={tip}>{children}</WithTip>;
}

function Formatting() {
  const view = useEditorView();
  const lists = useEditorState((state) => ({ ordered: isActive(state, "ordered_list"), bullet: isActive(state, "bullet_list") }), shallowEqual);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  const linked = useEditorState((state) => isActive(state, "link"));
  const canLink = useEditorState((state) => !state.selection.empty || isActive(state, "link"));
  return (
    <FormattingToolbar
      marks={[]}
      // Faded until the box has focus; a hover changes nothing, but on a button that's on. On a phone
      // the row scrolls, its end fading out, and padded by the fade so the last button scrolls clear.
      className="h-[38px] items-start gap-1 rounded-t-[8px] p-1 *:mt-0.5 max-sm:overflow-x-auto max-sm:overflow-y-hidden max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_left,transparent,black_24px)] max-sm:[scrollbar-width:none] max-sm:*:shrink-0 [&>button]:opacity-30 group-focus-within/composer:[&>button]:opacity-100"
    >
      {MARKS.map((m) => (
        <TipButton key={m.mark} tip={{ label: m.label, keys: m.keys }}>
          <Toolbar.Mark mark={m.mark} aria-label={m.label} className={toolbarButton}>
            <m.icon className="size-[18px]" />
          </Toolbar.Mark>
        </TipButton>
      ))}
      <TextStyleMenu />
      <Toolbar.Separator className={`${DIVIDER_LINE} mx-0.5 !mt-[5px]`} />
      <WithTip tip={{ label: "Link", keys: ["⌘", "Shift", "U"] }} disabled={!canLink}>
        <Toolbar.Button
          aria-label="Link"
          className={toolbarButton}
          active={linked}
          command={(state) => !state.selection.empty || linked}
          onClick={(e) => {
            // The link popover takes focus; the toolbar mustn't give it back to the text.
            e.preventDefault();
            if (view) openLinkEditor()(view.state, view.dispatch, view);
          }}
        >
          <EditorIcons.link className="size-[18px]" />
        </Toolbar.Button>
      </WithTip>
      <TipButton tip={{ label: "Ordered list", keys: ["⌘", "Shift", "7"] }}>
        <Toolbar.Button aria-label="Ordered list" className={toolbarButton} active={lists.ordered} command={toggleOrderedList()}>
          <EditorIcons.orderedList className="size-[18px]" />
        </Toolbar.Button>
      </TipButton>
      <TipButton tip={{ label: "Bulleted list", keys: ["⌘", "Shift", "8"] }}>
        <Toolbar.Button aria-label="Bulleted list" className={toolbarButton} active={lists.bullet} command={toggleBulletList()}>
          <EditorIcons.bulletList className="size-[18px]" />
        </Toolbar.Button>
      </TipButton>
      <Toolbar.Separator className={`${DIVIDER_LINE} mx-0.5 !mt-[5px]`} />
      <TipButton tip={{ label: "Blockquote", keys: ["⌘", "Shift", "9"] }}>
        <Toolbar.Button aria-label="Blockquote" className={toolbarButton} active={quoted} command={toggleBlockquote()}>
          <EditorIcons.quote className="size-[18px]" />
        </Toolbar.Button>
      </TipButton>
      <TipButton tip={{ label: "Code", keys: ["⌘", "Shift", "C"] }}>
        <Toolbar.Mark mark="code" aria-label="Code" className={toolbarButton}>
          <EditorIcons.code className="size-[18px]" />
        </Toolbar.Mark>
      </TipButton>
      <TipButton tip={{ label: "Code block", keys: ["⌘", "Option", "Shift", "C"] }}>
        <Toolbar.Block node="code_block" aria-label="Code block" className={toolbarButton}>
          <EditorIcons.codeBlock className="size-[18px]" />
        </Toolbar.Block>
      </TipButton>
      <TipButton tip={{ label: "Divider" }}>
        <Toolbar.Button aria-label="Divider" className={toolbarButton} command={insertHorizontalRule()}>
          <EditorIcons.horizontalRule className="size-[18px]" />
        </Toolbar.Button>
      </TipButton>
    </FormattingToolbar>
  );
}

/** Text and headings in Slack's words, each with its glyph. */
const TEXT_STYLES = restyle(TEXT_BLOCKS, [
  { value: "p", label: "Paragraph", glyph: <EditorIcons.paragraph className="size-[16px]" /> },
  { value: "h1", label: "Big heading", glyph: <Heading level={1} /> },
  { value: "h2", label: "Medium heading", glyph: <Heading level={2} /> },
  { value: "h3", label: "Small heading", glyph: <Heading level={3} /> },
]);

function Heading({ level }: { level: number }) {
  return (
    <span className="font-bold text-[13px] leading-none">
      H<sub className="text-[8px]">{level}</sub>
    </span>
  );
}

/** A Slack menu's row: 28px, its highlight Slack's blue. */
const MENU_ROW =
  "group/item relative flex h-7 cursor-default select-none items-center gap-2 px-6 text-(length:--editor-font-size) outline-none data-highlighted:bg-(--editor-menu-accent) data-highlighted:text-white";
/** A Slack menu: 4px corners, 12px above and below its rows. */
const MENU_POPUP = "font-editor rounded-[4px] bg-editor-menu-background py-3 text-editor-menu-foreground shadow-editor-menu outline-none";

/** ¶: the line as a paragraph or one of three headings, the current one checked. */
function TextStyleMenu() {
  const view = useEditorView();
  const container = usePortalContainer();
  const current = useEditorState((state) => {
    const { $from } = state.selection;
    return $from.parent.type.name === "heading" ? `h${$from.parent.attrs.level}` : "p";
  });
  return (
    <Menu.Root>
      <WithTip tip={{ label: "Paragraph" }}>
        <Menu.Trigger aria-label="Paragraph" className={`${toolbarButton} w-11 gap-0 px-1`}>
          <EditorIcons.paragraph className="size-[18px]" />
          <EditorIcons.chevronDown className="size-[9px] ml-1" />
        </Menu.Trigger>
      </WithTip>
      <Menu.Portal container={container}>
        <Menu.Positioner side="top" align="start" sideOffset={4} alignOffset={-14} collisionPadding={8} className="z-50">
          <Menu.Popup finalFocus={() => view?.dom ?? true} className={`${MENU_POPUP} w-62`}>
            <Menu.RadioGroup
              value={current}
              onValueChange={(value: string) => {
                const style = TEXT_STYLES.find((s) => s.value === value);
                if (view && style) style.command(view.state, view.dispatch, view);
              }}
            >
              {TEXT_STYLES.map((style) => (
                <Menu.RadioItem key={style.value} value={style.value} closeOnClick className={`${MENU_ROW} data-checked:text-(--editor-link)`}>
                  <Menu.RadioItemIndicator className="absolute left-1 flex w-5 justify-center">
                    <EditorIcons.check className="size-[14px]" />
                  </Menu.RadioItemIndicator>
                  <span aria-hidden className="flex w-4 justify-center">
                    {style.glyph}
                  </span>
                  {style.label}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const ICON =
  "inline-flex size-7 items-center justify-center rounded-[4px] text-editor-toolbar-foreground outline-none hover:bg-[light-dark(#eaeaea,#212428)] hover:text-editor-toolbar-active focus-visible:ring-2 focus-visible:ring-(--editor-focus-ring) disabled:text-(--editor-toolbar-disabled) disabled:opacity-30";

/** Types `text` at the caret, after a space if the caret follows a word, and opens its menu. */
function useTypeTrigger(text: string) {
  const view = useEditorView();
  return () => {
    if (!view) return;
    const { state } = view;
    const before = state.selection.$from.nodeBefore?.text?.slice(-1);
    const at = state.selection.from;
    const typed = before && !/\s/.test(before) ? ` ${text}` : text;
    // As typed text, so the trigger's menu opens.
    if (!view.someProp("handleTextInput", (f) => f(view, at, at, typed, () => state.tr.insertText(typed)))) view.dispatch(state.tr.insertText(typed));
    view.focus();
  };
}

function Actions({ formatting, onFormatting }: { formatting: boolean; onFormatting: () => void }) {
  const mention = useTypeTrigger("@");
  const command = useTypeTrigger("/");
  // A shortcut starts the message, so it's offered only while the box is empty.
  const empty = useEditorState((state) => !state.doc.textContent);
  return (
    <span className="flex items-center gap-1">
      <WithTip tip={{ label: "Attach", note: "Tip: double click to upload" }}>
        <button
          type="button"
          aria-label="Attach"
          className={`${ICON} -mr-0.5 rounded-full bg-[light-dark(rgb(29_28_29/0.06),rgb(248_248_248/0.06))] hover:bg-[light-dark(rgb(29_28_29/0.06),rgb(248_248_248/0.06))] hover:[background-image:linear-gradient(light-dark(rgb(29_28_29/0.22),rgb(248_248_248/0.08)),light-dark(rgb(29_28_29/0.22),rgb(248_248_248/0.08)))]`}
        >
          <EditorIcons.plus className="size-[16px]" />
        </button>
      </WithTip>
      <WithTip tip={{ label: formatting ? "Hide formatting" : "Show formatting" }}>
        <button
          type="button"
          aria-label={formatting ? "Hide formatting" : "Show formatting"}
          aria-pressed={formatting}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onFormatting}
          // Shown formatting underlines the "Aa".
          className={`${ICON} relative aria-pressed:after:absolute aria-pressed:after:inset-x-1.5 aria-pressed:after:bottom-[3px] aria-pressed:after:h-[1.5px] aria-pressed:after:rounded-full aria-pressed:after:bg-current`}
        >
          <EditorIcons.text className="size-[18px]" />
        </button>
      </WithTip>
      <WithTip tip={{ label: "Emoji" }}>
        <span className="inline-flex">
          <EmojiPickerButton aria-label="Emoji" className={ICON}>
            <EditorIcons.emoji className="size-[18px]" />
          </EmojiPickerButton>
        </span>
      </WithTip>
      <WithTip tip={{ label: "Mention someone" }}>
        <button type="button" aria-label="Mention someone" className={ICON} onMouseDown={(e) => e.preventDefault()} onClick={mention}>
          <EditorIcons.at className="size-[18px]" />
        </button>
      </WithTip>
      {/* 6px before the line and 8px after, as Slack spaces it. A narrow box, as on a phone, keeps only
          the audio clip of the clips, and leaves shortcuts to the / menu, so the row clears the send button. */}
      <span aria-hidden className={`${DIVIDER_LINE} mr-1 ml-0.5 @max-[400px]:hidden`} />
      <WithTip tip={{ label: "Record video clip" }}>
        <button type="button" aria-label="Record video clip" className={`${ICON} @max-[400px]:hidden`}>
          <EditorIcons.videoClip className="size-[18px]" />
        </button>
      </WithTip>
      <WithTip tip={{ label: "Record audio clip" }}>
        <button type="button" aria-label="Record audio clip" className={ICON}>
          <EditorIcons.microphone className="size-[18px]" />
        </button>
      </WithTip>
      <span aria-hidden className={`${DIVIDER_LINE} mx-1 @max-[400px]:hidden`} />
      <WithTip tip={{ label: "Run shortcut" }} disabled={!empty}>
        <button
          type="button"
          aria-label="Run shortcut"
          disabled={!empty}
          className={`${ICON} @max-[400px]:hidden`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={command}
        >
          <EditorIcons.shortcuts className="size-[18px]" />
        </button>
      </WithTip>
    </span>
  );
}

/** A pencil left of send while there is a draft: 34 by 28, 4px before the send button. */
function ManageDrafts() {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  if (empty) return null;
  return (
    <WithTip tip={{ label: "Manage drafts", align: "end" }}>
      <button type="button" aria-label="Manage drafts" className={`${ICON} mr-1 w-[34px]`}>
        <EditorIcons.edit className="size-[18px]" />
      </button>
    </WithTip>
  );
}

/** The send button, "Send now": green once there's text, its tooltip the key that does the same. */
function SendNow({ onSend }: { onSend: StyleComposerProps["onSend"] }) {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  const run = useCommand();
  return (
    <WithTip tip={{ label: "Send now", keys: ["Return"], align: "end" }} disabled={empty}>
      <button
        type="button"
        aria-label="Send now"
        disabled={empty}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => run(send(onSend))}
        className="inline-flex h-(--editor-send-size) w-(--editor-send-width) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground enabled:hover:bg-[#148567] disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground"
      >
        <EditorIcons.sendPlane className="size-[16px] rotate-45" />
      </button>
    </WithTip>
  );
}

const SCHEDULES = ["Tomorrow at 9:00 AM", "Monday at 9:00 AM"];

/** The other half of the send button: a menu of when to send, over the button, its right edge on the button's. */
function ScheduleButton() {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  const view = useEditorView();
  const container = usePortalContainer();
  return (
    <Menu.Root>
      <WithTip tip={{ label: "Schedule for later", align: "end" }} disabled={empty}>
        <Menu.Trigger
          aria-label="Schedule for later"
          disabled={empty}
          className="relative inline-flex h-7 w-7 flex-none items-center justify-center rounded-r-[4px] bg-editor-send-background text-editor-send-foreground before:absolute before:top-1 before:left-0 before:h-5 before:w-px before:bg-white/40 disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:before:hidden"
        >
          {/* Its chevron's ink is 7px wide, under the plane's 14px. */}
          <EditorIcons.chevronDown className="size-[8.5px]" />
        </Menu.Trigger>
      </WithTip>
      <Menu.Portal container={container}>
        <Menu.Positioner side="top" align="end" sideOffset={0} collisionPadding={8} className="z-50">
          <Menu.Popup finalFocus={() => view?.dom ?? true} className={`${MENU_POPUP} w-65`}>
            <Menu.Group>
              <Menu.GroupLabel className="px-6 py-1 text-[13px] text-editor-menu-muted leading-[16.25px]">Schedule message</Menu.GroupLabel>
              {SCHEDULES.map((when) => (
                <Menu.Item key={when} className={MENU_ROW}>
                  {when}
                </Menu.Item>
              ))}
            </Menu.Group>
            <Menu.Separator className="my-2 border-(--editor-menu-separator) border-t" />
            <Menu.Item className={MENU_ROW}>Custom time</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
