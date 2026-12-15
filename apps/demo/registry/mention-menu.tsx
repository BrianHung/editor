"use client";

import { type CompletionContext, type CompletionSection, type CompletionSource, completionSources, type Option } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { type MentionAttrs, insertMention } from "@editor-components/mentions";
import { dateMention, dateSuggestions, formatLongDate, mentionLocaleOf } from "@editor-components/mentions/dates";
import { useExtension } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo } from "react";
import { AutocompleteMenu, EnterHint, MenuBadge, type MenuCompletion, MenuLabel, MenuRow, MenuSkeleton } from "@/components/ui/autocomplete-menu";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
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
  detail?: string;
  /** A person's picture's URL. Their initial is shown without one. */
  avatar?: string;
  /**
   * The row's icon: an emoji (which the mention shows too), or a node of your own, such as an
   * issue's status. The kind's icon is shown without one.
   */
  icon?: ReactNode;
  /** A short reference shown before the label, such as an issue's `ENG-123`. */
  identifier?: string;
  /** A state the mention keeps for styling, such as an issue's `"done"`. */
  status?: string;
  /** Where it lives. */
  url?: string;
  /** More words the query matches. */
  keywords?: readonly string[];
  /** A word after the label in a pill: "Agent", "Guest". */
  badge?: string;
}

export interface Person {
  /** Stored in the mention's `attrs.id`. */
  id: string;
  /** Shown, and stored as the mention's label. */
  name: string;
  /** A picture's URL; their initial is shown without one. */
  avatar?: string;
  /** What shows after the name: "Designer", "online". */
  detail?: string;
}

/** A person as something to mention. */
export const personMention = (person: Person): Mentionable => ({
  id: person.id,
  kind: "person",
  label: person.name,
  avatar: person.avatar,
  detail: person.detail,
});

/** A row of the `@` list: what it mentions. */
export interface MentionCompletion extends MenuCompletion {
  mention?: Mentionable;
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
 * `defineMentions()`; otherwise it writes `@label`, linked to `#kind:id` when the editor has links.
 */
export const applyMention =
  (attrs: MentionAttrs) =>
  (view: EditorView, _: unknown, from: number, to: number): void => {
    const { state } = view;
    if (state.schema.nodes.mention) {
      insertMention(attrs, { from, to })(state, view.dispatch);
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
export const MENTION_SECTIONS: Record<string, string> = {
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
  section?: string | CompletionSection;
  /** Keep the list up when nothing matches, for the menu's `empty`. */
  keepEmpty?: boolean;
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
  section?: string | CompletionSection;
}

/**
 * The `@` completions for days: Today and Tomorrow while nothing is typed, then the days the query
 * starts or names (`tom`, `next fri`, `dec 25`), each a date mention when picked. Written in the
 * locale `defineDateMentions({ locale })` gives.
 */
export function dateCompletions({
  section = { name: MENTION_SECTIONS.date ?? "Date", rank: -1 },
}: DateCompletionsOptions = {}): CompletionSource<MentionCompletion> {
  return (ctx) => {
    const at = mentionTrigger(ctx);
    if (!at) return null;
    const locale = mentionLocaleOf(ctx.state);
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      // Asked again as the query changes: the days are worked out from it, not filtered.
      filter: false,
      options: dateSuggestions(at.query, { locale }).flatMap(({ label, date }) => {
        const attrs = dateMention(date);
        const long = formatLongDate(date, { locale });
        return attrs
          ? [{ label, section, mention: { id: date, kind: "date", label, detail: label === long ? undefined : long }, apply: applyMention(attrs) }]
          : [];
      }),
    };
  };
}

export interface PeopleCompletionsOptions extends MentionCompletionsOptions {
  /** A person's picture in the row, instead of `MentionMenu`'s. */
  icon?: (person: Person) => ReactNode;
}

/** The `@` completions: the people matching what's typed, each a mention of them when picked. */
export function peopleCompletions(people: readonly Person[], { icon, ...options }: PeopleCompletionsOptions = {}): CompletionSource<MentionCompletion> {
  return mentionCompletions(
    people.map((person) => ({ ...personMention(person), icon: icon?.(person) })),
    options,
  );
}

/** A person's picture, or their initial on the avatar color. */
function Avatar({ item }: { item: Mentionable }) {
  return item.avatar ? (
    <img src={item.avatar} alt="" className="size-(--editor-menu-avatar-size) flex-none rounded-editor-avatar object-cover" />
  ) : (
    <span
      aria-hidden
      className="flex size-(--editor-menu-avatar-size) flex-none items-center justify-center rounded-editor-avatar bg-editor-avatar-background font-medium text-[0.7rem] text-editor-avatar-foreground"
    >
      {item.label[0]}
    </span>
  );
}

/** A row's icon: its own (an emoji, a status), else its kind's. */
function KindIcon({ item }: { item: Mentionable }) {
  if (item.icon != null) return typeof item.icon === "string" ? <span className="text-[1.05em] leading-none">{item.icon}</span> : item.icon;
  const Icon = KIND_ICONS[item.kind] ?? EditorIcons.page;
  return <Icon className="size-4" />;
}

/**
 * A row of the `@` list, by what it mentions: a person's picture, name and detail; an issue's
 * status, identifier and title; anything else's icon, label and detail.
 */
export function MentionRow({ option }: { option: Option<MentionCompletion> }) {
  const c = option.completion;
  const item = c.mention;
  if (item?.kind === "person") {
    return (
      <>
        {item.icon ?? <Avatar item={item} />}
        <MenuLabel option={option} className="truncate font-(--editor-mention-weight)" />
        {item.detail && <span className="truncate text-editor-menu-muted group-data-highlighted/item:text-editor-menu-highlight-muted">{item.detail}</span>}
        {item.badge && <MenuBadge>{item.badge}</MenuBadge>}
        <EnterHint />
      </>
    );
  }
  if (item?.identifier) {
    return (
      <>
        <span aria-hidden className="flex size-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none items-center justify-center">
          <KindIcon item={item} />
        </span>
        <span data-slot="mention-identifier" className="w-[var(--editor-menu-identifier-width,4em)] flex-none whitespace-nowrap text-editor-menu-muted">
          {item.identifier}
        </span>
        <MenuLabel option={option} className="min-w-0 flex-1 truncate" />
      </>
    );
  }
  return <MenuRow option={item ? { ...option, completion: { ...c, icon: <KindIcon item={item} />, detail: c.detail ?? item.detail } } : option} />;
}

/** A group of the `@` list: a heading, and the things under it, listed or searched for. */
export interface MentionSection {
  /** The heading: "Users", "Issues". None for a list without headings. */
  name?: string;
  /** The things to mention, filtered as you type. */
  items?: readonly Mentionable[];
  /** Or a search that finds them, for a list too long to send whole. */
  search?: MentionSearch;
}

/** `items` grouped by kind, under each kind's heading, in the order the kinds first appear. */
export function sectionsByKind(items: readonly Mentionable[]): MentionSection[] {
  const kinds = [...new Set(items.map((item) => item.kind))];
  return kinds.map((kind) => ({ name: MENTION_SECTIONS[kind] ?? kind, items: items.filter((item) => item.kind === kind) }));
}

export interface MentionMenuProps {
  /** People to mention, as before: under `group`'s heading, if given. */
  people?: Person[];
  /** A heading over `people`: "Users". */
  group?: string;
  /** Things of any kind to mention, grouped by kind under each kind's heading. */
  entities?: Mentionable[];
  /** Sections in order, each with its heading and its things, or a search for them. */
  sections?: MentionSection[];
  /** Days first, under "Date": Today and Tomorrow, then what the query names (`tom`, `next fri`, `dec 25`). */
  dates?: boolean;
  /** When nothing matches. "No results" by default. */
  empty?: ReactNode;
  className?: string;
}

/**
 * The `@` menu, on `AutocompleteMenu`'s parts: people, pages, issues, channels or anything else, under
 * their headings, and with `dates`, days first. It adds a completion source per section to the editor while it is mounted.
 * Picking a row inserts a mention of it when the editor has `defineMentions()`, and otherwise
 * writes `@Label`, linked to it when it has links.
 */
export function MentionMenu({ people, group, entities, sections, dates, empty, className }: MentionMenuProps) {
  const all = useMemo(
    () => [...(people ? [{ name: group, items: people.map(personMention) }] : []), ...(entities ? sectionsByKind(entities) : []), ...(sections ?? [])],
    [people, group, entities, sections],
  );
  useExtension(
    useMemo(
      () =>
        union(
          dates ? completionSources.of(dateCompletions()) : union(),
          ...all.map((s, rank) => {
            const options = { section: s.name ? { name: s.name, rank } : undefined, keepEmpty: true };
            return completionSources.of(s.search ? searchMentions(s.search, options) : mentionCompletions(s.items ?? [], options));
          }),
        ),
      [all, dates],
    ),
  );
  const onlyPeople = !dates && all.every((s) => s.items?.every((item) => item.kind === "person"));
  const searching = all.some((s) => s.search);
  return (
    <AutocompleteMenu.Root trigger="@" openWhenEmpty openWhilePending={searching}>
      <AutocompleteMenu.Positioner>
        <AutocompleteMenu.Popup menu="people" className={cn("max-h-[min(var(--available-height),var(--editor-menu-max-height,18rem))]", className)}>
          <AutocompleteMenu.List<MentionCompletion> aria-label={onlyPeople ? "People" : "Mentions"}>
            {(option) => (
              <AutocompleteMenu.Item>
                <MentionRow option={option} />
              </AutocompleteMenu.Item>
            )}
          </AutocompleteMenu.List>
          <AutocompleteMenu.Empty>{empty ?? (onlyPeople ? "No one matches" : "No results")}</AutocompleteMenu.Empty>
          {searching && (
            <AutocompleteMenu.Pending>
              <MenuSkeleton />
            </AutocompleteMenu.Pending>
          )}
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Positioner>
    </AutocompleteMenu.Root>
  );
}
