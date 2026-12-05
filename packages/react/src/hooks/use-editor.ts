import { type Editor, type EditorOptions, type ExtensionTyping, createEditor } from "@editor-components/core";
import { useState } from "react";

/**
 * An editor from its extensions, made once for the component's life: pass it to `<Editor.Root>`.
 * Define the extension outside the component (or memoize it); a new one later is ignored.
 */
export function useEditor<T extends ExtensionTyping>(options: EditorOptions<T>): Editor<T> {
  const [editor] = useState(() => createEditor(options));
  return editor;
}
