// slack's copy of registry/blocks/slack-composer/slack-composer.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
import { autocompletion } from "@editor-components/autocomplete";
import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { keymap, Prec, union } from "@editor-components/core";
import { emojiCompletions } from "@editor-components/emoji";
import { code } from "@editor-components/extensions/code";
import { heading } from "@editor-components/extensions/heading";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { strike } from "@editor-components/extensions/strike";
import { linkPopover } from "@editor-components/link-popover";
import { mentions } from "@editor-components/mentions";
import { Editor } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import type { BlockLooks } from "@/components/ui/block-types";
import { EditorIcons } from "@/lib/editor-icons";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/registry/styles/slack/editor-menu";
import { EditorTooltip, KeyNames, EditorTooltipProvider } from "@/registry/styles/slack/editor-tooltip";
import { EmojiPickerButton } from "@/registry/styles/slack/emoji-picker";
import {
  BlockMenu,
  BlockTypeButton,
  CodeBlockButton,
  FormattingToolbar,
  LinkButton,
  MarkButtons,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
} from "@/registry/styles/slack/formatting-toolbar";
import { message, MessageComposer, useComposer } from "@/registry/styles/slack/message-composer";
import { blobUpload } from "@/registry/styles/slack/sample-data";
import { MenuPlacement } from "@/registry/styles/slack/autocomplete-menu";
import { LinkDialog } from "@/registry/styles/slack/link-dialog";
import { StylePortal } from "@/components/ui/color-palette";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Directory, SlackMenus, slackSource } from "@/registry/styles/slack/slack-menus";
import "@/registry/blocks/slack-composer/slack.css";
import "@/registry/blocks/slack-composer/slack-editor.css";

/**
 * Slack's message: its keys (Enter sends, but in a list starts the next item; ↑ edits your last
 * message; ⌘⇧U links, ⌘⇧X strikes, ⌘⇧C is code), `@` and `#` lists that load the members and
 * channels, and `/` for its shortcuts. Made once for each box.
 */
export function slackMessage(directory = new Directory()) {
  return union(
    composer({ attachments: true }),
    composer.sendOnEnter(),
    composer.newLineOnShiftEnter(),
    composer.continueListOnSend(),
    composer.editLastOnArrowUp(),
    linkPopover.edit.keys(["Mod-Shift-u"]),
    strike.toggle.keys(["Mod-Shift-x"]),
    code.toggle.keys(["Mod-Shift-c"]),
    codeBlock.set.keys(["Mod-Alt-Shift-c"]),
    autocompletion({ sources: [slackSource(directory)] }),
    // `:smi` offers smile, smirk, smiley: Slack lists the shortest shortcode first.
    emojiCompletions({ rank: "shortest" }),
    // Backspace after a mention turns it back into its text, less a letter, and opens the list on it.
    Prec.high(
      keymap.of({
        Backspace: (state, dispatch, view) => {
          if (!mentions.unmentionBackward(state, dispatch)) return false;
          if (view) autocompletion.open(view.state, view.dispatch, view);
          return true;
        },
      }),
    ),
    slackText(),
  );
}

/** What a Slack message holds, the box's and a sent one's: `*bold*` as chat apps write it, `#` channels and `@here`, headings and rules. */
export const slackText = () =>
  union(
    message({
      inlineSyntax: "chat",
      mentions: { kinds: { ...mentions.defaultKinds, channel: { prefix: "#" }, broadcast: { prefix: "@" } } },
      // One ⌘Z takes back the last second of typing and formatting together, as Slack's does.
      history: { newGroupDelay: 1000 },
    }),
    heading(),
    horizontalRule(),
  );

/** Slack spells its modifier keys out. */
const SLACK_KEY_NAMES = { Shift: "Shift", Alt: "Option", Enter: "Return" };

export interface SlackComposerProps extends Omit<ComponentProps<"div">, "children"> {
  /** The empty box's text. Default "Message #general". */
  placeholder?: string | undefined;
  /** Gets the message: its text, and its document for showing it with its marks and mentions. */
  onSend: (message: SentMessage) => void;
  /** ↑ in the empty box: open your last message to edit. */
  onEditLast?: (() => void) | undefined;
  /** More of the box's parts, such as menus of your own. */
  children?: ReactNode | undefined;
}

/**
 * Slack's box: the text, its expand button at the end of the first line; under it, one row of attach,
 * emoji and drafts, then formatting folded behind `Aa`; at the end, schedule and send. `@` and `#`
 * load the members and channels, `/` lists the shortcuts, and ⌘⇧U opens the link dialog.
 */
export function SlackComposer({ placeholder = "Message #general", onSend, onEditLast, children, className, ...props }: SlackComposerProps) {
  const [text, setText] = useState<HTMLElement | null>(null);
  // The members and channels start loading with the box, as Slack's do with the app.
  const [directory] = useState(() => new Directory());
  useEffect(() => {
    directory.load();
  }, [directory]);
  const [extension] = useState(() => slackMessage(directory));
  // Menus open over the box, their bottom edge just inside the text's top, and along the line at the
  // trigger: their left edge 17px left of its glyph.
  return (
    <StylePortal look="slack">
      <EditorTooltipProvider delay={500}>
        <MenuPlacement anchor={text} sideOffset={-3} alignOffset={-17} followChip>
          <KeyNames.Provider value={SLACK_KEY_NAMES}>
            {/* The hint under the box shows while it has focus; the room under the box is its. */}
            <div data-slot="slack-composer" data-style="slack" className={cn("style-slack group/slack-input relative pb-5", className)} {...props}>
              <Editor.Root extension={extension}>
                <MessageComposer placeholder={placeholder} onSend={onSend} onEditLast={onEditLast} upload={blobUpload}>
                  <div className="flex items-start">
                    <MessageComposer.Content ref={setText} className="min-h-[38.5px] py-2" />
                    <MessageComposer.Expand aria-label="Expand composer" className="m-1.5 group-data-empty/composer:invisible" />
                  </div>
                  {/* Files pasted, dropped or attached sit under the text, as Slack's do. */}
                  <MessageComposer.Attachments className="mx-2" />
                  <MessageComposer.Footer className="p-1.5">
                    <MessageComposer.Start>
                      <MessageComposer.Attach aria-label="Attach" />
                      <EmojiPickerButton aria-label="Emoji" className={toolbarButton}>
                        <EditorIcons.emoji className="size-[18px]" />
                      </EmojiPickerButton>
                      <Drafts />
                      <span aria-hidden className="mx-1 h-5 w-px flex-none bg-[color:light-dark(#5e5d6021,_#797c814d)] cn-slack-composer" />
                      <Formatting />
                    </MessageComposer.Start>
                    <MessageComposer.End className="gap-1">
                      <Schedule />
                      <EditorTooltip label="Send now" command={composer.send}>
                        <MessageComposer.Send aria-label="Send now" />
                      </EditorTooltip>
                    </MessageComposer.End>
                  </MessageComposer.Footer>
                  <SlackMenus />
                  <LinkDialog />
                  <NewLineHint />
                  {children}
                </MessageComposer>
              </Editor.Root>
            </div>
          </KeyNames.Provider>
        </MenuPlacement>
      </EditorTooltipProvider>
    </StylePortal>
  );
}

/** "Shift + Return to add a new line", under the box's right edge, while it has focus and text. */
function NewLineHint() {
  const { empty } = useComposer();
  return (
    <p
      aria-hidden
      className="invisible absolute inset-x-0 bottom-0 h-4 truncate pr-2 text-right font-sans text-[color:light-dark(#616061,_#ababad)] text-[10.5px] leading-4 group-focus-within/slack-input:visible"
    >
      {!empty && (
        <>
          <b>Shift + Return</b> to add a new line
        </>
      )}
    </p>
  );
}

/** The paragraph menu: the line as a paragraph or one of three headings, in Slack's words. */
const TEXT_STYLES = ["text", "heading-1", "heading-2", "heading-3"];
const TEXT_LOOKS: BlockLooks = {
  text: { label: "Paragraph" },
  "heading-1": { label: "Big heading" },
  "heading-2": { label: "Medium heading" },
  "heading-3": { label: "Small heading" },
};

/** Slack's formatting, in its order, folded behind `Aa` until it is asked for or the text is formatted. */
function Formatting() {
  return (
    <FormattingToolbar collapsible>
      <MarkButtons marks={["strong", "em", "underline", "strike"]} />
      <BlockMenu
        label="Paragraph"
        ids={TEXT_STYLES}
        looks={TEXT_LOOKS}
        side="top"
        escapeTo="button"
        trigger={() => <EditorIcons.paragraph className="size-4 w-4.5 h-4.5 cn-slack-composer-formatting-icon" />}
      />
      <ToolbarSeparator />
      <LinkButton onLink={(view) => linkPopover.edit(view.state, view.dispatch, view)} />
      <BlockTypeButton id="numbered-list" label="Ordered list" />
      <BlockTypeButton id="bulleted-list" />
      <ToolbarSeparator />
      <QuoteButton label="Blockquote" />
      <MarkButtons marks={["code"]} />
      <CodeBlockButton />
      <BlockTypeButton id="divider" />
    </FormattingToolbar>
  );
}

/** Your drafts, a pencil: on once there is one. */
function Drafts() {
  const { empty } = useComposer();
  return (
    <EditorTooltip label="Manage drafts">
      <Button variant="ghost" aria-label="Manage drafts" disabled={empty} className={`${toolbarButton} disabled:opacity-40`}>
        <EditorIcons.edit className="size-[18px]" />
      </Button>
    </EditorTooltip>
  );
}

const SCHEDULES = ["Tomorrow at 9:00 AM", "Monday at 9:00 AM"];

/** Schedule for later, beside send while there is something to send: a menu of when. */
function Schedule() {
  const { empty } = useComposer();
  if (empty) return null;
  return (
    <EditorMenu>
      <EditorTooltip label="Schedule for later">
        <EditorMenuTrigger
          render={<Button variant="ghost" />}
          aria-label="Schedule for later"
          className={`${toolbarButton} rounded-[8px] cn-slack-composer-editor-menu-trigger`}
        >
          <EditorIcons.schedule className="size-[18px]" />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent side="top" align="end">
        <EditorMenuGroup>
          <EditorMenuLabel>Schedule message</EditorMenuLabel>
          {SCHEDULES.map((when) => (
            <EditorMenuItem key={when} closeOnClick>
              {when}
            </EditorMenuItem>
          ))}
        </EditorMenuGroup>
        <EditorMenuSeparator />
        <EditorMenuItem closeOnClick>Custom time</EditorMenuItem>
      </EditorMenuContent>
    </EditorMenu>
  );
}
