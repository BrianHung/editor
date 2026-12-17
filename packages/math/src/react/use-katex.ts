import { useEditorView } from "@editor-components/react";
import { useEffect, useSyncExternalStore } from "react";
import { hasKatex, loadKatex, subscribeKatex } from "./render";

/**
 * Whether KaTeX is here, with its faces in the editor's document; starts loading them once drawn,
 * when they aren't. Without a view (`Editor.Static`, a sent message) that is the page's document.
 */
export function useKatex(): boolean {
  const view = useEditorView();
  const ownerDocument = view?.dom.ownerDocument ?? globalThis.document ?? null;
  const ready = useSyncExternalStore(
    subscribeKatex,
    () => !!ownerDocument && hasKatex(ownerDocument),
    () => false,
  );
  useEffect(() => {
    if (!ready && ownerDocument) loadKatex(ownerDocument).catch(() => {});
  }, [ready, ownerDocument]);
  return ready;
}
