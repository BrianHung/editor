import { type CompletionContext, type CompletionResult, type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { insertMention } from "@editor-components/mentions";
import { type Extension, union } from "@editor-components/core";
import { useExtension } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ReactNode } from "react";
import { AutocompleteMenu, type MenuCompletion, MenuFooterItem, MenuSkeleton } from "@/components/ui/autocomplete-menu";
import type { Person } from "@/components/ui/mention-menu";
import type { SlashItem } from "@/components/ui/slash-menu";
import { askEverySource } from "../ask-every-source";

type Block = MenuCompletion;

/** What a block looks like, on a white card under the menu's highlighted row, with a caption. */
function Preview({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-[100px] flex-col justify-center overflow-hidden rounded-[4px] bg-white px-3 text-[#2c2c2b] leading-[1.3]">{children}</div>
      <div className="text-[12px] leading-[1.4]">{caption}</div>
    </div>
  );
}

const SAMPLES: Record<string, [ReactNode, string]> = {
  Text: [
    <p key="t" className="text-[11px]">
      Just start writing with plain text.
    </p>,
    "Just start writing with plain text.",
  ],
  "Heading 1": [
    <p key="h" className="font-bold text-[22px]">
      Heading 1
    </p>,
    "Big section heading.",
  ],
  "Heading 2": [
    <p key="h" className="font-bold text-[18px]">
      Heading 2
    </p>,
    "Medium section heading.",
  ],
  "Heading 3": [
    <p key="h" className="font-semibold text-[15px]">
      Heading 3
    </p>,
    "Small section heading.",
  ],
  "Bulleted list": [
    <ul key="l" className="list-disc pl-4 text-[11px]">
      <li>List</li>
      <li>List</li>
      <li>List</li>
    </ul>,
    "Create a simple bulleted list.",
  ],
  "Numbered list": [
    <ol key="l" className="list-decimal pl-4 text-[11px]">
      <li>List</li>
      <li>List</li>
      <li>List</li>
    </ol>,
    "Create a list with numbering.",
  ],
  "To-do list": [
    <p key="c" className="text-[11px]">
      ☐ To-do
      <br />☑ <s>Done</s>
    </p>,
    "Track tasks with a to-do list.",
  ],
  "Toggle list": [
    <p key="g" className="text-[11px]">
      ▸ Toggle
      <br />▾ Toggle
    </p>,
    "Toggles can hide and show content inside.",
  ],
  Quote: [
    <p key="q" className="border-[#2c2c2b] border-l-2 pl-2 text-[11px]">
      To be or not to be.
    </p>,
    "Capture a quote.",
  ],
  Divider: [<hr key="d" className="border-[#2c2c2b]/20" />, "Visually divide blocks."],
  Callout: [
    <p key="c" className="rounded bg-[#f1f1ef] p-2 text-[11px]">
      💡 Make writing stand out.
    </p>,
    "Make writing stand out.",
  ],
  Table: [
    <div key="t" className="grid grid-cols-3 border border-[#2c2c2b]/20">
      {[..."abcdefghi"].map((cell) => (
        <span key={cell} className="h-4 border border-[#2c2c2b]/10" />
      ))}
    </div>,
    "Add a simple table to this page.",
  ],
  Code: [
    <pre key="c" className="rounded bg-[#f7f6f3] p-2 font-mono text-[10px]">
      {"const a = 1;"}
    </pre>,
    "Capture a code snippet.",
  ],
  "Block equation": [
    <p key="e" className="text-center font-serif text-[16px] italic">
      e = mc²
    </p>,
    "Display a standalone math equation.",
  ],
  "Inline equation": [
    <p key="e" className="text-[11px]">
      An equation, <i className="font-serif">x²</i>, in text.
    </p>,
    "Insert mathematical symbol in text.",
  ],
};

/** What Notion shows after each block's name: the Markdown that makes it. */
const MARKDOWN: Record<string, string> = {
  "Heading 1": "#",
  "Heading 2": "##",
  "Heading 3": "###",
  "Bulleted list": "-",
  "Numbered list": "1.",
  "To-do list": "[]",
  "Toggle list": ">",
  Quote: '"',
  Divider: "---",
  Code: "```",
  "Block equation": "$$",
};

const SECTIONS: Record<string, { name: string; rank: number }> = {
  Suggested: { name: "Suggested", rank: 0 },
  "Basic blocks": { name: "Basic blocks", rank: 1 },
  Media: { name: "Media", rank: 2 },
  "Advanced blocks": { name: "Advanced blocks", rank: 3 },
  Inline: { name: "Inline", rank: 4 },
};

const SUGGESTED: Record<string, string | undefined> = { "To-do list": undefined, "Heading 2": undefined, Callout: undefined, "Block equation": "New" };

/** Removes the `/query`, then runs the block's command. */
const run = (command: Command) => (view: EditorView, _: MenuCompletion, from: number, to: number) => {
  view.dispatch(view.state.tr.delete(from, to));
  command(view.state, view.dispatch, view);
  view.focus();
};

function toBlock(item: SlashItem, section: string, badge?: string): Block {
  const [sample, caption] = SAMPLES[item.label] ?? [null, item.description ?? item.label];
  return {
    label: item.label,
    keywords: item.keywords?.split(" "),
    section: SECTIONS[section],
    icon: <item.icon className="size-5" strokeWidth={1.5} />,
    shortcut: MARKDOWN[item.label],
    badge,
    preview: sample && <Preview caption={caption}>{sample}</Preview>,
    apply: run(item.command),
  };
}

/** Notion's `/` list: Suggested while the query is empty, then the blocks in their sections. */
function slashSource(items: SlashItem[]): CompletionSource<Block> {
  const blocks = items.map((item) => toBlock(item, item.group));
  const suggested = Object.entries(SUGGESTED).flatMap(([label, badge]) => {
    const item = items.find((i) => i.label === label);
    return item ? [toBlock(item, "Suggested", badge)] : [];
  });
  return (ctx) => {
    const found = ctx.trigger("/");
    if (!found) return null;
    const nodes = ctx.state.schema.nodes;
    const offered = (list: Block[]) =>
      list.filter((b) => {
        const item = items.find((i) => i.label === b.label);
        return !item?.node || item.node in nodes;
      });
    return {
      from: found.from,
      queryFrom: found.queryFrom,
      options: offered(found.query ? blocks : [...suggested, ...blocks]),
      // Asked again when the query starts or empties, for Suggested to come and go.
      validFor: (query) => !query === !found.query,
      placeholder: "Type to search",
    };
  };
}

interface Page {
  id: string;
  icon: string;
  title: string;
  /** Where it is: "Atlas / Launch plan". */
  path?: string;
}

/** The workspace's pages, as the search server knows them. */
export const PAGES: Page[] = [
  { id: "roadmap", icon: "🗺️", title: "Roadmap" },
  { id: "meeting-notes", icon: "📓", title: "Meeting notes" },
  { id: "reading-list", icon: "📚", title: "Reading list" },
  { id: "launch-checklist", icon: "✅", title: "Launch checklist", path: "Launch plan" },
  { id: "design-review", icon: "🎨", title: "Design review", path: "Meeting notes" },
  { id: "hiring-plan", icon: "🧭", title: "Hiring plan" },
  { id: "retro", icon: "🔁", title: "Q3 retro", path: "Meeting notes" },
];

/** How long the simulated server takes: 150 to 300ms, so results arrive out of order now and then. */
const latency = () => 150 + Math.random() * 150;

/**
 * Searches pages as a server would: later, already ordered, and cancelled when the query changes. A
 * cancelled search answers nothing, which autocomplete drops as stale.
 */
export function searchPages(query: string, signal: AbortSignal, delay = latency()): Promise<Page[]> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      const q = query.toLowerCase();
      resolve(
        PAGES.filter((p) => p.title.toLowerCase().includes(q)).sort((a, b) => +!a.title.toLowerCase().startsWith(q) - +!b.title.toLowerCase().startsWith(q)),
      );
    }, delay);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve([]);
    });
  });
}

const mention = (attrs: { id: string; kind: string; label: string }) => (view: EditorView, _: MenuCompletion, from: number, to: number) => {
  insertMention(attrs, { from, to })(view.state, view.dispatch);
  view.focus();
};

const at = (ctx: CompletionContext) => ctx.trigger("@", { spaced: true });

const DATE = { name: "Date", rank: 0 };
const PEOPLE = { name: "People", rank: 1 };
export const LINK_TO_PAGE = { name: "Link to page", rank: 2 };
const NEW_PAGE = { name: "New page", rank: 3 };

const day = (offset: number) => new Date(Date.now() + offset * 864e5).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

const dateSource: CompletionSource = (ctx) => {
  const found = at(ctx);
  if (!found) return null;
  return {
    from: found.from,
    queryFrom: found.queryFrom,
    validFor: /^[\w ]*$/,
    options: [
      { label: "Today", section: DATE, apply: mention({ id: day(0), kind: "date", label: day(0) }) },
      { label: "Remind me", detail: "Tomorrow 9am", section: DATE, apply: mention({ id: day(1), kind: "date", label: `${day(1)} 9:00 AM` }) },
    ],
  };
};

function Avatar({ person }: { person: Person }) {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-[light-dark(rgb(55_53_47/0.08),rgb(255_255_255/0.08))] font-medium text-[11px]">
      {person.name[0]}
    </span>
  );
}

const peopleSource =
  (people: Person[]): CompletionSource<MenuCompletion> =>
  (ctx) => {
    const found = at(ctx);
    if (!found) return null;
    return {
      from: found.from,
      queryFrom: found.queryFrom,
      validFor: /^[\w ]*$/,
      options: people.map((person) => ({
        label: person.name,
        section: PEOPLE,
        icon: <Avatar person={person} />,
        apply: mention({ id: person.id, kind: "person", label: person.name }),
      })),
    };
  };

/** Pages from the search server: placeholder rows in "Link to page" until they come, the last answer kept meanwhile. */
const pageSource: CompletionSource<MenuCompletion> = async (ctx) => {
  const found = at(ctx);
  if (!found) return null;
  const pages = await searchPages(found.query, ctx.signal);
  return {
    from: found.from,
    queryFrom: found.queryFrom,
    filter: false,
    options: pages.map((page) => ({
      label: page.title,
      detail: page.path,
      section: found.query ? { ...LINK_TO_PAGE, rank: -1 } : LINK_TO_PAGE,
      icon: <span className="text-[16px] leading-none">{page.icon}</span>,
      apply: mention({ id: page.id, kind: "page", label: page.title }),
    })),
  } satisfies CompletionResult<MenuCompletion>;
};

const newPageSource: CompletionSource<MenuCompletion> = (ctx) => {
  const found = at(ctx);
  if (!found) return null;
  const name = found.query.trim();
  const make = () => mention({ id: `new-${name || "untitled"}`, kind: "page", label: name || "Untitled" });
  const icon = <span className="text-[15px] leading-none">＋</span>;
  return {
    from: found.from,
    queryFrom: found.queryFrom,
    filter: false,
    options: [
      { label: name ? `New "${name}" sub-page` : "Add new sub-page", section: NEW_PAGE, icon, apply: make() },
      { label: name ? `New "${name}" page in…` : "Add new page in…", section: NEW_PAGE, icon, apply: make() },
    ],
  };
};

/**
 * Notion's `/` and `@` menus over one autocomplete: blocks with their Markdown and a preview, and
 * dates, people, pages from a slow search, and new pages.
 */
export function NotionMenus({ blocks, people }: { blocks: SlashItem[]; people: Person[] }) {
  useExtension(useMenus(blocks, people));
  return (
    <>
      <AutocompleteMenu<Block>
        aria-label="Blocks"
        trigger="/"
        menu="blocks"
        empty="No results"
        footer={(close) => <MenuFooterItem label="Close menu" hint="esc" onClick={close} />}
      />
      <AutocompleteMenu aria-label="People" trigger="@" menu="people" pending={<MenuSkeleton />} pendingSection={LINK_TO_PAGE} />
    </>
  );
}

const cache = new WeakMap<SlashItem[], Extension>();

/** One autocomplete for both lists, made once for the scene's blocks. */
function useMenus(blocks: SlashItem[], people: Person[]) {
  let extension = cache.get(blocks);
  if (!extension) {
    extension = union(defineAutocomplete({ sources: [slashSource(blocks), dateSource, peopleSource(people), pageSource, newPageSource] }), askEverySource);
    cache.set(blocks, extension);
  }
  return extension;
}
