import type { Extension } from "@editor-components/core";
import { useEffect } from "react";
import { useEditorContext } from "../context";

/**
 * Add an extension for as long as the component is mounted: a menu brings its own keys and
 * plugins, and takes them away when it goes. Pass a stable extension (made outside the component,
 * or memoized); a new one each render would be added and removed every time.
 */
export function useExtension(extension: Extension | null | undefined): void {
  const { editor } = useEditorContext("useExtension");
  useEffect(() => (extension ? editor.use(extension) : undefined), [editor, extension]);
}
