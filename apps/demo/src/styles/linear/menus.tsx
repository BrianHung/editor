import { type CompletionContext, type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { insertMention } from "@editor-components/mentions";
import { useExtension } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { AutocompleteMenu, type MenuCompletion, MenuRow } from "@/components/ui/autocomplete-menu";
import type { Person } from "@/components/ui/mention-menu";
import { Avatar } from "../kit";
import { people } from "../people";
import { LINEAR_BLOCKS } from "./blocks";

const SYMBOLS: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", Ctrl: "⌃" };

/** `Mod-Alt-1` as the keys Linear boxes one by one: ⌘ ⌥ 1. */
export const keysOf = (shortcut: string) => shortcut.split(/-(?!$)/).map((key) => SYMBOLS[key] ?? key.toUpperCase());

/** Removes the `/query`, then runs the block's command. */
const run = (command: Command) => (view: EditorView, _: MenuCompletion, from: number, to: number) => {
  view.dispatch(view.state.tr.delete(from, to));
  command(view.state, view.dispatch, view);
  view.focus();
};

// Linear's groups have no headings, only a line between them; the rank keeps their order.
const GROUPS = ["Headings", "Lists", "Blocks"];

const blocks: MenuCompletion[] = LINEAR_BLOCKS.map((item) => ({
  label: item.label,
  keywords: item.keywords?.split(" "),
  section: { name: item.group, rank: GROUPS.indexOf(item.group) },
  icon: <item.icon className="size-4" />,
  shortcut: item.shortcut && keysOf(item.shortcut),
  apply: run(item.command),
}));

const slashSource: CompletionSource = (ctx) => {
  const found = ctx.trigger("/");
  if (!found) return null;
  const nodes = ctx.state.schema.nodes;
  const offered = blocks.filter((b) => {
    const node = LINEAR_BLOCKS.find((i) => i.label === b.label)?.node;
    return !node || node in nodes;
  });
  // Linear keeps the menu up with "No results found" rather than closing it.
  return { from: found.from, queryFrom: found.queryFrom, options: offered, validFor: /^\S*$/, keepEmpty: true };
};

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

const at = (ctx: CompletionContext) => ctx.trigger("@", { spaced: true });

const mention = (attrs: { id: string; kind: string; label: string }) => (view: EditorView, _: MenuCompletion, from: number, to: number) => {
  insertMention(attrs, { from, to })(view.state, view.dispatch);
  view.focus();
};

const USERS = { name: "Users", rank: 0 };
const ISSUES_SECTION = { name: "Issues", rank: 1 };

const userSource =
  (list: Person[]): CompletionSource =>
  (ctx) => {
    const found = at(ctx);
    if (!found) return null;
    return {
      from: found.from,
      queryFrom: found.queryFrom,
      validFor: /^[\w ]*$/,
      options: list.map((person) => ({
        label: person.name,
        section: USERS,
        icon: <Avatar name={person.name} size={18} color="#5e6ad2" fontSize={8} />,
        apply: mention({ id: person.id, kind: "person", label: person.name }),
      })),
    };
  };

const issueSource: CompletionSource<IssueCompletion> = async (ctx) => {
  const found = at(ctx);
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
      apply: mention({ id: issue.identifier, kind: "issue", label: issue.identifier }),
    })),
  };
};

/** The `/` and `@` completions. An editor that has them in its own extensions, ahead of its Enter, picks with Enter rather than sending; `LinearMenus` adding them again changes nothing. */
export const linearCompletions = defineAutocomplete({ sources: [slashSource, userSource(people), issueSource] });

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
