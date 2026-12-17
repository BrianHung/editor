import { type CompletionResult, type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import type { Extension } from "@editor-components/core";
import { useExtension } from "@editor-components/react";
import type { ReactNode } from "react";
import { SFClock } from "sf-symbols-lib/monochrome/SFClock";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import { type MenuCompletion, MenuSkeleton } from "@/components/ui/autocomplete-row";
import { blockIcon } from "@/components/ui/block-types";
import {
  applyMention,
  dateCompletions,
  type MentionCompletion,
  type MentionSection,
  type Mentionable,
  MentionRow,
  mentionCompletions,
  mentionTrigger,
} from "@/components/ui/mention-menu";
import type { BlockType } from "@editor-components/extensions/block-types";
import { simulateSearch } from "@/components/sample-data";
import { notionPalette } from "./notion-data";
import { type BlockCompletion, blockCompletion, slashActions, slashCompletions } from "@/components/ui/slash-menu";

type Block = BlockCompletion;

/** What a block looks like, on a card in the page's colors under the menu's highlighted row, with a caption. */
function Preview({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-[100px] flex-col justify-center overflow-hidden rounded-[4px] bg-(--notion-page-background) px-3 text-(--notion-ink) leading-[1.3]">
        {children}
      </div>
      <div className="text-[12px] leading-[1.4]">{caption}</div>
    </div>
  );
}

/** A one-line sample, in the size and weight of the block it shows. */
const line = (className: string, text: ReactNode) => <p className={className}>{text}</p>;
const list = (Tag: "ul" | "ol", className: string) => (
  <Tag className={`${className} pl-4 text-[11px]`}>
    <li>List</li>
    <li>List</li>
    <li>List</li>
  </Tag>
);

/** Each block's preview and caption, by its title. */
const SAMPLES: Record<string, [ReactNode, string]> = {
  Text: [line("text-[11px]", "Just start writing with plain text."), "Just start writing with plain text."],
  "Heading 1": [line("font-bold text-[22px]", "Heading 1"), "Big section heading."],
  "Heading 2": [line("font-bold text-[18px]", "Heading 2"), "Medium section heading."],
  "Heading 3": [line("font-semibold text-[15px]", "Heading 3"), "Small section heading."],
  "Bulleted list": [list("ul", "list-disc"), "Create a simple bulleted list."],
  "Numbered list": [list("ol", "list-decimal"), "Create a list with numbering."],
  "To-do list": [
    line(
      "text-[11px]",
      <>
        ☐ To-do
        <br />☑ <s>Done</s>
      </>,
    ),
    "Track tasks with a to-do list.",
  ],
  "Toggle list": [
    line(
      "text-[11px]",
      <>
        ▸ Toggle
        <br />▾ Toggle
      </>,
    ),
    "Toggles can hide and show content inside.",
  ],
  "Toggle heading 1": [line("font-bold text-[22px]", "▾ Heading 1"), "Hide content inside a large heading."],
  "Toggle heading 2": [line("font-bold text-[18px]", "▾ Heading 2"), "Hide content inside a medium heading."],
  "Toggle heading 3": [line("font-bold text-[15px]", "▾ Heading 3"), "Hide content inside a small heading."],
  Quote: [line("border-current border-l-2 pl-2 text-[11px]", "To be or not to be."), "Capture a quote."],
  Divider: [<hr key="d" className="border-current/20" />, "Visually divide blocks."],
  Callout: [line("rounded bg-(--notion-callout-background) p-2 text-[11px]", "💡 Make writing stand out."), "Make writing stand out."],
  Table: [
    <div key="t" className="grid grid-cols-3 border border-current/20">
      {[..."abcdefghi"].map((cell) => (
        <span key={cell} className="h-4 border border-current/10" />
      ))}
    </div>,
    "Add a simple table to this page.",
  ],
  Code: [
    <pre key="c" className="rounded bg-(--notion-code-background) p-2 font-mono text-[10px]">
      {"const a = 1;"}
    </pre>,
    "Capture a code snippet.",
  ],
  "Block equation": [line("text-center font-serif text-[16px] italic", "e = mc²"), "Display a standalone math equation."],
  "Inline equation": [
    line(
      "text-[11px]",
      <>
        An equation, <i className="font-serif">x²</i>, in text.
      </>,
    ),
    "Insert mathematical symbol in text.",
  ],
};

const SECTIONS: Record<string, { name: string; rank: number }> = {
  Suggested: { name: "Suggested", rank: 0 },
  "Basic blocks": { name: "Basic blocks", rank: 1 },
  Media: { name: "Media", rank: 2 },
  "Advanced blocks": { name: "Advanced blocks", rank: 3 },
  Inline: { name: "Inline", rank: 4 },
};

/** The Suggested section, by block type, each with its badge. */
const SUGGESTED: Record<string, string | undefined> = { "to-do-list": undefined, "heading-2": undefined, callout: undefined, "math-block": "New" };

const COLUMNS = ["columns-2", "columns-3", "columns-4", "columns-5"];
const TOGGLE_HEADINGS = ["toggle-heading-1", "toggle-heading-2", "toggle-heading-3", "toggle-heading-4"];
/** Notion's sections, by block type; the rest are basic blocks. */
const GROUP: Record<string, string> = {
  image: "Media",
  video: "Media",
  code: "Media",
  file: "Media",
  embed: "Media",
  "table-of-contents": "Advanced blocks",
  "math-block": "Advanced blocks",
  ...Object.fromEntries([...TOGGLE_HEADINGS, ...COLUMNS].map((id) => [id, "Advanced blocks"])),
  "math-inline": "Inline",
  date: "Inline",
};
// Notion's own order: text and headings, the lists, then the boxes; toggle headings with the advanced blocks.
const ORDER = [
  "text",
  "heading-1",
  "heading-2",
  "heading-3",
  "heading-4",
  "bulleted-list",
  "numbered-list",
  "to-do-list",
  "toggle-list",
  "callout",
  "quote",
  "table",
  "divider",
  "image",
  "video",
  "code",
  "file",
  "embed",
  "table-of-contents",
  "math-block",
  ...TOGGLE_HEADINGS,
  ...COLUMNS,
  "math-inline",
  "date",
];

function toBlock(type: BlockType, section: string, badge?: string): Block {
  const [sample, caption] = SAMPLES[type.title] ?? [null, type.description ?? type.title];
  const Icon = blockIcon(type);
  return blockCompletion(type, {
    section: SECTIONS[section],
    icon: Icon && <Icon className="size-5" />,
    // Notion shows the Markdown that makes a block where other menus show keys.
    shortcut: type.markdown,
    badge,
    preview: sample && <Preview caption={caption}>{sample}</Preview>,
  });
}

/**
 * Notion's `/` list: Suggested while the query is empty, then the blocks in their sections, and
 * "Close menu" last. With nothing matching, "Close menu" stays alone for three more characters.
 */
const slashSource: CompletionSource<Block> = slashCompletions({
  order: ORDER,
  toCompletion: (type) => toBlock(type, GROUP[type.id] ?? "Basic blocks"),
  // Every type of each id: one per list model, and the page offers those it has.
  suggested: (types) => Object.entries(SUGGESTED).flatMap(([id, badge]) => types.filter((t) => t.id === id).map((type) => toBlock(type, "Suggested", badge))),
  placeholder: "Type to search",
  keepEmpty: 3,
  closeOption: true,
});

interface Page {
  id: string;
  icon: string;
  title: string;
  /** Where it is: "Atlas / Launch plan". */
  path?: string | undefined;
}

/** The workspace's pages, as the search server knows them. */
const PAGES: Page[] = [
  { id: "roadmap", icon: "🗺️", title: "Roadmap" },
  { id: "meeting-notes", icon: "📓", title: "Meeting notes" },
  { id: "reading-list", icon: "📚", title: "Reading list" },
  { id: "launch-checklist", icon: "✅", title: "Launch checklist", path: "Launch plan" },
  { id: "design-review", icon: "🎨", title: "Design review", path: "Meeting notes" },
  { id: "hiring-plan", icon: "🧭", title: "Hiring plan" },
  { id: "retro", icon: "🔁", title: "Q3 retro", path: "Meeting notes" },
];

/** Pages whose title has the query, those that start with it first. */
const searchPages = simulateSearch(
  PAGES,
  (page, query) => page.title.toLowerCase().includes(query),
  (a, b, query) => +!a.title.toLowerCase().startsWith(query) - +!b.title.toLowerCase().startsWith(query),
);

/** Notion's `@` list, for a `MentionMenu`: people, then pages from the search. */
export const notionMentions = (people: Mentionable[]): MentionSection[] => [
  { name: "People", items: people },
  {
    name: "Link to page",
    search: async (query, signal) =>
      (await searchPages(query, signal)).map((page) => ({ id: page.id, kind: "page", label: page.title, icon: page.icon, detail: page.path })),
  },
];

const DATE = { name: "Date", rank: 0 };
const PEOPLE = { name: "People", rank: 1 };
const LINK_TO_PAGE = { name: "Link to page", rank: 2 };
const NEW_PAGE = { name: "New page", rank: 3 };

// Notion's days: Today and Tomorrow, then what the query names, each a clock and its name alone, as
// Notion draws Today; its Remind me (a reminder at a time of day) isn't here.
const days = dateCompletions({ section: DATE });
const dateSource: CompletionSource<MentionCompletion> = (ctx) => {
  const found = days(ctx);
  if (!found || found instanceof Promise) return found;
  const clock = <SFClock size={16} />;
  return { ...found, options: found.options.map((o) => (o.mention ? { ...o, mention: { ...o.mention, icon: clock, detail: undefined } } : o)) };
};

function Avatar({ person }: { person: Mentionable }) {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-[light-dark(rgb(55_53_47/0.08),rgb(255_255_255/0.08))] font-medium text-[11px]">
      {person.label[0]}
    </span>
  );
}

const peopleSource = (people: Mentionable[]) =>
  mentionCompletions(
    people.map((person) => ({ ...person, icon: <Avatar person={person} /> })),
    { section: PEOPLE },
  );

/** Pages from the search server: placeholder rows in "Link to page" until they come, the last answer kept meanwhile. */
const pageSource: CompletionSource<MenuCompletion> = async (ctx) => {
  const found = mentionTrigger(ctx);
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
      apply: applyMention({ id: page.id, kind: "page", label: page.title, icon: page.icon }),
    })),
  } satisfies CompletionResult<MenuCompletion>;
};

const newPageSource: CompletionSource<MenuCompletion> = (ctx) => {
  const found = mentionTrigger(ctx);
  if (!found) return null;
  const name = found.query.trim();
  const make = () => applyMention({ id: `new-${name || "untitled"}`, kind: "page", label: name || "Untitled" });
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
 * Notion's `/` and `@` menus over one autocomplete: the page's block types with their Markdown and a
 * preview, and dates, people, pages from a slow search, and new pages.
 */
export function NotionMenus({ people }: { people: Mentionable[] }) {
  useExtension(useMenus(people));
  return (
    <>
      <AutocompleteMenu.Root trigger="/">
        <AutocompleteMenu.Positioner>
          <AutocompleteMenu.Popup menu="blocks">
            <AutocompleteMenu.List<Block> aria-label="Blocks" />
            <AutocompleteMenu.Footer>
              <AutocompleteMenu.CloseItem hint="esc">Close menu</AutocompleteMenu.CloseItem>
            </AutocompleteMenu.Footer>
          </AutocompleteMenu.Popup>
          <AutocompleteMenu.Preview />
        </AutocompleteMenu.Positioner>
      </AutocompleteMenu.Root>
      <AutocompleteMenu.Root trigger="@" openWhilePending>
        <AutocompleteMenu.Positioner>
          <AutocompleteMenu.Popup menu="people">
            {/* Each row with its icon: a person's avatar, a day's calendar, a page's emoji. */}
            <AutocompleteMenu.List<MentionCompletion> aria-label="People">
              {(option) => (
                <AutocompleteMenu.Item>
                  <MentionRow option={option} />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.List>
            <AutocompleteMenu.Pending section={LINK_TO_PAGE}>
              <MenuSkeleton />
            </AutocompleteMenu.Pending>
          </AutocompleteMenu.Popup>
          <AutocompleteMenu.Preview />
        </AutocompleteMenu.Positioner>
      </AutocompleteMenu.Root>
    </>
  );
}

const cache = new WeakMap<Mentionable[], Extension>();

/** One autocomplete for both lists, made once for the scene's people. */
function useMenus(people: Mentionable[]) {
  let extension = cache.get(people);
  if (!extension) {
    extension = defineAutocomplete({
      sources: [slashSource, slashActions({ palette: notionPalette }), dateSource, peopleSource(people), pageSource, newPageSource],
    });
    cache.set(people, extension);
  }
  return extension;
}
