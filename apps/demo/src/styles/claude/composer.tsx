import { Popover } from "@base-ui/react/popover";
import { defineKeymap, Priority, union, withPriority } from "@editor-components/core";
import { defaultMentionKinds, defineMentions, insertMention } from "@editor-components/mentions";
import {
  defineNodeComponent,
  type NodeViewComponentProps,
  SuggestionMenu,
  useEditorState,
  useEditorView,
  usePortalContainer,
  useSuggestionMenu,
} from "@editor-components/react";
import { type Command, NodeSelection } from "prosemirror-state";
import { type ComponentType, forwardRef, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SFArrowTurnDownLeft } from "sf-symbols-lib/monochrome/SFArrowTurnDownLeft";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFChartBar } from "sf-symbols-lib/monochrome/SFChartBar";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFDesktopcomputer } from "sf-symbols-lib/monochrome/SFDesktopcomputer";
import { SFDocument } from "sf-symbols-lib/monochrome/SFDocument";
import { SFExternaldrive } from "sf-symbols-lib/monochrome/SFExternaldrive";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFGaugeWithDotsNeedle33percent } from "sf-symbols-lib/monochrome/SFGaugeWithDotsNeedle33percent";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaintpalette } from "sf-symbols-lib/monochrome/SFPaintpalette";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPersonCropCircle } from "sf-symbols-lib/monochrome/SFPersonCropCircle";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFPowerplug } from "sf-symbols-lib/monochrome/SFPowerplug";
import { SFPuzzlepiece } from "sf-symbols-lib/monochrome/SFPuzzlepiece";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { SFScroll } from "sf-symbols-lib/monochrome/SFScroll";
import { SFWaveform } from "sf-symbols-lib/monochrome/SFWaveform";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { defineMessage, MessageComposer } from "@/components/ui/message-composer";
import { Match, SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";
import type { StyleComposerProps } from "../style";
import { HOVER, MUTED, TEXT } from "./colors";

type Icon = ComponentType<{ size?: number }>;

const BUTTON = `inline-flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER}`;
const ICON = `${BUTTON} size-7 rounded-[8px]`;
const SMALL = `${BUTTON} size-6 rounded-[6px]`;

/** What `/` lists: commands, then skills, in one list with no headings. */
interface Entry {
  id: string;
  label: string;
  description: string;
  icon: Icon;
  /** A skill goes into the text as a chip; a command does what it says. */
  skill?: boolean;
}

const COMMANDS: Entry[] = [
  { id: "files", label: "Add files", description: "Attach files from your computer", icon: SFPaperclip },
  { id: "usage", label: "Usage", description: "See how much of your plan you have used", icon: SFGaugeWithDotsNeedle33percent },
  { id: "doc", label: "Doc", description: "Open a blank document, or add a brief for Claude to draft one", icon: SFDocument },
  { id: "slides", label: "Slides", description: "Make a deck from a brief", icon: SFRectangleOnRectangle },
  { id: "design", label: "Design", description: "Lay out a page or a screen", icon: SFPaintpalette },
  { id: "dashboard", label: "Dashboard", description: "Chart figures you can share", icon: SFChartBar },
  ...["docx", "pdf", "pptx", "skill-creator", "xlsx"].map((id) => ({
    id,
    label: id,
    description: `Use the ${id} skill`,
    icon: SFScroll,
    skill: true,
  })),
];

/** What `@` refers to: the artifacts you have made. */
interface Artifact {
  id: string;
  label: string;
  icon: Icon;
}

const ARTIFACTS: Artifact[] = [
  { id: "launch", label: "Launch checklist", icon: SFDocument },
  { id: "moodboard", label: "Winter mood board", icon: SFPaintpalette },
  { id: "metrics", label: "Weekly metrics", icon: SFChartBar },
  { id: "deck", label: "Offsite deck", icon: SFRectangleOnRectangle },
  { id: "notes", label: "Field notes", icon: SFDocument },
];
const iconOf = (id: string) => ARTIFACTS.find((a) => a.id === id)?.icon ?? SFDocument;

/**
 * A skill (`/morning`) or an artifact in the text: one unit the caret steps over, deleted by two
 * Backspaces (the first selects it). A skill's `/` is dimmed; an artifact has its icon.
 */
const ClaudeMention = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function ClaudeMention({ nodeProps, children: _, ...props }, ref) {
  const { node, getPos } = nodeProps;
  const { id, kind, label } = node.attrs;
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === getPos());
  const Icon = kind === "page" ? iconOf(id) : null;
  return (
    <span {...props} ref={ref} contentEditable={false} data-mention="" data-kind={kind} data-id={id} data-selected={selected ? "" : undefined}>
      {kind === "skill" && <span data-mention-prefix="">/</span>}
      {Icon && (
        <span aria-hidden className="mx-0.5 inline-flex size-4 translate-y-[3px] align-baseline">
          <Icon size={16} />
        </span>
      )}
      {label}
    </span>
  );
});

/** Shift+Enter starts a new paragraph, or a new item in a list, rather than a line break. */
const splitHere: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || !$from.parent.isTextblock) return false;
  const inItem = $from.depth >= 2 && $from.node(-1).type.name === "list_item";
  if (dispatch) {
    const tr = state.tr.deleteSelection();
    tr.split(tr.mapping.map($from.pos), inItem ? 2 : 1);
    dispatch(tr.scrollIntoView());
  }
  return true;
};

const defineClaudeMessage = (placeholder: string, onSend: (text: string) => void) =>
  union(
    withPriority(defineMentions({ kinds: { ...defaultMentionKinds, skill: { prefix: "/" } }, backspace: "select" }), Priority.high),
    withPriority(defineNodeComponent("mention", ClaudeMention), Priority.high),
    withPriority(defineKeymap({ "Shift-Enter": splitHere }), Priority.high),
    defineMessage({ placeholder, onSend }),
  );

/** The description of the option the keys are on, to the list's right, as a tooltip. */
function SideNote({ menu, text }: { menu: ReturnType<typeof useSuggestionMenu<Entry>>; text?: string }) {
  const container = usePortalContainer();
  const [option, setOption] = useState<HTMLElement | null>(null);
  const id = menu.active?.id;
  useLayoutEffect(() => {
    const el = id ? (menu.listRef.current?.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) ?? null) : null;
    // The pointer's highlight has no note.
    setOption(el?.hasAttribute("data-focus-visible") ? el : null);
  });
  return (
    <Popover.Root open={!!option && !!text}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={option} side="right" align="start" sideOffset={8} alignOffset={2} collisionPadding={8} className="pointer-events-none z-50">
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            aria-hidden
            className="max-w-60 rounded-[6px] bg-editor-menu-background px-2 py-[3px] font-editor text-[13px] text-editor-menu-foreground leading-[18px] shadow-(--claude-tooltip-shadow) outline-none"
          >
            {text}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * `/` at the start of the box: commands and skills in one list over the whole box. The keys'
 * option shows its description beside the list; a skill goes in as a chip, a command does its
 * thing (here, nothing).
 */
function ClaudeSlashMenu() {
  const view = useEditorView();
  const menu = useSuggestionMenu({
    kind: "slash",
    items: COMMANDS,
    itemToString: (c: Entry) => `${c.label} ${c.description}`,
    onSelect: (c, view) => {
      if (c.skill) insertMention({ id: c.id, kind: "skill", label: c.label })(view.state, view.dispatch);
    },
  });
  const active = menu.items.find((c) => menu.active && menu.keyOf(c) === menu.active.key);
  return (
    <>
      <SuggestionPopover
        menu={menu}
        aria-label="Commands and skills"
        anchor={view?.dom.closest("[data-slot='message-composer']")}
        sideOffset={-2}
        className="max-h-[min(var(--available-height),32rem)] w-auto min-w-60 max-w-[min(32rem,var(--available-width))]"
      >
        {(results: Entry[]) => (
          <>
            {results.map((c) => (
              <SuggestionMenu.Item key={c.id} item={c} textValue={c.label} className={suggestionItem}>
                <span aria-hidden className="flex h-5 w-[18px] flex-none items-center justify-center">
                  <c.icon size={16} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <Match text={c.label} query={menu.query} />
                  <span className="sr-only">, {c.description}</span>
                </span>
              </SuggestionMenu.Item>
            ))}
            <SuggestionMenu.Empty className="px-2.5 py-1 text-editor-menu-muted">No matches</SuggestionMenu.Empty>
          </>
        )}
      </SuggestionPopover>
      <SideNote menu={menu} text={active?.description} />
    </>
  );
}

/** `@`: the artifacts to refer to, under their heading, over the caret's line. */
export function ClaudeReferenceMenu() {
  const menu = useSuggestionMenu({
    kind: "mention",
    items: ARTIFACTS,
    onSelect: (a: Artifact, view) => insertMention({ id: a.id, kind: "page", label: a.label })(view.state, view.dispatch),
  });
  return (
    <SuggestionPopover menu={menu} aria-label="Mention suggestions" sideOffset={0}>
      {(results: Artifact[]) => (
        <>
          <SuggestionMenu.Group id="artifacts">
            <SuggestionMenu.GroupLabel className="px-2.5 py-1 font-[435] text-[13px] text-editor-menu-muted leading-[17px]">
              Artifacts
            </SuggestionMenu.GroupLabel>
            {results.map((a) => (
              <SuggestionMenu.Item key={a.id} item={a} className={suggestionItem}>
                <span aria-hidden className="-ml-0.5 flex size-5 flex-none items-center justify-center">
                  <a.icon size={16} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <Match text={a.label} query={menu.query} />
                </span>
              </SuggestionMenu.Item>
            ))}
          </SuggestionMenu.Group>
          <SuggestionMenu.Empty className="px-2.5 py-1 text-editor-menu-muted">No matches</SuggestionMenu.Empty>
        </>
      )}
    </SuggestionPopover>
  );
}

/** The `+` menu: files, Drive, then design systems, plugins and devices, then research. */
function AddMenu({ trigger, side = "bottom" }: { trigger: string; side?: "top" | "bottom" }) {
  return (
    <EditorMenu>
      <EditorMenuTrigger aria-label="Add files, connectors, and more" className={`${trigger} data-popup-open:bg-(--claude-hover)`}>
        <SFPlus size={14} />
      </EditorMenuTrigger>
      <EditorMenuContent side={side} className="w-[311px]">
        <EditorMenuItem icon={<SFPaperclip size={16} />} shortcut="⌘U">
          Upload or add files
        </EditorMenuItem>
        <EditorMenuItem icon={<SFExternaldrive size={16} />} className="min-h-9">
          Add from Google Drive
          <span className="ml-auto rounded-[6px] bg-(--claude-hover) px-1.5 py-0.5 text-[13px]" aria-hidden>
            Connect
          </span>
        </EditorMenuItem>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<SFPaintpalette size={16} />}>Design system</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-[257px]">
            <EditorMenuItem icon={<SFPlus size={16} />}>New design system</EditorMenuItem>
          </EditorMenuContent>
        </EditorSubmenu>
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<SFPowerplug size={16} />}>Plugins</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-[257px]">
            <EditorSubmenu>
              <EditorSubmenuTrigger icon={<SFPuzzlepiece size={16} />}>Connectors</EditorSubmenuTrigger>
              <EditorMenuContent side="right" align="start" sideOffset={2} className="w-[220px]">
                <EditorMenuItem icon={<SFExternaldrive size={16} />}>Drive</EditorMenuItem>
                <EditorMenuItem icon={<SFDocument size={16} />}>Docs</EditorMenuItem>
              </EditorMenuContent>
            </EditorSubmenu>
            <EditorSubmenu>
              <EditorSubmenuTrigger icon={<SFFolder size={16} />}>Files</EditorSubmenuTrigger>
              <EditorMenuContent side="right" align="start" sideOffset={2} className="w-[220px]">
                <EditorMenuItem icon={<SFPaperclip size={16} />}>Upload from computer</EditorMenuItem>
              </EditorMenuContent>
            </EditorSubmenu>
            <EditorMenuSeparator />
            {COMMANDS.filter((c) => c.skill).map((c) => (
              <EditorMenuItem key={c.id} icon={<SFScroll size={16} />}>
                {c.label}
              </EditorMenuItem>
            ))}
            <EditorMenuSeparator />
            <EditorMenuItem icon={<SFPersonCropCircle size={16} />}>Add another account</EditorMenuItem>
            <EditorMenuItem icon={<SFPowerplug size={16} />}>
              Add or manage plugins
              <SFArrowUpRight size={12} className="ml-auto" />
            </EditorMenuItem>
          </EditorMenuContent>
        </EditorSubmenu>
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<SFDesktopcomputer size={16} />}>Devices</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-[257px]">
            <EditorMenuItem icon={<SFDesktopcomputer size={16} />}>This computer</EditorMenuItem>
          </EditorMenuContent>
        </EditorSubmenu>
        <EditorMenuSeparator />
        <EditorMenuCheckboxItem icon={<SFMagnifyingglass size={16} />}>Research</EditorMenuCheckboxItem>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** With nothing to send, the send button's place has voice mode. */
function VoiceMode({ className }: { className: string }) {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  if (!empty) return null;
  return (
    <button type="button" aria-label="Use voice mode" className={className}>
      <SFWaveform size={16} />
    </button>
  );
}

function Dictate() {
  return (
    <>
      <button type="button" aria-label="Dictate" className={ICON}>
        <SFMicrophone size={15} />
      </button>
      <button type="button" aria-label="Microphone" className={`${BUTTON} -ml-1.5 h-7 w-3.5 rounded-[8px]`} style={{ color: MUTED }}>
        <SFChevronDown size={8} />
      </button>
    </>
  );
}

export interface ClaudeComposerProps extends StyleComposerProps {
  /**
   * In a conversation the box is one line, with Enter's key in it, and its buttons go under it
   * (`ClaudeTools`).
   */
  docked?: boolean;
}

export function ClaudeComposer({ placeholder = "How can I help you today?", onSend, docked, children }: ClaudeComposerProps) {
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  const [extension] = useState(() => defineClaudeMessage(placeholder, (text) => latest.current(text)));
  if (docked)
    return (
      <MessageComposer
        placeholder={placeholder}
        onSend={onSend}
        extension={extension}
        className="w-full flex-row items-end border-0 [--editor-composer-gap:0px] [--editor-send-disabled-background:transparent] [--editor-send-disabled-display:inline-flex]"
        contentClassName="py-[3.5px] px-1.5"
        footerClassName="flex-none"
        sendIcon={<DockedSendIcon />}
      >
        <ClaudeSlashMenu />
        {children}
      </MessageComposer>
    );
  return (
    <MessageComposer
      placeholder={placeholder}
      onSend={onSend}
      extension={extension}
      className="min-h-[103px] w-full border-0"
      contentClassName="pt-[3.3px]"
      sendIcon={<SFArrowUp size={14} />}
      actions={
        <span className="flex w-full items-center gap-2" style={{ color: TEXT }}>
          <AddMenu trigger={ICON} />
          <span className="ml-auto flex items-center gap-2">
            <Dictate />
            <VoiceMode className={ICON} />
          </span>
        </span>
      }
    >
      <ClaudeSlashMenu />
      {children}
    </MessageComposer>
  );
}

/** Enter's key while the box is empty, the arrow once there is something to send. */
function DockedSendIcon() {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  return empty ? <SFArrowTurnDownLeft size={14} /> : <SFArrowUp size={14} />;
}

/** Under a conversation's box: add, dictate and voice on the left, the model and mode on the right. */
export function ClaudeTools({ model }: { model: ReactNode }) {
  return (
    <div className="flex items-center gap-1 px-[7px] font-[435] text-[14px]" style={{ color: TEXT }}>
      <AddMenu trigger={SMALL} side="top" />
      <button type="button" aria-label="Dictate" className={SMALL}>
        <SFMicrophone size={14} />
      </button>
      <button type="button" aria-label="Use voice mode" className={SMALL}>
        <SFWaveform size={14} />
      </button>
      <button type="button" aria-label="Microphone" className={`${BUTTON} -ml-0.5 h-6 w-3.5 rounded-[6px]`} style={{ color: MUTED }}>
        <SFChevronDown size={8} />
      </button>
      <span className="flex-1 text-center text-[13px] leading-[17px]" style={{ color: "var(--claude-faint)" }}>
        Claude is AI and can make mistakes.
      </span>
      {model}
    </div>
  );
}
