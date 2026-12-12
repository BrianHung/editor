import { type Collaborator, collaboratorsOf } from "@editor-components/collaboration";
import { useEditorState } from "@editor-components/react";

const sameList = (a: readonly Collaborator[] | null, b: readonly Collaborator[] | null) =>
  a === b || (!!a && !!b && a.length === b.length && a.every((c, i) => c.id === b[i]?.id && c.name === b[i]?.name && c.color === b[i]?.color));

/**
 * Who else is in the document, for a row of avatars: `collaboratorsOf(state)` of the nearest
 * `<Editor.Root>`. It re-renders when someone arrives, leaves or changes name or color, not when a
 * cursor moves.
 */
export function useCollaborators(): readonly Collaborator[] {
  const list = useEditorState(collaboratorsOf, sameList);
  if (!list) throw new Error("useCollaborators needs defineCollaborationCursors(), or a binding's cursors (defineYjsCursors), in the editor's extension.");
  return list;
}
