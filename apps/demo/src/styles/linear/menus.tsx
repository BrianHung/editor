import { defineAutocomplete } from "@editor-components/autocomplete";
import { Priority, withPriority } from "@editor-components/core";
import { DateMentionView } from "@editor-components/mentions/react";
import { defineNodeComponents, type NodeViewComponentProps, useExtension } from "@editor-components/react";
import { forwardRef } from "react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { EditorIcon } from "@/components/ui/editor-icons";
import {
  type MentionCompletion,
  type Mentionable,
  MentionRow,
  type MentionSearch,
  type MentionSection,
  mentionCompletions,
  searchMentions,
} from "@/components/ui/mention-menu";
import { type BlockCompletion, BlockRow, blockCompletion, slashCompletions } from "@/components/ui/slash-menu";
import { Avatar } from "../kit";
import { people } from "../people";

/** A heading's glyph, H with its level below: type, not an icon. */
function HeadingGlyph({ level, className }: { level: number; className?: string | undefined }) {
  return (
    <span className={`flex items-baseline justify-center font-semibold text-[12px] leading-none ${className ?? ""}`}>
      H<span className="text-[7px]">{level}</span>
    </span>
  );
}
const H1 = ({ className }: { className?: string | undefined }) => <HeadingGlyph level={1} className={className} />;
const H2 = ({ className }: { className?: string | undefined }) => <HeadingGlyph level={2} className={className} />;
const H3 = ({ className }: { className?: string | undefined }) => <HeadingGlyph level={3} className={className} />;

type Group = "Headings" | "Lists" | "Media" | "Blocks";
// Linear's groups have no headings, only a line between them.
const GROUPS: Group[] = ["Headings", "Lists", "Media", "Blocks"];

/**
 * The `/` menu's block types, in Linear's order and groups, in its words where they differ from the
 * type's, each with the Markdown that makes it (the type's, or Linear's own).
 */
const LINEAR_BLOCKS: Readonly<Record<string, { group: Group; label?: string | undefined; markdown?: string | undefined; icon?: EditorIcon | undefined }>> = {
  "heading-1": { group: "Headings", icon: H1 },
  "heading-2": { group: "Headings", icon: H2 },
  "heading-3": { group: "Headings", icon: H3 },
  "bulleted-list": { group: "Lists" },
  "numbered-list": { group: "Lists" },
  "to-do-list": { group: "Lists", label: "Checklist" },
  image: { group: "Media", label: "Insert media…" },
  file: { group: "Media", label: "Attach files…" },
  quote: { group: "Blocks", label: "Blockquote", markdown: ">" },
  callout: { group: "Blocks", markdown: "!!" },
  "toggle-list": { group: "Blocks", label: "Collapsible section", markdown: ">>>" },
  code: { group: "Blocks", label: "Code block" },
  table: { group: "Blocks", markdown: "|--" },
  divider: { group: "Blocks" },
  "math-block": { group: "Blocks", label: "LaTeX math block" },
  date: { group: "Blocks" },
};

// Linear keeps the menu up with "No results found" rather than closing it.
const slashSource = slashCompletions({
  filter: (type) => type.id in LINEAR_BLOCKS,
  order: Object.keys(LINEAR_BLOCKS),
  toCompletion: (type) => {
    const look = LINEAR_BLOCKS[type.id];
    const group = look?.group ?? "Blocks";
    return blockCompletion(type, {
      ...(look?.label && { label: look.label }),
      ...(look?.markdown && { markdown: look.markdown }),
      ...(look?.icon && { icon: <look.icon className="size-4" /> }),
      description: undefined,
      section: { name: group, rank: GROUPS.indexOf(group) },
    });
  },
  keepEmpty: true,
});

type Status = "backlog" | "todo" | "progress" | "done";

interface Issue {
  identifier: string;
  title: string;
  status: Status;
}

export const ISSUES: Issue[] = [
  { identifier: "ENG-123", title: "Menus open at the caret", status: "progress" },
  { identifier: "ENG-118", title: "Flip the mention menu above the toolbar", status: "done" },
  { identifier: "ENG-131", title: "Keyboard focus stays in the text while a menu is open", status: "todo" },
  { identifier: "ENG-140", title: "Paste Markdown tables as tables", status: "backlog" },
  { identifier: "DES-42", title: "Slash menu icons", status: "todo" },
  { identifier: "ENG-97", title: "Undo restores the selection", status: "done" },
];

const latency = () => 150 + Math.random() * 150;

/** Searches issues as Linear's server would: later, ordered, and dropped when the query moves on. */
export function searchIssues(query: string, signal: AbortSignal, delay = latency()): Promise<Issue[]> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      const q = query.toLowerCase();
      resolve(ISSUES.filter((i) => `${i.identifier} ${i.title}`.toLowerCase().includes(q)));
    }, delay);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve([]);
    });
  });
}

/** An issue's status as Linear draws it: a ring, a half-filled ring, a filled check. */
function StatusIcon({ status }: { status: Status }) {
  const color = { backlog: "lch(48 1 272)", todo: "lch(64 1 272)", progress: "#f2c94c", done: "#5e6ad2" }[status];
  return (
    <svg aria-hidden viewBox="0 0 14 14" className="size-3.5" fill="none">
      <circle cx="7" cy="7" r="6" stroke={color} strokeWidth="1.5" strokeDasharray={status === "backlog" ? "1.4 1.74" : undefined} />
      {status === "progress" && <path d="M7 3.5a3.5 3.5 0 0 1 0 7z" fill={color} />}
      {status === "done" && (
        <>
          <circle cx="7" cy="7" r="6" fill={color} />
          <path d="m4.5 7 1.75 1.75L9.5 5.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

const USERS = { name: "Users", rank: 0 };
const ISSUES_SECTION = { name: "Issues", rank: 1 };

/** An issue as something to mention: its status, identifier and title. */
const issueMention = (issue: Issue): Mentionable => ({
  id: issue.identifier,
  kind: "issue",
  label: issue.title,
  identifier: issue.identifier,
  status: issue.status,
  icon: <StatusIcon status={issue.status} />,
});

// Linear's user rows have a picture and a name, and no detail.
const users: Mentionable[] = people.map((person) => ({
  id: person.id,
  kind: "person",
  label: person.label,
  icon: <Avatar name={person.label} size={18} color="#5e6ad2" fontSize={8} />,
}));
const findIssues: MentionSearch = async (query, signal) => (await searchIssues(query, signal)).map(issueMention);

/** Linear's `@` list, for a `MentionMenu`: users, then issues from the search. */
export const LINEAR_MENTIONS: MentionSection[] = [
  { name: USERS.name, items: users },
  { name: ISSUES_SECTION.name, search: findIssues },
];

const userSource = mentionCompletions(users, { section: USERS });
const issueSource = searchMentions(findIssues, { section: ISSUES_SECTION });

/** The `/` and `@` completions. */
const linearCompletions = defineAutocomplete({ sources: [slashSource, userSource, issueSource] });

/**
 * A mention in the text: an issue is a grey pill of its status, identifier and title; anyone else
 * is `@Name`.
 */
export const LinearMention = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function LinearMention(props, ref) {
  const { kind, id, identifier, label, status } = props.nodeProps.node.attrs;
  if (kind !== "issue") return <DateMentionView {...props} ref={ref} />;
  const { nodeProps: _, children: __, ...rest } = props;
  return (
    <span {...rest} ref={ref} contentEditable={false} data-node="mention" data-kind={kind} data-id={id} data-status={status ?? undefined}>
      <span data-slot="mention-icon" aria-hidden>
        <StatusIcon status={status as Status} />
      </span>
      {identifier && <span data-slot="mention-identifier">{identifier} </span>}
      <span data-slot="mention-label">{label}</span>
    </span>
  );
});

/** Issue mentions drawn as Linear draws them. */
export const linearMentions = withPriority(defineNodeComponents({ mention: LinearMention }), Priority.high);

/** Linear's `/` and `@` menus over one autocomplete: blocks with their Markdown, and users and issues from a slow search. */
export function LinearMenus() {
  useExtension(linearCompletions);
  return (
    <>
      <AutocompleteMenu.Root trigger="/" openWhenEmpty>
        <AutocompleteMenu.Positioner>
          <AutocompleteMenu.Popup menu="blocks">
            <AutocompleteMenu.List<BlockCompletion> aria-label="Blocks">
              {(option) => (
                <AutocompleteMenu.Item>
                  <BlockRow option={option} />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.List>
            <AutocompleteMenu.Empty>
              <span className="flex h-[22px] items-center gap-2 text-[13px] text-editor-menu-foreground">
                No results found <span className="text-editor-menu-muted">Dismiss</span>
              </span>
            </AutocompleteMenu.Empty>
          </AutocompleteMenu.Popup>
          <AutocompleteMenu.Preview />
        </AutocompleteMenu.Positioner>
      </AutocompleteMenu.Root>
      <AutocompleteMenu<MentionCompletion> aria-label="People" trigger="@" menu="people" className="[--editor-menu-identifier-width:53px]">
        {(option) => <MentionRow option={option} />}
      </AutocompleteMenu>
    </>
  );
}
