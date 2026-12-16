import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { type Completion, type CompletionSource, defineAutocomplete, type CompletionOption } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { attachmentsOf, defineComposer, definePasteAsAttachment, newLineOnShiftEnter, sendOnEnter } from "@editor-components/composer";
import { leaveCodeOnArrowDown, leaveCodeOnClosingFence } from "@editor-components/code-block";
import { defineKeymap, Priority, union, withPriority } from "@editor-components/core";
import { undoGrouping } from "@editor-components/extensions/history";
import { defineMarkdownMarks } from "@editor-components/extensions/markdown-marks";
import { editLink } from "@editor-components/link-popover";
import { defaultMentionKinds, defineMentions, insertMention } from "@editor-components/mentions";
import { defineNodeComponents, Editor, type NodeViewComponentProps, useEditorState, useFocusChange, usePortalContainer } from "@editor-components/react";
import type { MediaUpload } from "@editor-components/media";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  createContext,
  forwardRef,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { SFArrowTurnDownLeft } from "sf-symbols-lib/monochrome/SFArrowTurnDownLeft";
import { SFPencil } from "sf-symbols-lib/monochrome/SFPencil";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFArrowUpRightSquare } from "sf-symbols-lib/monochrome/SFArrowUpRightSquare";
import { SFBolt } from "sf-symbols-lib/monochrome/SFBolt";
import { SFChartBar } from "sf-symbols-lib/monochrome/SFChartBar";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFDesktopcomputer } from "sf-symbols-lib/monochrome/SFDesktopcomputer";
import { SFDocument } from "sf-symbols-lib/monochrome/SFDocument";
import { SFExternaldrive } from "sf-symbols-lib/monochrome/SFExternaldrive";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFForward } from "sf-symbols-lib/monochrome/SFForward";
import { SFGaugeWithDotsNeedle33percent } from "sf-symbols-lib/monochrome/SFGaugeWithDotsNeedle33percent";
import { SFHandRaised } from "sf-symbols-lib/monochrome/SFHandRaised";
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
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { AutocompleteMenu, Match, type MenuCompletion } from "@/components/ui/autocomplete-menu";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { defineMessage, MessageComposer, useFilePicker } from "@/components/message-composer";
import { cn } from "@/lib/utils";
import { guessLanguage } from "../guess-language";
import type { StyleComposerProps } from "../style";
import { HOVER, MUTED, TEXT } from "./colors";

type Icon = ComponentType<{ size?: number; className?: string }>;
type Tint = "blue" | "orange" | "violet" | "red" | "green";

/** A completion of ours: what picking it does takes any completion, so ours stay `Completion`s. */
interface Item extends Omit<MenuCompletion, "apply"> {
  apply?: ((view: EditorView, completion: Completion, from: number, to: number) => void) | undefined;
}

/** Hover fills it; pressed, or open and hovered, fills it darker. */
const BUTTON = `inline-flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER} data-popup-open:bg-(--claude-button-hover) active:bg-(--claude-button-active) data-popup-open:hover:bg-(--claude-button-active)`;
const ICON = `${BUTTON} size-7 rounded-[8px]`;

/** Claude's own line glyphs: a 20px box, 1.25px strokes with round ends. */
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
const PlusGlyph = () => (
  <Glyph>
    <path d="M10 3v14M3 10h14" />
  </Glyph>
);
const MicrophoneGlyph = () => (
  <Glyph>
    <rect x="7" y="2.5" width="6" height="10" rx="3" />
    <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" />
  </Glyph>
);
/** Five bars, dots at the ends, as Claude's voice mode draws them. */
const VoiceGlyph = () => (
  <Glyph>
    <path d="M2.5 10h0M6.25 7.5v5M10 3.5v13M13.75 6.5v7M17.5 10h0" />
  </Glyph>
);

/** What `/` lists: commands, then skills, in one list with no headings. */
interface Entry extends Item {
  kind: "command";
  id: string;
  /** Beside the list while the keys are on it. */
  description: string;
  Icon: Icon;
  /** What a command makes, in its color. */
  tint?: Tint | undefined;
  /** A skill goes into the text as a chip; a command does what it says. */
  skill?: boolean | undefined;
}

const command = (id: string, label: string, description: string, Icon: Icon, tint?: Tint): Entry => ({
  kind: "command",
  id,
  label,
  description,
  Icon,
  tint,
  keywords: description.toLowerCase().split(/\W+/),
});
const brief = (what: string) => `Open a blank ${what}, or add a brief for Claude to draft one`;

const COMMANDS: Entry[] = [
  { ...command("files", "Add files", "Attach files from your computer", SFPaperclip), keywords: [] },
  command("usage", "Usage", "Show plan usage and rate limits", SFGaugeWithDotsNeedle33percent),
  command("doc", "Doc", brief("document"), SFDocument, "blue"),
  command("slides", "Slides", brief("presentation"), SFRectangleOnRectangle, "orange"),
  command("design", "Design", brief("design"), SFPaintpalette, "violet"),
  command("dashboard", "Dashboard", brief("dashboard"), SFChartBar, "red"),
  ...["docx", "pdf", "pptx", "skill-creator", "xlsx"].map((id) => ({ ...command(id, id, `Use the ${id} skill`, SFScroll), keywords: [], skill: true })),
].map((c) => ({
  ...c,
  apply: (view: EditorView, _c: Completion, from: number, to: number) => {
    if (c.skill) insertMention({ id: c.id, kind: "skill", label: c.label }, { from, to })(view.state, view.dispatch);
    else view.dispatch(view.state.tr.delete(from, to));
  },
}));

/** What `@` refers to: the artifacts you have made. */
interface Artifact extends Item {
  kind: "artifact";
  id: string;
  Icon: Icon;
  tint?: Tint | undefined;
}

const ARTIFACTS: Artifact[] = (
  [
    { id: "launch", label: "Launch checklist", Icon: SFDocument, tint: "blue" },
    { id: "moodboard", label: "Winter mood board", Icon: SFPaintpalette, tint: "violet" },
    { id: "metrics", label: "Weekly metrics", Icon: SFTablecells, tint: "green" },
    { id: "deck", label: "Offsite deck", Icon: SFRectangleOnRectangle, tint: "orange" },
    { id: "notes", label: "Field notes", Icon: SFDocument, tint: "blue" },
  ] satisfies Pick<Artifact, "id" | "label" | "Icon" | "tint">[]
).map((a) => ({
  ...a,
  kind: "artifact" as const,
  section: "Artifacts",
  apply: (view: EditorView, _a: Completion, from: number, to: number) => {
    insertMention({ id: a.id, kind: "page", label: a.label }, { from, to })(view.state, view.dispatch);
  },
}));
const artifactOf = (id: string) => ARTIFACTS.find((a) => a.id === id);

/**
 * `/` at the start of a line or after a space: every command and skill, with "Type to filter" after
 * it. `@`: the artifacts, by name. One source answers both, as only one of them is ever open.
 */
const completions: CompletionSource<Entry | Artifact> = (ctx) => {
  const slash = ctx.trigger("/");
  if (slash) return { from: slash.from, queryFrom: slash.queryFrom, options: COMMANDS, validFor: /^[\w-]*$/, placeholder: "Type to filter" };
  const at = ctx.trigger("@", { spaced: true });
  return at && { from: at.from, queryFrom: at.queryFrom, options: ARTIFACTS };
};

/** An icon in its tint, which gives way to the row's color while the keys are on it. */
function TintedIcon({ Icon, tint, size = 16, className }: { Icon: Icon; tint?: Tint | undefined; size?: number | undefined; className?: string | undefined }) {
  return (
    <span
      aria-hidden
      className={cn("flex h-5 w-[18px] flex-none items-center justify-center text-(--tint) group-data-focus-visible/item:text-inherit", className)}
      style={tint ? ({ "--tint": `var(--claude-tint-${tint})` } as CSSProperties) : undefined}
    >
      <Icon size={size} />
    </span>
  );
}

/**
 * A skill (`/morning`) or an artifact in the text: one unit the caret steps over, deleted by two
 * Backspaces (the first selects it). A skill's `/` is dimmed; an artifact has its icon.
 */
export const ClaudeMention = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function ClaudeMention({ nodeProps, children: _, ...props }, ref) {
  const { node, getPos } = nodeProps;
  const { id, kind, label } = node.attrs;
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === getPos());
  const artifact = kind === "page" ? artifactOf(id) : null;
  const Icon = kind === "page" ? (artifact?.Icon ?? SFDocument) : null;
  return (
    <span {...props} ref={ref} contentEditable={false} data-node="mention" data-kind={kind} data-id={id} data-selected={selected ? "" : undefined}>
      {kind === "skill" && <span data-slot="mention-prefix">/</span>}
      {Icon && (
        <span aria-hidden className="mx-0.5 inline-flex size-4 translate-y-[3px] align-baseline">
          <Icon size={16} />
        </span>
      )}
      {label}
    </span>
  );
});

/**
 * Pasted text as Claude's chip: no icon, a shade lighter than the box, its first line and "Pasted ·
 * N lines"; Edit, a pencil, and × as dark circles over its top corner on hover.
 */
const CLAUDE_PASTED =
  "max-w-72 border-transparent pl-3.5 [--editor-attachment-background:light-dark(rgb(0_0_0/0.04),rgb(255_255_255/0.06))] [--editor-attachment-remove-background:light-dark(#fff,#262626)] [--editor-attachment-remove-foreground:var(--editor-foreground)]";
const CORNER =
  "absolute -top-1.5 right-5 flex size-5 items-center justify-center rounded-full bg-(--editor-attachment-remove-background) text-(--editor-attachment-remove-foreground) opacity-0 outline-none focus-visible:opacity-100 group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100";
const pastedOrFile = (attachment: { pasted: boolean }) =>
  attachment.pasted ? (
    <MessageComposer.PastedAttachment
      icon={null}
      className={CLAUDE_PASTED}
      action={
        <ComposerPrimitive.AttachmentEdit className={CORNER}>
          <SFPencil size={10} />
        </ComposerPrimitive.AttachmentEdit>
      }
    />
  ) : (
    <MessageComposer.Attachment />
  );

const claudeMessage = () =>
  union(
    defineAutocomplete({ sources: [completions] }),
    withPriority(defineMentions({ kinds: { ...defaultMentionKinds, skill: { prefix: "/" } }, backspace: "select" }), Priority.high),
    withPriority(defineNodeComponents({ mention: ClaudeMention }), Priority.high),
    // `/` and `@` are the completion sources above; `:` is text. Claude's keys and blocks: Enter
    // sends, Shift+Enter is a new line; ⌘B and ⌘I do nothing, and ⌘K is the app's search; a long
    // paste is a file; lists, quotes and code, which ``` and a space (or ```lang and Shift+Enter) starts with a line after it, highlighted;
    // undo a word at a time; **bold** and *italic* show their asterisks while the caret is in them,
    // and `code` and ~~struck~~ drop their markers.
    defineComposer({ attachments: true }),
    definePasteAsAttachment(),
    sendOnEnter(),
    newLineOnShiftEnter(),
    withPriority(defineKeymap({ "Mod-b": () => true, "Mod-i": () => true }), Priority.high),
    editLink.bind([]),
    defineMessage({
      blocks: ["list", "quote", "code"],
      // Tab leaves the box, as on claude.ai.
      code: { fenceOn: "space", lineAfterFence: true, indentUnit: null },
      leaveCode: union(leaveCodeOnClosingFence(), leaveCodeOnArrowDown()),
      // A pasted table as tab-separated lines, as claude.ai takes one.
      tableText: "lines",
      history: { group: undoGrouping.word },
    }),
    defineMarkdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
    // A bare fence is highlighted as what it looks like, as Claude's is.
    defineCodeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
  );

/** A button's name under it, near-black in both modes, after 300ms; then the key that does the same, dimmed. */
function Tip({
  label,
  keys,
  side = "bottom",
  children,
}: {
  label: ReactNode;
  keys?: string | undefined;
  side?: "top" | "bottom" | undefined;
  children: ReactElement;
}) {
  const container = usePortalContainer();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={300} render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side={side} sideOffset={4} collisionPadding={8} className="z-50">
          <Tooltip.Popup className="max-w-[232px] rounded-[6px] bg-(--claude-tip-background) px-2 py-[3px] font-editor font-normal text-[13px] text-white leading-[18px] shadow-(--claude-tip-shadow) outline-none">
            {label}
            {keys && <kbd className="ml-2 font-editor text-[12px] text-[rgb(255_255_255/0.57)]">{keys}</kbd>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** The description of the option the keys are on, to the list's right, with the query in bold. */
function SideNote({ text }: { text?: string | undefined }) {
  const container = usePortalContainer();
  const list = useAutocomplete();
  const [option, setOption] = useState<HTMLElement | null>(null);
  const highlighted = list.highlighted;
  useEffect(() => {
    // The row mounts with the menu's popup, after this renders; the pointer's highlight has no note.
    const check = () => {
      const el = highlighted >= 0 ? (container ?? document).querySelector<HTMLElement>("[data-slot=autocomplete-item][data-highlighted]") : null;
      setOption(el?.hasAttribute("data-focus-visible") ? el : null);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(container ?? document.body, { subtree: true, childList: true, attributeFilter: ["data-focus-visible"] });
    return () => observer.disconnect();
  }, [highlighted, container]);
  return (
    <Popover.Root open={!!option && !!text}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={option} side="right" align="start" sideOffset={2} alignOffset={1} collisionPadding={8} className="pointer-events-none z-50">
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            aria-hidden
            className="max-w-60 rounded-[6px] bg-(--claude-note-background) px-2 py-[3px] font-editor text-(--claude-note-foreground) text-[13px] leading-[18px] shadow-(--claude-note-shadow) outline-none [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit"
          >
            {text && <Match text={text} query={list.query} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A completion's row: its icon in its tint (a skill's dimmed), then its label, a command's match in bold. */
function Row({ option }: { option: CompletionOption<Entry | Artifact> }) {
  const c = option.completion;
  return (
    <>
      <TintedIcon
        Icon={c.Icon}
        tint={c.tint}
        className={c.kind === "command" && c.skill ? "opacity-50 group-data-focus-visible/item:opacity-100" : undefined}
      />
      <span className="min-w-0 flex-1 truncate">
        <Autocomplete.Label
          option={option}
          className={`[&_mark]:bg-transparent [&_mark]:text-inherit ${c.kind === "command" ? "[&_mark]:font-(--editor-menu-match-weight)" : "[&_mark]:font-[inherit]"}`}
        />
      </span>
    </>
  );
}

/**
 * `/` and `@`: commands and skills in one list over the whole box, the keys' option described
 * beside it; artifacts under their heading over the caret's line.
 */
function ClaudeCompletions() {
  const list = useAutocomplete<Entry | Artifact>();
  const first = list.options[0]?.completion;
  const slash = first?.kind === "command";
  const active = list.highlightedOption?.completion;
  return (
    <>
      <AutocompleteMenu.Root>
        {/* `/` over the whole box (the box's `menuAnchor`); `@` at its glyph, a pixel above the line rather than clear of the box. */}
        <AutocompleteMenu.Positioner anchor={slash ? undefined : list.anchor} sideOffset={slash ? -2 : 1}>
          <AutocompleteMenu.Popup className={slash ? "w-60" : "w-[min(420px,var(--available-width))]"}>
            <AutocompleteMenu.List<Entry | Artifact> aria-label={slash ? "Commands and skills" : "Mention suggestions"}>
              {(option) => (
                <AutocompleteMenu.Item>
                  <Row option={option} />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.List>
          </AutocompleteMenu.Popup>
          <AutocompleteMenu.Preview />
        </AutocompleteMenu.Positioner>
      </AutocompleteMenu.Root>
      {slash && <SideNote text={active?.kind === "command" ? active.description : undefined} />}
    </>
  );
}

/**
 * The `+` menu: files, Drive, then design systems, plugins and devices, then research. With `phone`,
 * on a phone it also has what the box's row leaves out there: Dictate.
 */
function AddMenu({
  trigger,
  side = "bottom",
  phone,
  onUpload,
}: {
  trigger: string;
  side?: "top" | "bottom" | undefined;
  phone?: boolean | undefined;
  onUpload?: (() => void) | undefined;
}) {
  return (
    <EditorMenu>
      <Tip label="Add files, connectors, and more" keys="/">
        <EditorMenuTrigger aria-label="Add files, connectors, and more" className={trigger}>
          <PlusGlyph />
        </EditorMenuTrigger>
      </Tip>
      <EditorMenuContent side={side} className="w-[311px]">
        <EditorMenuItem icon={<SFPaperclip size={16} />} shortcut="⌘U" onClick={onUpload}>
          Upload or add files
        </EditorMenuItem>
        {/* Connect sits 8px from the row's end, inside the label, which clips what passes its edge. */}
        <EditorMenuItem icon={<SFExternaldrive size={16} />} className="min-h-9 pr-2">
          Add from Google Drive
          <span className="float-right -my-1 flex h-7 items-center rounded-[8px] bg-(--claude-hover) px-[9px]" aria-hidden>
            Connect
          </span>
        </EditorMenuItem>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<SFPaintpalette size={16} />}>Design system</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="start" sideOffset={2} className="w-[257px]">
            <EditorMenuItem icon={<SFArrowUpRightSquare size={16} />}>Manage design systems</EditorMenuItem>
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
        {/* A media query, not the box's container one: the menu is in a portal, outside the box. */}
        {phone && (
          <EditorMenuGroup className="sm:hidden">
            <EditorMenuSeparator />
            <EditorMenuItem icon={<SFMicrophone size={16} />}>Dictate</EditorMenuItem>
          </EditorMenuGroup>
        )}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** The `+` menu in the box, whose Upload picks files for its tray. */
function UploadingAddMenu() {
  const [pick, picker] = useFilePicker();
  return (
    <>
      <AddMenu trigger={ICON} phone onUpload={pick} />
      {picker}
    </>
  );
}

/** The current choice's check: blue, at the row's end, white on the keys' fill. */
const CHECKED =
  "[&_[data-slot=editor-menu-check]_svg]:size-5 [&_[data-slot=editor-menu-check]_svg]:text-(--editor-accent) focus-visible:[&_[data-slot=editor-menu-check]_svg]:text-inherit";
/** A choice's title over its description, which wraps. */
const CHOICE = `${CHECKED} min-h-[46px] items-start pt-1 pb-[5px]`;

function Choice({ title, description, aside }: { title: ReactNode; description?: ReactNode | undefined; aside?: ReactNode | undefined }) {
  return (
    <span className="flex flex-col whitespace-normal">
      <span className="flex items-center gap-2">
        {title}
        {aside}
      </span>
      {description && (
        <span className="text-[13px] text-editor-menu-muted leading-[17px] group-data-highlighted/item:focus-visible:text-inherit">{description}</span>
      )}
    </span>
  );
}

/** A small rounded label beside a choice: "Recommended", or a cost in amber. */
function Pill({ children, warn }: { children: ReactNode; warn?: boolean | undefined }) {
  return (
    <span
      className={cn(
        "flex h-[18px] items-center gap-1 rounded-[9px] px-1.5 text-[11px] leading-[14px]",
        warn ? "bg-(--claude-amber-background) text-(--claude-amber)" : "bg-(--claude-pill-background) text-editor-menu-muted",
      )}
    >
      {children}
    </span>
  );
}

const MODELS = [
  { id: "fable", label: "Fable 5.2", description: "For your toughest challenges" },
  { id: "opus", label: "Opus 5.5", description: "For complex work and everyday tasks" },
  { id: "sonnet", label: "Sonnet 5.5", description: "Most efficient for simpler tasks" },
  { id: "haiku", label: "Haiku 5.5", description: "Fastest for quick answers" },
];
const EFFORTS = ["Low", "Medium", "High", "Extra", "Max"];

interface ModelChoice {
  model: string;
  setModel: (model: string) => void;
  effort: string;
  setEffort: (effort: string) => void;
}

const ModelChoice = createContext<ModelChoice | null>(null);

/** One model and effort for every `ModelMenu` inside: the one under the box, and the one a phone moves into it. */
export function ModelChoiceProvider({ children }: { children: ReactNode }) {
  const [model, setModel] = useState("opus");
  const [effort, setEffort] = useState("High");
  const value = useMemo(() => ({ model, setModel, effort, setEffort }), [model, effort]);
  return <ModelChoice.Provider value={value}>{children}</ModelChoice.Provider>;
}

/** The model and its effort, under the box: a menu of models with their descriptions, effort in a submenu. */
export function ModelMenu({ size = "large", side = "bottom" }: { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
  const shared = useContext(ModelChoice);
  const [ownModel, setOwnModel] = useState("opus");
  const [ownEffort, setOwnEffort] = useState("High");
  const { model, setModel, effort, setEffort } = shared ?? { model: ownModel, setModel: setOwnModel, effort: ownEffort, setEffort: setOwnEffort };
  const label = MODELS.find((m) => m.id === model)?.label ?? model;
  const button =
    size === "large"
      ? `${BUTTON} h-7 gap-1.5 rounded-[8px] px-2.5 text-[14px] leading-5`
      : `${BUTTON} h-6 gap-1.5 rounded-[6px] px-2 text-[13px] leading-[19px]`;
  return (
    <EditorMenu>
      <EditorMenuTrigger aria-label={`Model: ${label} ${effort}`} className={button}>
        {label} <span style={{ color: MUTED }}>{effort}</span>
      </EditorMenuTrigger>
      <EditorMenuContent side={side} align="end" className="w-[305px]">
        <EditorMenuRadioGroup value={model} onValueChange={(v) => setModel(v as string)}>
          {MODELS.map((m) => (
            <EditorMenuRadioItem key={m.id} value={m.id} className={CHOICE}>
              <Choice title={m.label} description={m.description} />
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger>
            <span className="flex items-center">
              Effort
              <span className="ml-auto text-[13px] text-editor-menu-muted leading-[17px]">{effort}</span>
            </span>
          </EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-80">
            <p className="px-2.5 py-1 text-[13px] text-editor-menu-muted leading-[17px]">
              Higher effort means more thorough responses, but takes longer and uses your limits faster.
            </p>
            <EditorMenuRadioGroup value={effort} onValueChange={(v) => setEffort(v as string)}>
              {EFFORTS.map((e) => (
                <EditorMenuRadioItem key={e} value={e} className={CHECKED}>
                  <span className="flex items-center gap-2">
                    {e}
                    {e === "Medium" && <Pill>Recommended</Pill>}
                    {e === "Max" && (
                      <Pill warn>
                        <SFBolt size={10} />
                        4× or more usage
                      </Pill>
                    )}
                  </span>
                </EditorMenuRadioItem>
              ))}
            </EditorMenuRadioGroup>
          </EditorMenuContent>
        </EditorSubmenu>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger>More models</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-60">
            {["Opus 4.5", "Sonnet 4.5", "Haiku 4.5"].map((m) => (
              <EditorMenuItem key={m}>{m}</EditorMenuItem>
            ))}
          </EditorMenuContent>
        </EditorSubmenu>
      </EditorMenuContent>
    </EditorMenu>
  );
}

const MODES = [
  { id: "Manual", description: "Claude asks before using new tools or opening new sites.", Icon: SFHandRaised },
  { id: "Auto", description: "Claude runs on its own and pauses to ask if anything looks unsafe.", Icon: SFForward },
] as const;

/**
 * How much Claude does on its own: its tooltip says what the current mode means. Under a new chat's
 * box narrower than 480px (the scene's `claude-box` container), it shows the mode's icon alone, as Claude does.
 */
export function PermissionMenu({ size = "large", side = "bottom" }: { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
  const [mode, setMode] = useState("Auto");
  const current = MODES.find((m) => m.id === mode) ?? MODES[1];
  const button =
    size === "large"
      ? `${BUTTON} h-7 rounded-[8px] px-2.5 text-[14px] leading-5 @max-[480px]/claude-box:px-[5px]`
      : `${BUTTON} h-6 rounded-[6px] px-2 text-[13px] leading-[19px]`;
  return (
    <EditorMenu>
      <Tip label={current.description}>
        <EditorMenuTrigger aria-label={`Permission mode: ${mode}`} className={button}>
          {size === "large" && <current.Icon aria-hidden size={16} className="hidden size-5 @max-[480px]/claude-box:block" />}
          <span className={size === "large" ? "@max-[480px]/claude-box:hidden" : undefined}>{mode}</span>
        </EditorMenuTrigger>
      </Tip>
      <EditorMenuContent side={side} align="end" className="w-72">
        <EditorMenuGroup>
          <EditorMenuLabel className="pt-1 font-[435] text-[13px] leading-[17px]">Permission mode</EditorMenuLabel>
          <EditorMenuRadioGroup value={mode} onValueChange={(v) => setMode(v as string)}>
            {MODES.map((m) => (
              <EditorMenuRadioItem key={m.id} value={m.id} className={CHOICE}>
                <Choice title={m.id} description={<span className="block max-w-[216px]">{m.description}</span>} />
              </EditorMenuRadioItem>
            ))}
          </EditorMenuRadioGroup>
        </EditorMenuGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

function Voice() {
  return (
    <Tip label="Use voice mode">
      <button type="button" aria-label="Use voice mode" className={ICON}>
        <VoiceGlyph />
      </button>
    </Tip>
  );
}

/** Voice beside Dictate once there is text, Send having taken its place at the end. */
function VoiceWhileTyping() {
  const { isEmpty } = useComposer();
  return isEmpty ? null : <Voice />;
}

function Dictate() {
  return (
    <Tip label="Dictate">
      <button type="button" aria-label="Dictate" className={ICON}>
        <MicrophoneGlyph />
      </button>
    </Tip>
  );
}

function Microphone() {
  return (
    <Tip label="Microphone" side="top">
      <button type="button" aria-label="Microphone" className={cn(BUTTON, "-ml-1.5 h-7 w-3.5 rounded-[8px]")} style={{ color: MUTED }}>
        <SFChevronDown size={8} />
      </button>
    </Tip>
  );
}

export interface ClaudeComposerProps extends StyleComposerProps {
  /** In a conversation the box is one line, its buttons beside the text and the model under it (`ClaudeTools`). */
  docked?: boolean | undefined;
}

/** Where the box's files go: your storage; here, the page keeps each as a blob: URL. */
const upload: MediaUpload = async (file) => ({ src: URL.createObjectURL(file) });

/** The box, its placeholder Claude's hint for skills while files wait in it and the text has focus. */
function ClaudeBox({ placeholder, ...props }: ComponentProps<typeof MessageComposer>) {
  const files = useEditorState((state) => attachmentsOf(state).length > 0);
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  return <MessageComposer placeholder={files && focused ? "Type / for skills" : placeholder} {...props} />;
}

export function ClaudeComposer({ placeholder = "How can I help you today?", onSend, streaming, onStop, docked, children }: ClaudeComposerProps) {
  const [extension] = useState(claudeMessage);
  if (docked)
    return (
      <Editor.Root extension={extension}>
        <ClaudeBox
          placeholder={placeholder}
          onSend={onSend}
          streaming={streaming}
          onStop={onStop}
          emoji={false}
          menuAnchor="box"
          upload={upload}
          docked
          className="w-full flex-row items-end border-0 data-attachments:flex-wrap data-multiline:flex-wrap [--editor-composer-gap:0px] [--editor-send-disabled-background:transparent] [--editor-send-disabled-display:inline-flex]"
        >
          {/* Files above the line, on a row of their own while there are any. */}
          <MessageComposer.Attachments className="order-first mx-1.5 mb-1 basis-full">{pastedOrFile}</MessageComposer.Attachments>
          <MessageComposer.Start className="flex-none" style={{ color: TEXT }}>
            <UploadingAddMenu />
          </MessageComposer.Start>
          {/* Multiline, the text takes a row of its own above + and the buttons, as Claude's does. */}
          <MessageComposer.Content className="py-[3.5px] pr-1.5 pl-2 group-data-multiline/composer:order-first group-data-multiline/composer:mb-2 group-data-multiline/composer:basis-full" />
          <MessageComposer.End className="gap-2 group-data-multiline/composer:ml-auto" style={{ color: TEXT }}>
            <span className="flex items-center gap-2 @max-[400px]/claude-box:hidden">
              <VoiceWhileTyping />
              <Dictate />
              <Microphone />
            </span>
            {/* ↵ in a conversation, as Claude's reply box draws it. */}
            <MessageComposer.Send idle={<Voice />}>
              <SFArrowTurnDownLeft size={14} />
            </MessageComposer.Send>
          </MessageComposer.End>
          <ClaudeCompletions />
          {children}
        </ClaudeBox>
      </Editor.Root>
    );
  return (
    <Editor.Root extension={extension}>
      <ClaudeBox
        placeholder={placeholder}
        onSend={onSend}
        streaming={streaming}
        onStop={onStop}
        emoji={false}
        menuAnchor="box"
        upload={upload}
        className="min-h-[103px] w-full border-0"
      >
        <MessageComposer.Attachments className="mx-1">{pastedOrFile}</MessageComposer.Attachments>
        <MessageComposer.Content className="pt-[3.3px]" />
        <MessageComposer.Footer>
          <MessageComposer.Start className="gap-2" style={{ color: TEXT }}>
            <UploadingAddMenu />
            {/* On a phone, Dictate goes to the + menu, and the model comes into the row from under the box. */}
            <span className="ml-auto flex items-center gap-2 @max-[400px]/claude-box:hidden">
              <VoiceWhileTyping />
              <Dictate />
              <Microphone />
            </span>
          </MessageComposer.Start>
          <MessageComposer.End className="gap-1" style={{ color: TEXT }}>
            <span className="hidden @max-[400px]/claude-box:contents">
              <ModelMenu />
            </span>
            <MessageComposer.Send idle={<Voice />}>
              <SFArrowUp size={14} />
            </MessageComposer.Send>
          </MessageComposer.End>
        </MessageComposer.Footer>
        <ClaudeCompletions />
        {children}
      </ClaudeBox>
    </Editor.Root>
  );
}

/** Under a conversation's box: the note on the left, the model and mode on the right. */
export function ClaudeTools() {
  return (
    <div className="flex items-center gap-1 px-[7px] font-[435] text-[13px] leading-[19px]" style={{ color: TEXT }}>
      {/* Too narrow for the note, it goes, as it does in Claude's narrow view. */}
      <span className="flex-1 font-normal text-[13px] leading-[17px] @max-[560px]:hidden" style={{ color: "var(--claude-faint)" }}>
        Claude is AI and can make mistakes.
      </span>
      <span className="ml-auto flex items-center gap-1 whitespace-nowrap">
        <ModelMenu size="small" side="top" />
        <PermissionMenu size="small" side="top" />
      </span>
    </div>
  );
}
