import { useEditorView } from "@editor-components/react";
import { useSyncExternalStore } from "react";
import { hasKatex, loadKatex, subscribeKatex } from "./render";

/** Whether KaTeX is here; starts loading it, with its faces in the editor's document, when it isn't. */
export function useKatex(): boolean {
  const ready = useSyncExternalStore(subscribeKatex, hasKatex, () => false);
  const view = useEditorView();
  if (!ready && view) loadKatex(view.dom.ownerDocument).catch(() => {});
  return ready;
}
