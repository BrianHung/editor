import { type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { useExtension } from "@editor-components/react";
import { AutocompleteMenu, type MenuCompletion, MenuRow } from "@/components/ui/autocomplete-menu";
import { applyMention, mentionTrigger, peopleCompletions } from "@/components/ui/mention-menu";
import { blockCompletion, slashCompletions } from "@/components/ui/slash-menu";
import { Avatar } from "../kit";
import { people } from "../people";
import { LINEAR_BLOCKS } from "./blocks";

// Linear's groups have no headings, only a line between them; the rank keeps their order.
const GROUPS = ["Headings", "Lists", "Blocks"];

// Linear keeps the menu up with "No results found" rather than closing it.
const slashSource = slashCompletions(LINEAR_BLOCKS, {
  toCompletion: (item) => blockCompletion(item, { section: { name: item.group, rank: GROUPS.indexOf(item.group) }, icon: <item.icon className="size-4" /> }),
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

interface IssueCompletion extends MenuCompletion {
  identifier?: string;
}

const USERS = { name: "Users", rank: 0 };
const ISSUES_SECTION = { name: "Issues", rank: 1 };

const userSource = peopleCompletions(people, { section: USERS, icon: (person) => <Avatar name={person.name} size={18} color="#5e6ad2" fontSize={8} /> });

const issueSource: CompletionSource<IssueCompletion> = async (ctx) => {
  const found = mentionTrigger(ctx);
  if (!found) return null;
  const issues = await searchIssues(found.query, ctx.signal);
  return {
    from: found.from,
    queryFrom: found.queryFrom,
    filter: false,
    options: issues.map((issue) => ({
      label: issue.title,
      keywords: [issue.identifier],
      identifier: issue.identifier,
      section: ISSUES_SECTION,
      icon: <StatusIcon status={issue.status} />,
      apply: applyMention({ id: issue.identifier, kind: "issue", label: issue.identifier }),
    })),
  };
};

/** The `/` and `@` completions. */
const linearCompletions = defineAutocomplete({ sources: [slashSource, userSource, issueSource] });

/** An issue's row: its status, its identifier in a fixed column, and its title. */
function IssueRow({ completion }: { completion: IssueCompletion }) {
  return (
    <>
      <span aria-hidden className="flex size-5 flex-none items-center justify-center">
        {completion.icon}
      </span>
      <span className="w-[53px] flex-none whitespace-nowrap text-editor-menu-muted">{completion.identifier}</span>
      <span className="min-w-0 flex-1 truncate">{completion.label}</span>
    </>
  );
}

/** Linear's `/` and `@` menus over one autocomplete: blocks with their keys, and users and issues from a slow search. */
export function LinearMenus() {
  useExtension(linearCompletions);
  return (
    <>
      <AutocompleteMenu
        aria-label="Blocks"
        trigger="/"
        menu="blocks"
        empty={
          <span className="flex h-[22px] items-center gap-2 text-[13px] text-editor-menu-foreground">
            No results found <span className="text-editor-menu-muted">Dismiss</span>
          </span>
        }
      />
      <AutocompleteMenu<IssueCompletion> aria-label="People" trigger="@" menu="people">
        {(option) => (option.completion.identifier ? <IssueRow completion={option.completion} /> : <MenuRow option={option} />)}
      </AutocompleteMenu>
    </>
  );
}
