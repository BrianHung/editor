// claude's copy of registry/blocks/claude-composer/claude-menus.tsx, written by `npm run build:styles` from it and registry/styles/claude.ts: edit those.
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import type { Completion, CompletionOption, CompletionSource } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { mentions } from "@editor-components/mentions";
import { usePortalContainer } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type CSSProperties, useEffect, useState } from "react";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFArrowUpRightSquare } from "sf-symbols-lib/monochrome/SFArrowUpRightSquare";
import { SFChartBar } from "sf-symbols-lib/monochrome/SFChartBar";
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
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { AutocompleteMenu } from "@/registry/styles/claude/autocomplete-menu";
import { Match, type MenuCompletion } from "@/registry/styles/claude/autocomplete-row";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/registry/styles/claude/editor-menu";
import { useFilePicker } from "@/registry/styles/claude/message-composer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ICON, type Icon, PlusGlyph, TIP } from "@/registry/styles/claude/claude-ui";
import { EditorTooltip } from "@/registry/styles/claude/editor-tooltip";
import { mentionChips } from "@/components/ui/mention-chip";

type Tint = "blue" | "orange" | "violet" | "red" | "green";

/** A completion of ours: what picking it does takes any completion, so ours stay `Completion`s. */
interface Item extends Omit<MenuCompletion, "apply"> {
  apply?: ((view: EditorView, completion: Completion, from: number, to: number) => void) | undefined;
}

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
    if (c.skill) mentions.insert({ id: c.id, kind: "skill", label: c.label }, { from, to })(view.state, view.dispatch);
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
    mentions.insert({ id: a.id, kind: "page", label: a.label }, { from, to })(view.state, view.dispatch);
  },
}));
const artifactOf = (id: string) => ARTIFACTS.find((a) => a.id === id);

/**
 * `/` at the start of a line or after a space: every command and skill, with "Type to filter" after
 * it. `@`: the artifacts, by name. One source answers both, as only one of them is ever open.
 */
export const claudeCompletions: CompletionSource<Entry | Artifact> = (ctx) => {
  const slash = ctx.trigger("/");
  if (slash) return { from: slash.from, queryFrom: slash.queryFrom, options: COMMANDS, validFor: /^[\w-]*$/, placeholder: "Type to filter" };
  const at = ctx.trigger("@", { spaced: true });
  return at && { from: at.from, queryFrom: at.queryFrom, options: ARTIFACTS };
};

/** Each tint, light and dark, as measured. */
const TINTS: Record<Tint, string> = {
  blue: "light-dark(#1757ac, #6aabf1)",
  orange: "light-dark(#90370f, #f18a59)",
  violet: "light-dark(#5437b8, #a89af0)",
  red: "light-dark(#a42528, #f17778)",
  green: "light-dark(#006c10, #53c556)",
};
const tinted = (tint: Tint): CSSProperties & { "--tint": string } => ({ "--tint": TINTS[tint] });

/** An icon in its tint, which gives way to the row's color while the keys are on it. */
function TintedIcon({ Icon, tint, size = 16, className }: { Icon: Icon; tint?: Tint | undefined; size?: number | undefined; className?: string | undefined }) {
  return (
    <span
      aria-hidden
      className={cn("flex h-5 w-[18px] flex-none items-center justify-center text-(--tint) group-data-focus-visible/item:text-inherit", className)}
      style={tint ? tinted(tint) : undefined}
    >
      <Icon size={size} />
    </span>
  );
}

/**
 * A skill (`/morning`) or an artifact in the text: one unit the caret steps over, deleted by two
 * Backspaces (the first selects it). A skill's `/` is dimmed; an artifact has its icon.
 */
export const claudeMentionChips = mentionChips({
  kinds: {
    page: {
      icon: ({ id }) => {
        const Icon = artifactOf(id)?.Icon ?? SFDocument;
        return <Icon size={16} />;
      },
    },
  },
});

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
    <Popover open={!!option && !!text}>
      <EditorPopoverContent
        anchor={option}
        side="right"
        align="start"
        sideOffset={2}
        alignOffset={1}
        initialFocus={false}
        finalFocus={false}
        aria-hidden
        className="pointer-events-none max-w-60 rounded-[6px] bg-[color:light-dark(#0b0b0b,_#303030)] px-2 py-[3px] font-sans text-[color:light-dark(#fff,_rgb(255_255_255_/_0.93))] text-[13px] leading-[18px] shadow-[0_1px_2px_rgb(11_11_11_/_0.06),_0_2px_8px_rgb(11_11_11_/_0.08)] [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit"
      >
        {text && <Match text={text} query={list.query} />}
      </EditorPopoverContent>
    </Popover>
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
          className={`[&_mark]:bg-transparent [&_mark]:text-inherit ${c.kind === "command" ? "cn-claude-composer [&_mark]:font-[inherit]" : "[&_mark]:font-[inherit]"}`}
        />
      </span>
    </>
  );
}

/**
 * `/` and `@`: commands and skills in one list over the whole box, the keys' option described
 * beside it; artifacts under their heading over the caret's line.
 */
export function ClaudeCompletions({ className, ...props }: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "children">) {
  const list = useAutocomplete<Entry | Artifact>();
  const first = list.options[0]?.completion;
  const slash = first?.kind === "command";
  const active = list.highlightedOption?.completion;
  return (
    <>
      <AutocompleteMenu.Root>
        {/* `/` over the whole box (the box's `menuAnchor`); `@` at its glyph, a pixel above the line rather than clear of the box. */}
        <AutocompleteMenu.Content anchor={slash ? undefined : list.anchor} sideOffset={slash ? -2 : 1}>
          <AutocompleteMenu.Popup className={cn(slash ? "w-60" : "w-[min(420px,var(--available-width))]", className)} {...props}>
            <AutocompleteMenu.List<Entry | Artifact> aria-label={slash ? "Commands and skills" : "Mention suggestions"}>
              {(option) => (
                <AutocompleteMenu.Item>
                  <Row option={option} />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.List>
          </AutocompleteMenu.Popup>
          <AutocompleteMenu.Preview />
        </AutocompleteMenu.Content>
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
  trigger: ComponentProps<typeof EditorMenuTrigger>;
  side?: "top" | "bottom" | undefined;
  phone?: boolean | undefined;
  onUpload?: (() => void) | undefined;
}) {
  return (
    <EditorMenu>
      <EditorTooltip label="Add files, connectors, and more" keys={["/"]} side="bottom" className={TIP}>
        <EditorMenuTrigger
          data-slot="claude-composer-add"
          render={<Button variant="ghost" size="icon" />}
          aria-label="Add files, connectors, and more"
          {...trigger}
        >
          <PlusGlyph />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent side={side} className="w-[311px]">
        <EditorMenuItem icon={<SFPaperclip size={16} />} shortcut="⌘U" onClick={onUpload}>
          Upload or add files
        </EditorMenuItem>
        {/* Connect sits 8px from the row's end, inside the label, which clips what passes its edge. */}
        <EditorMenuItem icon={<SFExternaldrive size={16} />} className="min-h-9 pr-2">
          Add from Google Drive
          <span
            className="float-right -my-1 flex h-7 items-center rounded-[8px] bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] px-[9px]"
            aria-hidden
          >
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
        <PluginsMenu />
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

/** + › Plugins: connectors and files, the skills, and managing them. */
function PluginsMenu() {
  return (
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
  );
}

/** The `+` menu in the box, whose Upload picks files for its tray. */
export function UploadingAddMenu({ className, ...props }: ComponentProps<typeof EditorMenuTrigger>) {
  const [pick, picker] = useFilePicker();
  return (
    <>
      <AddMenu trigger={{ className: cn(ICON, className), ...props }} phone onUpload={pick} />
      {picker}
    </>
  );
}
