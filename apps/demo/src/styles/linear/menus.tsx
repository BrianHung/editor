import { defineAutocomplete } from "@editor-components/autocomplete";
import { Priority, withPriority } from "@editor-components/core";
import { DateMentionView } from "@editor-components/mentions/react";
import { defineNodeComponents, type NodeViewComponentProps, useExtension } from "@editor-components/react";
import { forwardRef } from "react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import {
  type MentionCompletion,
  type Mentionable,
  MentionRow,
  type MentionSearch,
  type MentionSection,
  mentionCompletions,
  searchMentions,
} from "@/components/ui/mention-menu";
import { blockCompletion, keysOf, slashCompletions } from "@/components/ui/slash-menu";
import { Avatar } from "../kit";
import { people } from "../people";
import { LINEAR_BLOCKS } from "./blocks";

// Linear's groups have no headings, only a line between them; the rank keeps their order.
const GROUPS = ["Headings", "Lists", "Blocks"];
const ORDER = Object.keys(LINEAR_BLOCKS);

// Linear keeps the menu up with "No results found" rather than closing it.
const slashSource = slashCompletions({
  filter: (type) => type.id in LINEAR_BLOCKS,
  order: ORDER,
  toCompletion: (type) => {
    const look = LINEAR_BLOCKS[type.id];
    return blockCompletion(type, {
      label: look?.label,
      keywords: look?.keywords,
      shortcut: look?.keys && keysOf(look.keys),
      description: undefined,
      markdown: undefined,
      section: { name: look?.group ?? "Blocks", rank: GROUPS.indexOf(look?.group ?? "Blocks") },
      icon: look && <look.icon className="size-4" />,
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

/** Linear's `/` and `@` menus over one autocomplete: blocks with their keys, and users and issues from a slow search. */
export function LinearMenus() {
  useExtension(linearCompletions);
  return (
    <>
      <AutocompleteMenu.Root trigger="/" openWhenEmpty>
        <AutocompleteMenu.Positioner>
          <AutocompleteMenu.Popup menu="blocks">
            <AutocompleteMenu.List aria-label="Blocks" />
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
