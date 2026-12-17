import { completionSources } from "@editor-components/autocomplete";
import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor, useExtension } from "@editor-components/react";
import { useMemo } from "react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import { MenuLabel } from "@/components/ui/autocomplete-row";
import { type MentionCompletion, type Mentionable, mentionCompletions } from "@/components/ui/mention-menu";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "ada@example.com", badge: "Owner" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "grace@example.com" },
  { id: "alan", kind: "person", label: "Alan Turing", detail: "alan@example.com", badge: "Guest" },
];

function PeopleMenu() {
  useExtension(useMemo(() => completionSources.of(mentionCompletions(people)), []));
  return (
    <AutocompleteMenu<MentionCompletion> aria-label="People" trigger="@" menu="people">
      {(option) => {
        const person = option.completion.mention;
        return (
          <>
            <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-full bg-violet-600 font-medium text-white text-xs">
              {person?.label[0]}
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <MenuLabel option={option} className="truncate" />
              <span className="truncate text-editor-menu-muted text-xs">{person?.detail}</span>
            </span>
            {person?.badge && <span className="ml-auto rounded-sm border px-1 text-[11px] text-editor-menu-muted">{person.badge}</span>}
          </>
        );
      }}
    </AutocompleteMenu>
  );
}

export function MentionMenuOwnRows() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Type @ for rows the app draws: an initial, a name over an email, and a role.</p><p></p>">
      <Editor.Content aria-label="Mentions with rows of the app's own" className="min-h-24 w-full max-w-xl" />
      <PeopleMenu />
    </Editor.Root>
  );
}
