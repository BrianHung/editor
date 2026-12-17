import { type Collaborator, collaboratorsOf } from "@editor-components/collaboration";
import { useEditorState } from "@editor-components/react";
import { samePeople } from "#internal";
import { editorError } from "@editor-components/core/internal";

const sameList = (a: readonly Collaborator[] | null, b: readonly Collaborator[] | null) => a === b || (!!a && !!b && samePeople(a, b));

/**
 * Who else is in the document, for a row of avatars: `collaboratorsOf(state)` of the nearest
 * `<Editor.Root>`. It re-renders when someone arrives, leaves or changes name or color, not when a
 * cursor moves.
 */
export function useCollaborators(): readonly Collaborator[] {
  const list = useEditorState(collaboratorsOf, sameList);
  if (!list)
    throw editorError(
      "collaboration/missing-cursors",
      "useCollaborators needs defineCollaborationCursors(), or a binding's cursors (defineYjsCursors), in the editor's extension.",
    );
  return list;
}
