"use client";

import { insertMention } from "@editor-components/mentions";
import { SuggestionMenu, useSuggestionMenu } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { EnterHint, Match, SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";
import { cn } from "@/lib/utils";

export interface Person {
  id: string;
  name: string;
  /** A picture's URL; their initial is shown without one. */
  avatar?: string;
  /** What shows after the name: "Designer", "online". */
  detail?: string;
}

const insert = (person: Person, view: EditorView) => {
  const { state } = view;
  if (state.schema.nodes.mention) {
    insertMention({ id: person.id, kind: "person", label: person.name })(state, view.dispatch);
    return;
  }
  const link = state.schema.marks.link;
  const name = `@${person.name}`;
  const tr = state.tr.insertText(`${name} `);
  if (link) tr.addMark(state.selection.from, state.selection.from + name.length, link.create({ href: `#person:${person.id}` })).removeStoredMark(link);
  view.dispatch(tr);
};

/**
 * The `@` menu of people. Needs `defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] })`.
 * Picking someone inserts a mention of them when the editor has `defineMentions()`, and otherwise
 * writes `@Name`, linked to them when it has links. Replace `onSelect` to do something else.
 */
export function MentionMenu({
  people,
  heading,
  onSelect = insert,
  className,
}: {
  people: Person[];
  /** A label over the list ("People"), where the product shows one. */
  heading?: string;
  onSelect?: (person: Person, view: EditorView) => void;
  className?: string;
}) {
  const menu = useSuggestionMenu({ kind: "mention", items: people, itemToString: (p: Person) => p.name, onSelect });
  return (
    <SuggestionPopover
      menu={menu}
      aria-label="People"
      className={cn("max-h-[min(var(--available-height),18rem)] w-[min(var(--editor-menu-people-width),var(--available-width))]", className)}
    >
      {(results: Person[]) => {
        const items = results.map((person) => (
          <SuggestionMenu.Item
            key={person.id}
            item={person}
            textValue={person.detail ? `${person.name}, ${person.detail}` : person.name}
            className={suggestionItem}
          >
            {person.avatar ? (
              <img src={person.avatar} alt="" className="size-(--editor-menu-avatar-size) flex-none rounded-editor-avatar object-cover" />
            ) : (
              <span
                aria-hidden
                className="flex size-(--editor-menu-avatar-size) flex-none items-center justify-center rounded-editor-avatar bg-editor-avatar-background font-medium text-[0.7rem] text-editor-avatar-foreground"
              >
                {person.name[0]}
              </span>
            )}
            <span className="truncate font-(--editor-mention-weight)">
              <Match text={person.name} query={menu.query} />
            </span>
            {person.detail && (
              <span className="truncate text-editor-menu-muted group-data-highlighted/item:text-(--editor-menu-highlight-muted)">{person.detail}</span>
            )}
            <EnterHint />
          </SuggestionMenu.Item>
        ));
        return (
          <>
            {heading ? (
              <SuggestionMenu.Group id={heading}>
                <SuggestionMenu.GroupLabel className="px-(--editor-menu-item-padding-x) pt-1.5 pb-1 font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-editor-menu-muted">
                  {heading}
                </SuggestionMenu.GroupLabel>
                {items}
              </SuggestionMenu.Group>
            ) : (
              items
            )}
            <SuggestionMenu.Empty className="px-(--editor-menu-item-padding-x) py-1.5 text-editor-menu-muted text-sm">No one matches</SuggestionMenu.Empty>
          </>
        );
      }}
    </SuggestionPopover>
  );
}
