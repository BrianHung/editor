// chatgpt's copy of registry/blocks/chatgpt-composer/chatgpt-menus.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import type { SFIconProps } from "sf-symbols-lib/monochrome";
import { autocompletion } from "@editor-components/autocomplete";
import { plugin } from "@editor-components/core";
import { link } from "@editor-components/extensions/link";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { mentions } from "@editor-components/mentions";
import { Plugin, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { SFBinoculars } from "sf-symbols-lib/monochrome/SFBinoculars";
import { SFBookPages } from "sf-symbols-lib/monochrome/SFBookPages";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFCube } from "sf-symbols-lib/monochrome/SFCube";
import { SFExclamationmarkBubble } from "sf-symbols-lib/monochrome/SFExclamationmarkBubble";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFMacwindowOnRectangle } from "sf-symbols-lib/monochrome/SFMacwindowOnRectangle";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPencilLine } from "sf-symbols-lib/monochrome/SFPencilLine";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFPhotoStack } from "sf-symbols-lib/monochrome/SFPhotoStack";
import { SFRectangle } from "sf-symbols-lib/monochrome/SFRectangle";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { SFScribble } from "sf-symbols-lib/monochrome/SFScribble";
import { SFSquareGrid2x2 } from "sf-symbols-lib/monochrome/SFSquareGrid2x2";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { SFTextDocument } from "sf-symbols-lib/monochrome/SFTextDocument";
import { AutocompleteMenu } from "@/registry/styles/chatgpt/autocomplete-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";
import { type MenuCompletion, MenuLabel } from "@/registry/styles/chatgpt/autocomplete-row";
import { mentionChips } from "@/components/ui/mention-chip";

type Icon = ComponentType<SFIconProps>;

/**
 * What `@` and `+` offer. A tool becomes a pill beside `+` (one at a time), an app a chip in the
 * text, and an action just runs.
 */
export interface Tool {
  id: string;
  label: string;
  description: string;
  icon: Icon;
  kind: "action" | "tool" | "app";
  /** The pill's text, when it differs from the label. */
  pill?: string | undefined;
}

export const tools: Tool[] = [
  { id: "files", label: "Add photos & files", description: "Upload from computer", icon: SFPaperclip, kind: "action" },
  { id: "library", label: "Add from library", description: "Browse and search your files", icon: SFPhotoStack, kind: "action" },
  { id: "image", label: "Create image", description: "Visualize anything", icon: SFPhoto, kind: "tool", pill: "Image" },
  { id: "tabs", label: "Add browser tabs", description: "Use open tabs", icon: SFMacwindowOnRectangle, kind: "action" },
  { id: "search", label: "Web search", description: "Find real-time news and info", icon: SFGlobe, kind: "tool" },
  { id: "project", label: "Work in a project", description: "Start a chat in a project", icon: SFFolder, kind: "action" },
  { id: "research", label: "Deep research", description: "Get a detailed report", icon: SFBinoculars, kind: "tool" },
  { id: "sketch", label: "Sketch", description: "Draw and attach an image", icon: SFScribble, kind: "tool" },
  { id: "writing", label: "Writing Style", description: "Write with context from your own writing", icon: SFPencilLine, kind: "tool" },
  { id: "documents", label: "Documents", description: "Create and edit documents", icon: SFTextDocument, kind: "app" },
  { id: "spreadsheets", label: "Spreadsheets", description: "Create and edit spreadsheets", icon: SFTablecells, kind: "app" },
  { id: "presentations", label: "Presentations", description: "Create and edit presentations", icon: SFRectangleOnRectangle, kind: "app" },
];

/** The `/` commands. Model opens a submenu of the efforts; one with `tool` turns that tool on. */
export interface Command {
  label: string;
  description?: string | undefined;
  icon: Icon;
  model?: boolean | undefined;
  tool?: Tool | undefined;
}

/** The thinking efforts, in the model button's slider and `/` Model's submenu. */
export const efforts = [
  { label: "Instant", description: "Decides how long to think" },
  { label: "Medium", description: "Thinks longer for better answers" },
  { label: "High", description: "Thinks longer for better answers" },
];

const STUDY: Tool = { id: "study", label: "Study", description: "Learn a new concept", icon: SFBookPages, kind: "tool" };

const COMMANDS: Command[] = [
  { label: "Add custom GPT", description: "Start a chat with one of your GPTs", icon: SFSquareGrid2x2 },
  { label: "Dictate", description: "Convert speech to text", icon: SFMicrophone },
  { label: "Feedback", description: "Send feedback about this chat", icon: SFExclamationmarkBubble },
  { label: "Model", icon: SFCube, model: true },
  { label: "New page", icon: SFTextDocument },
  { label: "New slides", icon: SFRectangle },
  { label: "Study", description: STUDY.description, icon: SFBookPages, tool: STUDY },
  { label: "Work in a project", description: "Start a chat in a project", icon: SFFolder },
];

/** Once there's a query, `@` sorts its results under these headings, in this order. */
const SECTIONS = { action: { name: "Add", rank: 0 }, tool: { name: "Plugins", rank: 1 }, app: { name: "Plugins", rank: 1 } };

/** A row of the `@` and `/` menus: a tool or app, or a command. */
interface ChatGPTCompletion extends MenuCompletion {
  /** Optional, so the base `Completion` stays assignable to it (its `apply` takes `this`). */
  glyph?: Icon | undefined;
  /** The effort in use, checked in `/` Model's submenu. */
  checked?: boolean | undefined;
  /** A `/` command, not a tool or app. */
  command?: boolean | undefined;
}

/**
 * `@` offers tools and apps, under headings once there's a query; `/` offers commands, anywhere a
 * word could start. A tool goes to `onTool` (it becomes a pill), an app becomes a chip in the text,
 * and a command goes to `onCommand`; Model opens a submenu of the efforts, `effort()` checked, and
 * one picked goes to `onEffort`. The typed trigger and query go either way.
 */
export function chatGPTMenus({
  onTool,
  onCommand,
  effort,
  onEffort,
}: {
  onTool: (tool: Tool) => void;
  onCommand: (command: Command) => void;
  effort: () => number;
  onEffort: (effort: number) => void;
}) {
  const clear = (view: EditorView, from: number, to: number) => view.dispatch(view.state.tr.delete(from, to).scrollIntoView());
  // One source for both: a second source isn't asked once the first answers nothing (the autocomplete plugin asks one per transaction).
  return autocompletion({
    sources: [
      (ctx) => {
        const at = ctx.trigger("@", { spaced: true });
        if (at)
          return {
            from: at.from,
            queryFrom: at.queryFrom,
            options: tools.map(
              (tool): ChatGPTCompletion => ({
                label: tool.label,
                detail: tool.description,
                glyph: tool.icon,
                section: at.query ? SECTIONS[tool.kind] : undefined,
                apply: (view, _, from, to) => {
                  if (tool.kind === "app") insertApp(tool, view, { from, to });
                  else {
                    clear(view, from, to);
                    if (tool.kind === "tool") onTool(tool);
                  }
                },
              }),
            ),
          };
        const slash = ctx.trigger("/");
        if (slash)
          return {
            from: slash.from,
            queryFrom: slash.queryFrom,
            options: COMMANDS.map(
              (command): ChatGPTCompletion => ({
                label: command.label,
                detail: command.model ? `Change from ${efforts[effort()]?.label}` : command.description,
                glyph: command.icon,
                command: true,
                // As in the app, Model's efforts show in the list's place: Enter, Tab or a click opens them, and Escape closes the menu.
                submenu: command.model
                  ? efforts.map(
                      (e, i): ChatGPTCompletion => ({
                        label: e.label,
                        detail: e.description,
                        checked: i === effort(),
                        command: true,
                        apply: (view, _, from, to) => {
                          clear(view, from, to);
                          onEffort(i);
                        },
                      }),
                    )
                  : undefined,
                apply: (view, _, from, to) => {
                  clear(view, from, to);
                  onCommand(command);
                },
              }),
            ),
          };
        return null;
      },
    ],
  });
}

/**
 * A web address pasted alone becomes a chip of its site, as ChatGPT's box makes one: a mention of
 * kind `"link"` with no label, so it reads as the address when sent. Pasted into code, it stays text.
 */
export const pasteLinkAsChip = () =>
  plugin.compute(
    [],
    ({ schema }) =>
      new Plugin({
        props: {
          handlePaste(view, event) {
            const url = event.clipboardData?.getData("text/plain").trim() ?? "";
            const type = schema.nodes.mention;
            const { selection } = view.state;
            if (!type || !/^https?:\/\/\S+$/i.test(url) || !link.isSafeURL(url) || selection.$from.parent.type.spec.code) return false;
            const tr = view.state.tr.replaceSelectionWith(type.create({ id: url, kind: "link", label: "", url }), false);
            view.dispatch(
              tr
                .setSelection(TextSelection.create(tr.doc, tr.mapping.map(selection.to)))
                .setMeta("uiEvent", "paste")
                .scrollIntoView(),
            );
            return true;
          },
        },
      }),
  );

/**
 * An app's chip: its icon and name in the accent color, one unit the caret steps over; a link's, a
 * globe and its whole address, as ChatGPT's. People's mentions stay as they are.
 */
export const chatgptMentionChips = mentionChips({
  kinds: {
    app: {
      icon: ({ id }) => {
        const Icon = tools.find((t) => t.id === id)?.icon;
        return Icon && <Icon size={16} />;
      },
    },
    // ChatGPT's globe is 12.6px drawn in a 16px box, so the address starts 4.7px after it.
    link: { icon: () => <SFGlobe size={12.6} />, label: ({ url }) => url },
  },
});

/**
 * A row as the app draws it: icon, then the label and its description 12px apart, and a chevron on
 * one with a submenu. A submenu's rows have no icons, and a check on the one in use.
 */
function Row({
  icon: Icon,
  label,
  description,
  more,
  checked,
}: {
  icon?: Icon | undefined;
  label: ReactNode;
  description?: string | undefined;
  more?: boolean | undefined;
  checked?: boolean | undefined;
}) {
  return (
    <>
      {Icon && (
        <span aria-hidden className="flex size-4 flex-none items-center justify-center w-5 h-5 text-foreground cn-chatgpt-composer-row">
          <Icon size={18} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex-none">{label}</span>
        {description && <span className="truncate text-foreground/60 dark:text-muted-foreground cn-chatgpt-composer-row-menu-muted">{description}</span>}
      </span>
      {more && (
        <EditorIcons.chevronRight aria-hidden className="size-[12px] flex-none text-foreground/60 dark:text-muted-foreground cn-chatgpt-composer-row-icon" />
      )}
      {checked && (
        <>
          <SFCheckmark aria-hidden size={12} className="flex-none" />
          <span className="sr-only">, current</span>
        </>
      )}
    </>
  );
}

/** The last row of `@` and `+`, scrolled with the list, measured in ChatGPT: 14px muted text, 5px by 8px, no rule over it. */
export function SearchHint({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      aria-hidden
      data-slot="chatgpt-composer-search-hint"
      className={cn("px-2 py-[5px] text-[14px] leading-5 text-foreground/60 dark:text-muted-foreground", className)}
      {...props}
    >
      Type to search plugins
    </div>
  );
}

/** The `@` and `/` menus, as wide as the box, on `side` of it: one list, named for what it holds. */
export function ChatGPTMenus({
  anchor,
  side,
  className,
  ...props
}: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "children"> & { anchor: Element | null; side?: "top" | "bottom" | undefined }) {
  const list = useAutocomplete<ChatGPTCompletion>();
  const commands = !!list.options[0]?.completion.command;
  return (
    <AutocompleteMenu.Root>
      <AutocompleteMenu.Content anchor={anchor} side={side}>
        <AutocompleteMenu.Popup className={cn("max-h-[min(var(--available-height),378px)] w-(--anchor-width) text-[14px] leading-5", className)} {...props}>
          <AutocompleteMenu.List<ChatGPTCompletion> aria-label={commands ? "Slash commands" : "Tools and apps"}>
            <AutocompleteMenu.Collection<ChatGPTCompletion>>
              {(option) => (
                <AutocompleteMenu.Item>
                  <Row
                    icon={option.completion.glyph}
                    label={<MenuLabel option={option} />}
                    description={option.completion.detail}
                    more={!!option.completion.submenu}
                    checked={option.completion.checked}
                  />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.Collection>
            {!commands && !list.query && <SearchHint />}
          </AutocompleteMenu.List>
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Content>
    </AutocompleteMenu.Root>
  );
}

/** Put an app's chip in the text, in place of `range` (the typed `@` and query) if given. */
export const insertApp = (tool: Tool, view: EditorView, range?: { from: number; to: number }) =>
  mentions.insert({ id: tool.id, kind: "app", label: tool.label }, range)(view.state, view.dispatch);
