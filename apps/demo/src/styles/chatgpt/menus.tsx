import { insertMention } from "@editor-components/mentions";
import { MentionView } from "@editor-components/mentions/react";
import { type NodeViewComponentProps, SuggestionMenu, useSuggestionMenu } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentType, forwardRef } from "react";
import { SFBookPages } from "sf-symbols-lib/monochrome/SFBookPages";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFCube } from "sf-symbols-lib/monochrome/SFCube";
import { SFTextDocument } from "sf-symbols-lib/monochrome/SFTextDocument";
import { SFExclamationmarkBubble } from "sf-symbols-lib/monochrome/SFExclamationmarkBubble";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFPlusMagnifyingglass } from "sf-symbols-lib/monochrome/SFPlusMagnifyingglass";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { SFScribble } from "sf-symbols-lib/monochrome/SFScribble";
import { SFSpeakerWave2 } from "sf-symbols-lib/monochrome/SFSpeakerWave2";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { Match, SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";

type Icon = ComponentType<{ size?: number; className?: string }>;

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
  pill?: string;
}

export const TOOLS: Tool[] = [
  { id: "files", label: "Add photos & files", description: "Upload from computer", icon: SFPaperclip, kind: "action" },
  { id: "image", label: "Create image", description: "Visualize anything", icon: SFPhoto, kind: "tool", pill: "Image" },
  { id: "search", label: "Web search", description: "Find real-time news and info", icon: SFGlobe, kind: "tool" },
  { id: "sketch", label: "Sketch", description: "Draw and attach an image", icon: SFScribble, kind: "tool" },
  { id: "documents", label: "Documents", description: "Create and edit documents", icon: SFTextDocument, kind: "app" },
  { id: "spreadsheets", label: "Spreadsheets", description: "Create and edit spreadsheets", icon: SFTablecells, kind: "app" },
  { id: "presentations", label: "Presentations", description: "Create and edit presentations", icon: SFRectangleOnRectangle, kind: "app" },
];

/** The `/` commands. One with `more` opens a menu of its own; one with `tool` turns that tool on. */
export interface Command {
  label: string;
  description?: string;
  icon: Icon;
  more?: boolean;
  tool?: Tool;
}

const STUDY: Tool = { id: "study", label: "Study", description: "Learn a new concept", icon: SFBookPages, kind: "tool" };

export const COMMANDS: Command[] = [
  { label: "Dictate", description: "Convert speech to text", icon: SFMicrophone },
  { label: "Feedback", description: "Send feedback about this chat", icon: SFExclamationmarkBubble },
  { label: "Model", description: "Change from Medium", icon: SFCube, more: true },
  { label: "New page", icon: SFTextDocument },
  { label: "Read aloud", description: "Listen to the last response", icon: SFSpeakerWave2 },
  { label: "Side", description: "Start a side chat", icon: SFPlusMagnifyingglass },
  { label: "Study", description: STUDY.description, icon: SFBookPages, tool: STUDY },
];

const groupOf = (tool: Tool) => (tool.kind === "app" ? "Plugins" : "Tools");

/** The results under their groups, the groups in the order their best match comes. */
function grouped(tools: Tool[]): [string, Tool[]][] {
  const groups = new Map<string, Tool[]>();
  for (const tool of tools) groups.set(groupOf(tool), [...(groups.get(groupOf(tool)) ?? []), tool]);
  return [...groups];
}

/** An app's chip: its icon and name in the accent color, one unit the caret steps over. People's mentions stay as they are. */
export const ChatGPTMention = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function ChatGPTMention(props, ref) {
  const { id, kind, label } = props.nodeProps.node.attrs;
  if (kind !== "app") return <MentionView {...props} ref={ref} />;
  const Icon = TOOLS.find((t) => t.id === id)?.icon;
  const { nodeProps: _, children: __, ...rest } = props;
  return (
    <span {...rest} ref={ref} contentEditable={false} data-mention="" data-kind={kind} data-id={id}>
      {Icon && (
        <span aria-hidden className="mr-[3px] inline-flex size-4 align-[-2px]">
          <Icon size={16} />
        </span>
      )}
      {label}
    </span>
  );
});

/** A row as the app draws it: icon, then the label and its description 12px apart; while filtering, the letters typed stay dark and the rest of the label fades. */
function Row({ icon: Icon, label, description, query, more }: { icon: Icon; label: string; description?: string; query: string; more?: boolean }) {
  return (
    <>
      <span aria-hidden className="flex size-(--editor-menu-icon-glyph-size) flex-none items-center justify-center text-editor-menu-icon-foreground">
        <Icon size={18} />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className={query ? "flex-none text-editor-menu-muted" : "flex-none"}>
          <Match text={label} query={query} />
        </span>
        {description && <span className="truncate text-editor-menu-muted">{description}</span>}
      </span>
      {more && <SFChevronRight aria-hidden size={12} className="flex-none text-editor-menu-muted" />}
    </>
  );
}

const LIST = "max-h-[min(var(--available-height),378px)] w-(--anchor-width) text-[14px] leading-5";

/** `@`: tools and apps. With a query they're grouped under their headings, as the app does. */
export function ToolMenu({ anchor, onPick }: { anchor: Element | null; onPick: (tool: Tool, view: EditorView) => void }) {
  const menu = useSuggestionMenu({ kind: "mention", items: TOOLS, itemToString: (t: Tool) => t.label, onSelect: onPick });
  return (
    <SuggestionPopover menu={menu} anchor={anchor} aria-label="Tools and apps" className={LIST}>
      {(results: Tool[]) => (
        <>
          {grouped(results).map(([group, tools]) => (
            <SuggestionMenu.Group key={group} id={group}>
              {/* Headings show once there's a query; before that they only name the groups. */}
              <SuggestionMenu.GroupLabel
                className={menu.query ? "sticky top-0 z-10 bg-editor-menu-background px-(--editor-menu-item-padding-x) py-1 text-editor-menu-muted" : "sr-only"}
              >
                {group}
              </SuggestionMenu.GroupLabel>
              {tools.map((tool) => (
                <SuggestionMenu.Item key={tool.id} item={tool} textValue={`${tool.label}, ${tool.description}`} className={suggestionItem}>
                  <Row icon={tool.icon} label={tool.label} description={tool.description} query={menu.query} />
                </SuggestionMenu.Item>
              ))}
            </SuggestionMenu.Group>
          ))}
          <SuggestionMenu.Empty className="px-(--editor-menu-item-padding-x) py-1.5 text-editor-menu-muted">No results</SuggestionMenu.Empty>
        </>
      )}
    </SuggestionPopover>
  );
}

/** `/`: commands, anywhere a word could start. */
export function CommandMenu({ anchor, onPick }: { anchor: Element | null; onPick: (command: Command, view: EditorView) => void }) {
  const menu = useSuggestionMenu({ kind: "slash", items: COMMANDS, onSelect: onPick });
  return (
    <SuggestionPopover menu={menu} anchor={anchor} aria-label="Slash commands" className={LIST}>
      {(results: Command[]) => (
        <>
          {results.map((command) => (
            <SuggestionMenu.Item
              key={command.label}
              item={command}
              textValue={command.description ? `${command.label}, ${command.description}` : command.label}
              className={suggestionItem}
            >
              <Row icon={command.icon} label={command.label} description={command.description} query={menu.query} more={command.more} />
            </SuggestionMenu.Item>
          ))}
          <SuggestionMenu.Empty className="px-(--editor-menu-item-padding-x) py-1.5 text-editor-menu-muted">No commands</SuggestionMenu.Empty>
        </>
      )}
    </SuggestionPopover>
  );
}

/** Put an app's chip in the text. */
export const insertApp = (tool: Tool, view: EditorView) => insertMention({ id: tool.id, kind: "app", label: tool.label })(view.state, view.dispatch);
