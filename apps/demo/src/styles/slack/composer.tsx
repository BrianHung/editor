import { isActive } from "@editor-components/core";
import { toggleBlockquote, toggleBulletList, toggleOrderedList } from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/extensions/link";
import { shallowEqual, Toolbar, useEditorState, useEditorView } from "@editor-components/react";
import { useState } from "react";
import { SFAt } from "sf-symbols-lib/monochrome/SFAt";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaperplaneFill } from "sf-symbols-lib/monochrome/SFPaperplaneFill";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFTextQuote } from "sf-symbols-lib/monochrome/SFTextQuote";
import { SFVideo } from "sf-symbols-lib/monochrome/SFVideo";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { FormattingToolbar, MarkButtons, toolbarButton } from "@/components/ui/formatting-toolbar";
import { MessageComposer } from "@/components/ui/message-composer";
import type { StyleComposerProps } from "../style";

const DIVIDER_LINE = "mx-1 h-5 w-px self-center bg-editor-toolbar-border";

export function SlackComposer({ placeholder = "Message #general", onSend, children }: StyleComposerProps) {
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
