import { type Collaborator, collaborators } from "@editor-components/collaboration";
import { useEditorState } from "@editor-components/react";

const sameList = (a: readonly Collaborator[], b: readonly Collaborator[]) =>
  a.length === b.length && a.every((c, i) => c.id === b[i]!.id && c.name === b[i]!.name && c.color === b[i]!.color);

/**
 * Who else is in the document, for a row of avatars: `collaborators(state)` of the nearest
 * `<Editor.Root>`. It re-renders when someone arrives, leaves or changes name or color, not when a
 * cursor moves.
 */
export function useCollaborators(): readonly Collaborator[] {
  return useEditorState(collaborators, sameList);
}
