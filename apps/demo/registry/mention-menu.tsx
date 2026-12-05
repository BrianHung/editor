"use client";

import type { Editor as EditorInstance } from "@editor-components/core";
import { SuggestionMenu } from "editor-components";
import { cn } from "@/lib/utils";

export interface Person {
  id: string;
  name: string;
  /** A picture's URL; their initial is shown without one. */
  avatar?: string;
  /** What shows after the name: "Designer", "online". */
  detail?: string;
}

const insert = (person: Person, editor: EditorInstance) =>
  editor.exec((state, dispatch) => {
    const link = state.schema.marks.link;
    const name = `@${person.name}`;
    const tr = state.tr.insertText(`${name} `);
    if (link) tr.addMark(state.selection.from, state.selection.from + name.length, link.create({ href: `#person:${person.id}` }));
    dispatch?.(tr.removeStoredMark(link ?? state.schema.marks.strong!));
    return true;
  });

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
  onSelect?: (person: Person, editor: EditorInstance) => void;
  className?: string;
}) {
  return (
    <SuggestionMenu.Root kind="mention" items={people} itemToString={(p: Person) => p.name} onSelect={onSelect}>
      <SuggestionMenu.Popup
        className={cn(
          "z-50 flex max-h-[min(var(--available-height),18rem)] w-(--menu-width,18rem) flex-col overflow-y-auto overscroll-contain p-(--menu-padding,0.25rem)",
          "rounded-(--menu-radius,0.5rem) border-(--menu-border,var(--color-border)) border bg-(--menu-bg,var(--color-popover)) text-(--menu-text,var(--color-popover-foreground)) shadow-(--menu-shadow,var(--shadow-lg))",
          className,
        )}
      >
        {(results: Person[]) => (
          <>
            {results.map((person) => (
              <SuggestionMenu.Item
                key={person.id}
                item={person}
                className="group flex cursor-default select-none items-center gap-2 rounded-(--menu-item-radius,0.375rem) px-2 py-1 text-(length:--menu-text-size,0.875rem) data-highlighted:bg-(--menu-highlight,var(--color-accent)) data-highlighted:text-(--menu-highlight-text,inherit)"
              >
                {person.avatar ? (
                  <img src={person.avatar} alt="" className="size-5 flex-none rounded-(--avatar-radius,0.25rem) object-cover" />
                ) : (
                  <span
                    aria-hidden
                    className="flex size-5 flex-none items-center justify-center rounded-(--avatar-radius,0.25rem) bg-(--avatar-bg,var(--color-muted)) font-medium text-(--avatar-text,var(--color-foreground)) text-[0.7rem]"
                  >
                    {person.name[0]}
                  </span>
                )}
                <span className="truncate font-(--mention-weight,500)">{person.name}</span>
                {person.detail && (
                  <span className="truncate text-(--menu-muted,var(--color-muted-foreground)) group-data-highlighted:text-inherit group-data-highlighted:opacity-80">
                    {person.detail}
                  </span>
                )}
              </SuggestionMenu.Item>
            ))}
            <SuggestionMenu.Empty className="px-2 py-1.5 text-(--menu-muted,var(--color-muted-foreground)) text-sm">No one matches</SuggestionMenu.Empty>
          </>
        )}
      </SuggestionMenu.Popup>
    </SuggestionMenu.Root>
  );
}
