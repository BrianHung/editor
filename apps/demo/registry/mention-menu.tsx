"use client";

import { type CompletionContext, type CompletionSection, type CompletionSource, completionSources, type Option } from "@editor-components/autocomplete";
import { type MentionAttrs, insertMention } from "@editor-components/mentions";
import { useExtension } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo } from "react";
import { AutocompleteMenu, EnterHint, type MenuCompletion, MenuLabel } from "@/components/ui/autocomplete-menu";
import { cn } from "@/lib/utils";

export interface Person {
  id: string;
  name: string;
  /** A picture's URL; their initial is shown without one. */
  avatar?: string;
  /** What shows after the name: "Designer", "online". */
  detail?: string;
}

/** A person as a row of the `@` list. */
export interface PersonCompletion extends MenuCompletion {
  person?: Person;
}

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

export interface PeopleCompletionsOptions {
  /** A heading over the people: "People", "Users". */
  section?: string | CompletionSection;
  /** A person's picture in the row, instead of `MentionMenu`'s. */
  icon?: (person: Person) => ReactNode;
  /** Keep the list up when no one matches, for the menu's `empty`. */
  keepEmpty?: boolean;
}

/** The `@` completions: the people matching what's typed, each a mention of them when picked. */
export function peopleCompletions(people: readonly Person[], { section, icon, keepEmpty }: PeopleCompletionsOptions = {}): CompletionSource<PersonCompletion> {
  return (ctx) => {
    const at = mentionTrigger(ctx);
    if (!at) return null;
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      validFor: /^[\w ]*$/,
      keepEmpty,
      options: people.map((person) => ({
        label: person.name,
        person,
        section,
        icon: icon?.(person),
        apply: applyMention({ id: person.id, kind: "person", label: person.name }),
      })),
    };
  };
}

/** A person's row: their picture or initial, name, what they do, and Enter where a style shows it. */
function PersonRow({ option }: { option: Option<PersonCompletion> }) {
  const { person } = option.completion;
  return (
    <>
      {person?.avatar ? (
        <img src={person.avatar} alt="" className="size-(--editor-menu-avatar-size) flex-none rounded-editor-avatar object-cover" />
      ) : (
        <span
          aria-hidden
          className="flex size-(--editor-menu-avatar-size) flex-none items-center justify-center rounded-editor-avatar bg-editor-avatar-background font-medium text-[0.7rem] text-editor-avatar-foreground"
        >
          {option.completion.label[0]}
        </span>
      )}
      <MenuLabel option={option} className="truncate font-(--editor-mention-weight)" />
      {person?.detail && (
        <span className="truncate text-editor-menu-muted group-data-highlighted/item:text-(--editor-menu-highlight-muted)">{person.detail}</span>
      )}
      <EnterHint />
    </>
  );
}

/**
 * The `@` menu of people, on `AutocompleteMenu`: it adds `peopleCompletions(people)` to the editor
 * while it is mounted. Picking someone inserts a mention of them when the editor has
 * `defineMentions()`, and otherwise writes `@Name`, linked to them when it has links.
 */
export function MentionMenu({
  people,
  group,
  className,
}: {
  people: Person[];
  /** A heading over the people: "Users". */
  group?: string;
  className?: string;
}) {
  useExtension(useMemo(() => completionSources.of(peopleCompletions(people, { section: group, keepEmpty: true })), [people, group]));
  return (
    <AutocompleteMenu<PersonCompletion>
      aria-label="People"
      trigger="@"
      menu="people"
      empty="No one matches"
      className={cn("max-h-[min(var(--available-height),18rem)] w-[min(var(--editor-menu-people-width),var(--available-width))]", className)}
    >
      {(option) => <PersonRow option={option} />}
    </AutocompleteMenu>
  );
}
