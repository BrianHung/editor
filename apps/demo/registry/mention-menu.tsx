"use client";

import { dateSuggestions, formatLongDate } from "@editor-components/mentions/dates/format";
import {
  type CompletionContext,
  type CompletionSection,
  type CompletionSource,
  completionSource,
  type CompletionOption,
} from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { type MentionAttrs, mentions } from "@editor-components/mentions";
import { dateMentions } from "@editor-components/mentions/dates";
import { useExtension, usePhrase } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ReactNode, useMemo, useRef } from "react";
import { AutocompleteMenu, useAutocompleteMenuState } from "@/components/ui/autocomplete-menu";
import { EnterHint, MenuBadge, type MenuCompletion, MenuLabel, MenuRow, MenuSkeleton } from "@/components/ui/autocomplete-row";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** What a mention can point at. Any other string is a kind of your own. */
export type MentionKindName = "person" | "group" | "page" | "issue" | "project" | "channel" | "date" | (string & {});

/** Something to mention: a person, a page, an issue, a channel, or anything else with an id. */
export interface Mentionable {
  /** Stored in the mention's `attrs.id`. */
  id: string;
  /** `person`, `group`, `page`, `issue`, `project`, `channel`, `date`, or a kind of your own. */
  kind: MentionKindName;
  /** A person's name, a page's title, an issue's title. */
  label: string;
  /** Muted text after the label: "Engineering", a page's parent. */
  detail?: string | undefined;
  /** A person's picture's URL. Their initial is shown without one. */
  avatar?: string | undefined;
  /**
   * The row's icon: an emoji (which the mention shows too), or a node of your own, such as an
   * issue's status. The kind's icon is shown without one.
   */
  icon?: ReactNode | undefined;
  /** A short reference shown before the label, such as an issue's `ENG-123`. */
  identifier?: string | undefined;
  /** A state the mention keeps for styling, such as an issue's `"done"`. */
  status?: string | undefined;
  /** Where it lives. */
  url?: string | undefined;
  /** More words the query matches. */
  keywords?: readonly string[] | undefined;
  /** A word after the label in a pill: "Agent", "Guest". */
  badge?: string | undefined;
}

/** A row of the `@` list: what it mentions. */
export interface MentionCompletion extends MenuCompletion {
  mention?: Mentionable | undefined;
}

/** The mention a `Mentionable` becomes: its id, kind and label, and its emoji, identifier, status and URL when it has them. */
export const mentionAttrs = (item: Mentionable): MentionAttrs => ({
  id: item.id,
  kind: item.kind,
  label: item.label,
  icon: typeof item.icon === "string" ? item.icon : null,
  identifier: item.identifier ?? null,
  status: item.status ?? null,
  url: item.url ?? null,
});

/**
 * A completion's `apply` that puts a mention in place of the `@query`, when the editor has
 * `mentions()`; otherwise it writes `@label`, linked to `#kind:id` when the editor has links.
 */
export const applyMention =
  (attrs: MentionAttrs) =>
  (view: EditorView, _: unknown, from: number, to: number): void => {
    const { state } = view;
    if (state.schema.nodes.mention) {
      mentions.insert(attrs, { from, to })(state, view.dispatch);
      return;
    }
    const link = state.schema.marks.link;
    const name = `@${attrs.label}`;
    const tr = state.tr.insertText(`${name} `, from, to);
    if (link) tr.addMark(from, from + name.length, link.create({ href: `#${attrs.kind}:${attrs.id}` })).removeStoredMark(link);
    view.dispatch(tr);
  };

/** The `@` trigger, whose query may hold one space: a full name. */
export const mentionTrigger = (ctx: CompletionContext) => ctx.trigger("@", { spaced: true });

/** Each kind's heading, where a list of mixed kinds is grouped by kind. */
export const mentionSections: Record<string, string> = {
  date: "Date",
  person: "People",
  group: "Groups",
  channel: "Channels",
  page: "Pages",
  issue: "Issues",
  project: "Projects",
};

/** Each kind's icon, for a row without one of its own. */
const KIND_ICONS: Record<string, EditorIcon> = {
  person: EditorIcons.person,
  group: EditorIcons.group,
  page: EditorIcons.page,
  issue: EditorIcons.issue,
  project: EditorIcons.project,
  channel: EditorIcons.channel,
  date: EditorIcons.date,
};

export interface MentionCompletionsOptions {
  /** A heading over them: "People", "Issues". */
  section?: string | CompletionSection | undefined;
  /** Keep the list up when nothing matches, for the menu's `empty`. */
  keepEmpty?: boolean | undefined;
}

const completion = (item: Mentionable, section?: string | CompletionSection): MentionCompletion => ({
  label: item.label,
  keywords: [...(item.identifier ? [item.identifier] : []), ...(item.keywords ?? [])],
  badge: item.badge,
  mention: item,
  section,
  apply: applyMention(mentionAttrs(item)),
});

/** The `@` completions for a list of things to mention, filtered as you type; each a mention of it when picked. */
export function mentionCompletions(items: readonly Mentionable[], { section, keepEmpty }: MentionCompletionsOptions = {}): CompletionSource<MentionCompletion> {
  return (ctx) => {
    const at = mentionTrigger(ctx);
    if (!at) return null;
    return { from: at.from, queryFrom: at.queryFrom, validFor: /^[\w ]*$/, keepEmpty, options: items.map((item) => completion(item, section)) };
  };
}

/** Finds the things a query names, as a server does: ordered, and abandoned when `signal` aborts. */
export type MentionSearch = (query: string, signal: AbortSignal) => Promise<readonly Mentionable[]>;

/** The `@` completions a search finds, asked again as the query changes, in the order it gives them. */
export function searchMentions(search: MentionSearch, { section, keepEmpty }: MentionCompletionsOptions = {}): CompletionSource<MentionCompletion> {
  return async (ctx) => {
    const at = mentionTrigger(ctx);
    if (!at) return null;
    const found = await search(at.query, ctx.signal);
    return { from: at.from, queryFrom: at.queryFrom, filter: false, keepEmpty, options: found.map((item) => completion(item, section)) };
  };
}

export interface DateCompletionsOptions {
  /** The heading over them. "Date" by default, first in the list. */
  section?: string | CompletionSection | undefined;
}

/**
 * The `@` completions for days: Today and Tomorrow while nothing is typed, then the days the query
 * starts or names (`tom`, `next fri`, `dec 25`), each a date mention when picked. Written in the
 * locale `dateMentions({ locale })` gives.
 */
export function dateCompletions({
  section = { name: mentionSections.date ?? "Date", rank: -1 },
}: DateCompletionsOptions = {}): CompletionSource<MentionCompletion> {
  return (ctx) => {
    const at = mentionTrigger(ctx);
    if (!at) return null;
    const locale = dateMentions.localeOf(ctx.state);
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      // Asked again as the query changes: the days are worked out from it, not filtered.
      filter: false,
      options: dateSuggestions(at.query, { locale }).flatMap(({ label, date }) => {
        const attrs = dateMentions.attrsFor(date);
        const long = formatLongDate(date, { locale });
        return attrs
          ? [{ label, section, mention: { id: date, kind: "date", label, detail: label === long ? undefined : long }, apply: applyMention(attrs) }]
          : [];
      }),
    };
  };
}

/** A person's picture, or their initial on the avatar color. */
function Avatar({ item }: { item: Mentionable }) {
  return item.avatar ? (
    <img src={item.avatar} alt="" className="cn-mention-menu-avatar size-5 flex-none rounded-full object-cover" />
  ) : (
    <span
      aria-hidden
      className="cn-mention-menu-avatar-avatar-size flex size-5 flex-none items-center justify-center rounded-full bg-muted font-medium text-[0.7rem] text-muted-foreground"
    >
      {item.label[0]}
    </span>
  );
}

/** A row's icon: its own (an emoji, a status), else its kind's. */
function KindIcon({ item }: { item: Mentionable }) {
  if (item.icon != null) return typeof item.icon === "string" ? <span className="text-[1.05em] leading-none">{item.icon}</span> : item.icon;
  const Icon = KIND_ICONS[item.kind] ?? EditorIcons.page;
  return <Icon className="size-(--editor-icon-size)" />;
}

/**
 * A row of the `@` list, by what it mentions: a person's picture, name and detail; an issue's
 * status, identifier and title; anything else's icon, label and detail.
 */
export function MentionRow({
  option,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  /** The person or page the row shows: its avatar or icon, name with the query marked, and detail. */
  option: CompletionOption<MentionCompletion>;
}) {
  const c = option.completion;
  const item = c.mention;
  const row = { "data-slot": "mention-menu-row", className: cn("contents", className), ...props };
  if (item?.kind === "person") {
    return (
      <span {...row}>
        {item.icon ?? <Avatar item={item} />}
        <MenuLabel option={option} className="cn-mention-menu truncate font-medium" />
        {item.detail && (
          <span className="cn-mention-menu-row truncate text-muted-foreground group-data-highlighted/item:text-muted-foreground">{item.detail}</span>
        )}
        {item.badge && <MenuBadge>{item.badge}</MenuBadge>}
        <EnterHint />
      </span>
    );
  }
  if (item?.identifier) {
    return (
      <span {...row}>
        <span aria-hidden className="cn-mention-menu-row-icon-size flex size-(--editor-icon-size) flex-none items-center justify-center">
          <KindIcon item={item} />
        </span>
        <span data-slot="mention-identifier" className="w-[4em] flex-none whitespace-nowrap text-muted-foreground">
          {item.identifier}
        </span>
        <MenuLabel option={option} className="min-w-0 flex-1 truncate" />
      </span>
    );
  }
  return <MenuRow {...row} option={item ? { ...option, completion: { ...c, icon: <KindIcon item={item} />, detail: c.detail ?? item.detail } } : option} />;
}

/** A group of the `@` list: a heading, and the things under it, listed or searched for. */
export interface MentionSection {
  /** The heading: "Users", "Issues". None for a list without headings. */
  name?: string | undefined;
  /** The things to mention, filtered as you type. */
  items?: readonly Mentionable[] | undefined;
  /** Or a search that finds them, for a list too long to send whole. */
  search?: MentionSearch | undefined;
}

/** `items` grouped by kind, under each kind's heading, in the order the kinds first appear. */
export function sectionsByKind(items: readonly Mentionable[]): MentionSection[] {
  const kinds = [...new Set(items.map((item) => item.kind))];
  return kinds.map((kind) => ({ name: mentionSections[kind] ?? kind, items: items.filter((item) => item.kind === kind) }));
}

/** Whether a row of the `@` list mentions a person: any source's row may be in the list, so its `mention` is checked, not assumed. */
const mentionsPerson = (row: MenuCompletion) =>
  "mention" in row && typeof row.mention === "object" && row.mention !== null && "kind" in row.mention && row.mention.kind === "person";

/**
 * The `@` listbox, named for the rows it shows, which is also what the menu's announcements say:
 * "People" while every row is a person, "Mentions" once a date, a page or anything else is among
 * them. With no rows it says "People" if `people`, what its sources can only offer.
 */
export function MentionList({
  people = false,
  className,
  ...props
}: Omit<ComponentProps<typeof AutocompleteMenu.List<MentionCompletion>>, "aria-label" | "children"> & { people?: boolean | undefined }) {
  const { list } = useAutocompleteMenuState("MentionList");
  const say = usePhrase();
  const rows = list.groups.flatMap((group) => group.options.map(({ option }) => option.completion));
  const onlyPeople = rows.length ? rows.every(mentionsPerson) : people;
  return (
    <AutocompleteMenu.List<MentionCompletion> aria-label={say(onlyPeople ? "People" : "Mentions")} className={className} {...props}>
      {(option) => (
        <AutocompleteMenu.Item>
          <MentionRow option={option} />
        </AutocompleteMenu.Item>
      )}
    </AutocompleteMenu.List>
  );
}

export interface MentionMenuProps extends Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "menu"> {
  /** Sections in order, each with its heading and its things, or a search for them. `sectionsByKind(items)` groups one list by kind. */
  sections?: readonly MentionSection[] | undefined;
  /** Days first, under "Date": Today and Tomorrow, then what the query names (`tom`, `next fri`, `dec 25`). */
  dates?: boolean | undefined;
  /** When nothing matches. "No results" by default. */
  empty?: ReactNode | undefined;
}

/**
 * `sections` as the last render's when each section has the same heading, items and search, so an
 * array written inline (`sections={[{ items: people }]}`) doesn't add its sources again each render.
 */
function useSameSections(sections: readonly MentionSection[]): readonly MentionSection[] {
  const last = useRef(sections);
  const same =
    last.current.length === sections.length &&
    last.current.every((s, i) => s.name === sections[i]?.name && s.items === sections[i]?.items && s.search === sections[i]?.search);
  if (!same) last.current = sections;
  return last.current;
}

/**
 * The `@` menu, on `AutocompleteMenu`'s parts: people, pages, issues, channels or anything else, under
 * their headings, and with `dates`, days first. It adds a completion source per section to the editor while it is mounted.
 * Picking a row inserts a mention of it when the editor has `mentions()`, and otherwise
 * writes `@Label`, linked to it when it has links.
 */
export function MentionMenu({ sections, dates, empty, className, ...props }: MentionMenuProps) {
  const all = useSameSections(sections ?? []);
  useExtension(
    useMemo(
      () =>
        union(
          dates ? completionSource.of(dateCompletions()) : union(),
          ...all.map((s, rank) => {
            const options = { section: s.name ? { name: s.name, rank } : undefined, keepEmpty: true };
            return completionSource.of(s.search ? searchMentions(s.search, options) : mentionCompletions(s.items ?? [], options));
          }),
        ),
      [all, dates],
    ),
  );
  const onlyPeople = !dates && all.every((s) => s.items?.every((item) => item.kind === "person"));
  const searching = all.some((s) => s.search);
  const say = usePhrase();
  return (
    <AutocompleteMenu.Root trigger="@" openWhenEmpty openWhilePending={searching}>
      <AutocompleteMenu.Content>
        <AutocompleteMenu.Popup data-slot="mention-menu" menu="people" className={cn("max-h-[min(var(--available-height),18rem)]", className)} {...props}>
          <MentionList people={onlyPeople} />
          <AutocompleteMenu.Empty>{empty ?? say(onlyPeople ? "No one matches" : "No results")}</AutocompleteMenu.Empty>
          {searching && (
            <AutocompleteMenu.Pending>
              <MenuSkeleton />
            </AutocompleteMenu.Pending>
          )}
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Content>
    </AutocompleteMenu.Root>
  );
}
