import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { MentionMenu, type Person } from "@/components/ui/mention-menu";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());

const team: Person[] = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
];
const newcomer: Person = { id: "katherine", name: "Katherine Johnson", detail: "Research" };

export function MentionMenuAppPeople() {
  const [people, setPeople] = useState(team);
  const joined = people.includes(newcomer);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <button type="button" className="self-start rounded-md border px-3 py-1 text-sm" onClick={() => setPeople(joined ? team : [...team, newcomer])}>
        {joined ? "Remove Katherine" : "Add Katherine to the team"}
      </button>
      <Editor.Root extension={extension} defaultContent="<p>Type @ to see who is on the team.</p><p></p>">
        <Editor.Content aria-label="Mentions of the app's people" className="min-h-24 w-full" />
        <MentionMenu people={people} group="Team" />
      </Editor.Root>
    </div>
  );
}
