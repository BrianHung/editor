import { type Collaborator, collaborationCursors } from "@editor-components/collaboration";
import { useEditorState } from "@editor-components/react";
import { samePeople } from "#internal";
import { editorError } from "@editor-components/core";

const sameList = (a: readonly Collaborator[] | null, b: readonly Collaborator[] | null) => a === b || (!!a && !!b && samePeople(a, b));

/**
 * Who else is in the document, for a row of avatars: `collaborationCursors.collaboratorsOf(state)` of the nearest
 * `<Editor.Root>`. It re-renders when someone arrives, leaves or changes name or color, not when a
 * cursor moves.
 */
export function useCollaborators(): readonly Collaborator[] {
  const list = useEditorState(collaborationCursors.collaboratorsOf, sameList);
  if (!list)
    throw editorError(
      "collaboration/missing-cursors",
      "useCollaborators needs collaborationCursors(), or a binding's cursors (yjsSync.cursors), in the editor's extension.",
    );
  return list;
}
