import { useEditorStateSelector } from "@handlewithcare/react-prosemirror";
import { useContext } from "react";
import { EditorContext } from "./context";

// Whether a part is inside a react-prosemirror `<ProseMirror>`, asked here and nowhere else.
// react-prosemirror 4 exports neither its contexts nor a hook that answers outside one (its selector
// hook throws there): docs/upstream/react-prosemirror-editor-context.md asks for one, and
// test/rpm.test.tsx holds this to the release installed. Under `Editor.Root` the Root's own context
// answers.

/** Whether a `<ProseMirror>` is above the component, as it is for the component's whole life. */
export function useInProseMirror(): boolean {
  const root = useContext(EditorContext);
  if (root) return true;
  let read = false;
  try {
    // biome-ignore lint/correctness/useHookAtTopLevel: whether a Root is above is fixed for the component's life.
    useEditorStateSelector(() => (read = true));
  } catch (error) {
    // Its store is null outside a `<ProseMirror>`, so it throws before it reads a state.
    if (read) throw error;
    return false;
  }
  return true;
}
