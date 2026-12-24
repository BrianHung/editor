import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { type BlockType, blockTypesOf } from "@editor-components/extensions/block-types";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor, useEditorState } from "@editor-components/react";
import { useCallback, useState } from "react";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, placeholder({ text: "Type '/' for blocks" }));

/** A checkbox per group of block types the editor has; the menu offers the checked ones. */
function GroupPicker({ hidden, onToggle }: { hidden: Set<string>; onToggle: (group: string) => void }) {
  const groups = useEditorState((state) => [...new Set(blockTypesOf(state).map((type) => type.group))].join());
  return (
    <fieldset className="flex flex-wrap gap-3 text-sm">
      <legend className="sr-only">Block groups to offer</legend>
      {groups.split(",").map((group) => (
        <label key={group} className="flex items-center gap-1.5">
          <input type="checkbox" checked={!hidden.has(group)} onChange={() => onToggle(group)} />
          {group}
        </label>
      ))}
    </fieldset>
  );
}

export function SlashMenuControlled() {
  const [hidden, setHidden] = useState(() => new Set(["list"]));
  const toggle = (group: string) =>
    setHidden((was) => {
      const next = new Set(was);
      if (!next.delete(group)) next.add(group);
      return next;
    });
  // The menu adds its completion source again whenever `filter` changes, so it changes only with `hidden`.
  const filter = useCallback((type: BlockType) => !hidden.has(type.group), [hidden]);
  return (
    <Editor.Root extension={extension} defaultContent="<p>Uncheck a group, then type / below.</p><p></p>">
      <div className="flex w-full max-w-xl flex-col gap-4">
        <GroupPicker hidden={hidden} onToggle={toggle} />
        <Editor.Content aria-label="Slash menu with the app's filter" className="min-h-24" />
      </div>
      <SlashMenu filter={filter} />
    </Editor.Root>
  );
}
