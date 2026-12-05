import { Menu } from "@base-ui/react/menu";
import { defineKeymap, isActive, isInside, Priority, union, withPriority } from "@editor-components/core";
import {
  defineHeading,
  defineHorizontalRule,
  insertHorizontalRule,
  liftListItem,
  setHeading,
  setParagraph,
  splitListItem,
  toggleBlockquote,
  toggleBulletList,
  toggleOrderedList,
} from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/extensions/link";
import { defaultMentionKinds, insertMention } from "@editor-components/mentions";
import { SuggestionMenu, shallowEqual, Toolbar, useEditorState, useEditorView, usePortalContainer, useSuggestionMenu } from "@editor-components/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SFAt } from "sf-symbols-lib/monochrome/SFAt";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFNumber } from "sf-symbols-lib/monochrome/SFNumber";
import { SFPaperplaneFill } from "sf-symbols-lib/monochrome/SFPaperplaneFill";
import { SFParagraphsign } from "sf-symbols-lib/monochrome/SFParagraphsign";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFRectangleSplit1x2 } from "sf-symbols-lib/monochrome/SFRectangleSplit1x2";
import { SFSquareSlash } from "sf-symbols-lib/monochrome/SFSquareSlash";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { SFTextQuote } from "sf-symbols-lib/monochrome/SFTextQuote";
import { SFVideo } from "sf-symbols-lib/monochrome/SFVideo";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { FormattingToolbar, MarkButtons, toolbarButton } from "@/components/ui/formatting-toolbar";
import { defineMessage, MessageComposer } from "@/components/ui/message-composer";
import { EnterHint, MenuAnchor, SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";
import type { StyleComposerProps } from "../style";

const DIVIDER_LINE = "mx-0.5 h-5 w-px self-center bg-editor-toolbar-border";

export function SlackComposer({ placeholder = "Message #general", onSend, children }: StyleComposerProps) {
  const [formatting, setFormatting] = useState(true);
  const [text, setText] = useState<HTMLElement | null>(null);
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  const [extension] = useState(() =>
    union(
      defineMessage({
        placeholder,
        onSend: (message) => latest.current(message),
        triggers: { "#": "channel" },
        mentions: { kinds: { ...defaultMentionKinds, channel: { prefix: "#" } }, backspace: "text" },
      }),
      defineHeading(),
      defineHorizontalRule(),
      // In a list, Shift+Enter starts the next item, and on an empty one leaves the list.
      withPriority(
        defineKeymap({
          "Shift-Enter": (state, dispatch, view) =>
            !!state.schema.nodes.list_item &&
            isInside(state, state.schema.nodes.list_item) &&
            (splitListItem()(state, dispatch, view) || liftListItem()(state, dispatch, view)),
        }),
        Priority.high,
      ),
    ),
  );
  // Menus open over the box, their bottom edge just inside the text's top and their left edge just outside the box's.
  const anchor = useMemo(() => ({ element: text, sideOffset: -3, alignOffset: -5 }), [text]);
  return (
    <MenuAnchor.Provider value={anchor}>
      <MessageComposer
        placeholder={placeholder}
        onSend={onSend}
        extension={extension}
        className="group/composer focus-within:shadow-[0_1px_2px_rgb(0_0_0/0.047)]"
        contentClassName="min-h-[38.5px] py-2"
        footerClassName="px-1.5 py-1.5"
        header={formatting ? <Formatting /> : null}
        actions={<Actions formatting={formatting} onFormatting={() => setFormatting((on) => !on)} />}
        sendIcon={<SFPaperplaneFill size={16} />}
        sendOptions={<ScheduleButton />}
      >
        <TextElement onElement={setText} />
        <CommandMenu />
        <ChannelMenu />
        {children}
      </MessageComposer>
    </MenuAnchor.Provider>
  );
}

function TextElement({ onElement }: { onElement: (element: HTMLElement | null) => void }) {
  const view = useEditorView();
  useEffect(() => onElement(view?.dom ?? null), [view, onElement]);
  return null;
}

function Formatting() {
  const view = useEditorView();
  const lists = useEditorState((state) => ({ ordered: isActive(state, "ordered_list"), bullet: isActive(state, "bullet_list") }), shallowEqual);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  const linked = useEditorState((state) => isActive(state, "link"));
  return (
    <FormattingToolbar
      marks={["strong", "em", "underline", "strike"]}
      // Faded until the box has focus; a hover brightens the icon, with no background.
      className="h-[38px] items-start gap-1 rounded-t-[8px] p-1 *:mt-0.5 [&_button:hover]:text-editor-toolbar-active [&>button]:opacity-30 group-focus-within/composer:[&>button]:opacity-100"
    >
      <TextStyleMenu />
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
        <SFLink size={18} />
      </Toolbar.Button>
      <Toolbar.Button aria-label="Ordered list" title="Ordered list ⌘⇧7" className={toolbarButton} active={lists.ordered} command={toggleOrderedList()}>
        <SFListNumber size={18} />
      </Toolbar.Button>
      <Toolbar.Button aria-label="Bulleted list" title="Bulleted list ⌘⇧8" className={toolbarButton} active={lists.bullet} command={toggleBulletList()}>
        <SFListBullet size={18} />
      </Toolbar.Button>
      <Toolbar.Separator className={DIVIDER_LINE} />
      <Toolbar.Button aria-label="Blockquote" title="Blockquote ⌘⇧9" className={toolbarButton} active={quoted} command={toggleBlockquote()}>
        <SFTextQuote size={18} />
      </Toolbar.Button>
      <MarkButtons marks={["code"]} />
      <Toolbar.Block node="code_block" aria-label="Code block" title="Code block ⌘⌥⇧C" className={toolbarButton}>
        <SFChevronLeftForwardslashChevronRight size={18} />
      </Toolbar.Block>
      <Toolbar.Button aria-label="Divider" title="Divider" className={toolbarButton} command={insertHorizontalRule()}>
        <SFRectangleSplit1x2 size={18} />
      </Toolbar.Button>
    </FormattingToolbar>
  );
}

const TEXT_STYLES = [
  { value: "p", label: "Paragraph", glyph: <SFParagraphsign size={16} />, command: setParagraph() },
  { value: "h1", label: "Big heading", glyph: <Heading level={1} />, command: setHeading({ level: 1 }) },
  { value: "h2", label: "Medium heading", glyph: <Heading level={2} />, command: setHeading({ level: 2 }) },
  { value: "h3", label: "Small heading", glyph: <Heading level={3} />, command: setHeading({ level: 3 }) },
];

function Heading({ level }: { level: number }) {
  return (
    <span className="font-bold text-[13px] leading-none">
      H<sub className="text-[8px]">{level}</sub>
    </span>
  );
}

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
      <Menu.Trigger aria-label="Paragraph" title="Paragraph" className={`${toolbarButton} w-11 gap-0 px-1`}>
        <SFParagraphsign size={18} />
        <SFChevronDown size={9} className="ml-1" />
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner side="top" align="start" sideOffset={4} alignOffset={-14} collisionPadding={8} className="z-50">
          <Menu.Popup
            finalFocus={() => view?.dom ?? true}
            className="font-editor w-62 rounded-[4px] bg-editor-menu-background py-3 text-[light-dark(#1d1c1d,#f8f8f8)] shadow-editor-menu outline-none"
          >
            <Menu.RadioGroup
              value={current}
              onValueChange={(value: string) => {
                const style = TEXT_STYLES.find((s) => s.value === value);
                if (view && style) style.command(view.state, view.dispatch, view);
              }}
            >
              {TEXT_STYLES.map((style) => (
                <Menu.RadioItem
                  key={style.value}
                  value={style.value}
                  closeOnClick
                  className="group/item relative flex h-7 cursor-default select-none items-center gap-2 px-6 text-(length:--editor-font-size) outline-none data-checked:text-[light-dark(#1264a3,#2ba5ce)] data-highlighted:bg-[#1264a3] data-highlighted:text-white"
                >
                  <Menu.RadioItemIndicator className="absolute left-1 flex w-5 justify-center">
                    <SFCheckmark size={14} />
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
  "inline-flex size-7 items-center justify-center rounded-[4px] text-editor-toolbar-foreground outline-none hover:text-editor-toolbar-active focus-visible:ring-2 focus-visible:ring-[#1264a3]";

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
  return (
    <span className="flex items-center gap-1">
      <button type="button" aria-label="Attach" className={`${ICON} -mr-0.5 rounded-full bg-[light-dark(rgb(29_28_29/0.06),rgb(248_248_248/0.06))]`}>
        <SFPlus size={14} />
      </button>
      <button
        type="button"
        aria-label={formatting ? "Hide formatting" : "Show formatting"}
        aria-pressed={formatting}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onFormatting}
        // Shown formatting underlines the "Aa".
        className={`${ICON} relative aria-pressed:after:absolute aria-pressed:after:inset-x-1.5 aria-pressed:after:bottom-[3px] aria-pressed:after:h-[1.5px] aria-pressed:after:rounded-full aria-pressed:after:bg-current`}
      >
        <SFTextformat size={18} />
      </button>
      <EmojiPickerButton aria-label="Emoji" className={ICON}>
        <SFFaceSmiling size={18} />
      </EmojiPickerButton>
      <button type="button" aria-label="Mention someone" className={ICON} onMouseDown={(e) => e.preventDefault()} onClick={mention}>
        <SFAt size={18} />
      </button>
      <span aria-hidden className={DIVIDER_LINE.replace("mx-0.5", "mx-1")} />
      <button type="button" aria-label="Record video clip" className={ICON}>
        <SFVideo size={18} />
      </button>
      <button type="button" aria-label="Record audio clip" className={ICON}>
        <SFMicrophone size={18} />
      </button>
      <span aria-hidden className={DIVIDER_LINE.replace("mx-0.5", "mx-1")} />
      <button type="button" aria-label="Run shortcut" className={ICON} onMouseDown={(e) => e.preventDefault()} onClick={command}>
        <SFSquareSlash size={18} />
      </button>
    </span>
  );
}

/** The other half of the send button: a menu of when to send. */
function ScheduleButton() {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  return (
    <button
      type="button"
      aria-label="Schedule for later"
      disabled={empty}
      onMouseDown={(e) => e.preventDefault()}
      className="relative inline-flex h-7 w-7 flex-none items-center justify-center rounded-r-[4px] bg-editor-send-background text-editor-send-foreground before:absolute before:top-1 before:left-0 before:h-5 before:w-px before:bg-white/40 disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:before:hidden"
    >
      <SFChevronDown size={10} />
    </button>
  );
}

interface Shortcut {
  name: string;
  usage?: string;
  description: string;
}

const SHORTCUTS: Shortcut[] = [
  { name: "/collapse", description: "Collapse all files in the current channel or thread (opposite of /expand)" },
  { name: "/expand", description: "Expand all files in the current channel or thread (opposite of /collapse)" },
  { name: "/me", usage: "your message", description: "Displays action text" },
  { name: "/open", usage: "channel", description: "Open a channel" },
  { name: "/remind", usage: "[someone or #channel] [what] [when]", description: "Set a reminder" },
  { name: "/shrug", usage: "your message", description: "Appends ¯\\_(ツ)_/¯ to your message" },
  { name: "/status", usage: "[:your_status_emoji:] [your status message] or [clear]", description: "Set or clear your custom status" },
];

/** `/` at the start of a message: Slack's shortcuts, each a name, what it takes, and what it does. */
function CommandMenu() {
  const menu = useSuggestionMenu({
    kind: "slash",
    items: SHORTCUTS,
    itemToString: (s: Shortcut) => s.name.slice(1),
    onSelect: (s: Shortcut, view) => view.dispatch(view.state.tr.insertText(`${s.name} `)),
  });
  // Only a message's first character opens it; elsewhere a `/` is text.
  const atStart = menu.open?.from === 1;
  return (
    <SuggestionPopover
      menu={atStart ? menu : { ...menu, open: null }}
      aria-label="Shortcuts"
      className="max-h-[min(var(--available-height),16rem)] w-[min(35.75rem,var(--available-width))]"
    >
      {(results: Shortcut[]) =>
        results.map((s) => (
          <SuggestionMenu.Item
            key={s.name}
            item={s}
            textValue={`${s.name}, ${s.description}`}
            className={`${suggestionItem} h-15 shrink-0 items-start py-2.5 pr-4 pl-2`}
          >
            <span aria-hidden className="mx-2 mt-1 flex size-5 flex-none items-center justify-center rounded-[4px] bg-[#4a154b] text-white">
              <SFNumber size={11} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-bold leading-[22px]">
                {s.name}
                {s.usage && <span className="font-normal"> {s.usage}</span>}
              </span>
              <span className="truncate text-[13px] text-[light-dark(rgb(29_28_29/0.7),rgb(232_232_232/0.7))] leading-[18px]">
                <span className="font-bold">Slack</span> · {s.description}
              </span>
            </span>
            <EnterHint />
          </SuggestionMenu.Item>
        ))
      }
    </SuggestionPopover>
  );
}

interface Channel {
  id: string;
  name: string;
}

const CHANNELS: Channel[] = ["announcements", "design", "general", "random"].map((name) => ({ id: name, name }));

/** `#`: the workspace's channels; a pick is a channel mention, `#general`. */
function ChannelMenu() {
  const menu = useSuggestionMenu({
    kind: "channel",
    items: CHANNELS,
    itemToString: (c: Channel) => c.name,
    onSelect: (c: Channel, view) => insertMention({ id: c.id, kind: "channel", label: c.name })(view.state, view.dispatch),
  });
  return (
    <SuggestionPopover
      menu={menu}
      aria-label="Channels"
      className="max-h-[min(var(--available-height),18rem)] w-[min(var(--editor-menu-people-width),var(--available-width))]"
    >
      {(results: Channel[]) => (
        <>
          {results.map((c) => (
            <SuggestionMenu.Item key={c.id} item={c} className={suggestionItem}>
              <span aria-hidden className="flex size-5 flex-none items-center justify-center">
                <SFNumber size={15} />
              </span>
              <span className="truncate font-bold">{c.name}</span>
              <EnterHint />
            </SuggestionMenu.Item>
          ))}
          <SuggestionMenu.Empty className="px-(--editor-menu-item-padding-x) py-1.5 text-editor-menu-muted text-sm">No channels match</SuggestionMenu.Empty>
        </>
      )}
    </SuggestionPopover>
  );
}
