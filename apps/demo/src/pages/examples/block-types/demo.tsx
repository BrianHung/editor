import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import { currentChoice, useBlockChoices } from "@/components/ui/block-types";

const extension = defineBasicExtension();

/** Turn into, drawn from the editor's block types: each row's icon and label, the current one pressed. */
function TurnInto() {
  const view = useEditorView();
  const choices = useBlockChoices();
  const current = useEditorState((state) => currentChoice(state, choices)?.type.id);
  return (
    <div role="toolbar" aria-label="Turn into" className="flex max-w-xl flex-wrap gap-1">
      {choices.map(({ type, label, icon: Icon }) => (
        <button
          key={type.id}
          type="button"
          aria-pressed={current === type.id}
          disabled={!type.turnInto}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => view && type.turnInto?.(view.state, view.dispatch, view)}
          className="flex items-center gap-1.5 rounded-editor-menu-item border border-editor-menu-border px-2 py-1 text-editor-menu-foreground text-sm aria-pressed:bg-editor-menu-highlight disabled:opacity-50"
        >
          {Icon && <Icon className="size-4 text-editor-menu-icon-foreground" />}
          {label}
        </button>
      ))}
    </div>
  );
}

export function BlockTypesDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Put the cursor in this block, then pick a type above to turn it into that.</p>">
      <div className="flex w-full max-w-xl flex-col gap-4">
        <TurnInto />
        <Editor.Content aria-label="Block types demo" />
      </div>
    </Editor.Root>
  );
}
