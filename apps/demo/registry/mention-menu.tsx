"use client";

import { SuggestionMenu } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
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
  const link = state.schema.marks.link;
  const name = `@${person.name}`;
  const tr = state.tr.insertText(`${name} `);
  if (link) tr.addMark(state.selection.from, state.selection.from + name.length, link.create({ href: `#person:${person.id}` })).removeStoredMark(link);
  view.dispatch(tr);
};

/**
 * The `@` menu, as Slack has it. Needs `defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] })`.
 * Picking someone writes `@Name`, linked to them when the editor has links. Replace `onSelect` to
 * insert your own mention node.
 */
export function MentionMenu({
  people,
  onSelect = insert,
  className,
}: {
  people: Person[];
  onSelect?: (person: Person, view: EditorView) => void;
  className?: string;
}) {
  return (
    <SuggestionMenu.Root kind="mention" items={people} itemToString={(p: Person) => p.name} onSelect={onSelect}>
      <SuggestionMenu.Popup
        className={cn(
          "z-50 flex max-h-[min(var(--available-height),18rem)] w-(--editor-menu-width) flex-col overflow-y-auto overscroll-contain p-(--editor-menu-padding)",
          "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
          className,
        )}
      >
        {(results: Person[]) => (
          <>
            {results.map((person) => (
              <SuggestionMenu.Item
                key={person.id}
                item={person}
                className="group flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
              >
                {person.avatar ? (
                  <img src={person.avatar} alt="" className="size-5 flex-none rounded-editor-avatar object-cover" />
                ) : (
                  <span
                    aria-hidden
                    className="flex size-5 flex-none items-center justify-center rounded-editor-avatar bg-editor-avatar-background font-medium text-[0.7rem] text-editor-avatar-foreground"
                  >
                    {person.name[0]}
                  </span>
                )}
                <span className="truncate font-(--editor-mention-weight)">{person.name}</span>
                {person.detail && (
                  <span className="truncate text-editor-menu-muted group-data-highlighted:text-inherit group-data-highlighted:opacity-80">{person.detail}</span>
                )}
              </SuggestionMenu.Item>
            ))}
            <SuggestionMenu.Empty className="px-2 py-1.5 text-editor-menu-muted text-sm">No one matches</SuggestionMenu.Empty>
          </>
        )}
      </SuggestionMenu.Popup>
    </SuggestionMenu.Root>
  );
}
