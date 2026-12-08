import { useSyncExternalStore } from "react";
import { hasKatex, loadKatex, subscribeKatex } from "./render";

/** Whether KaTeX is here; starts loading it when it isn't. */
export function useKatex(): boolean {
  const ready = useSyncExternalStore(subscribeKatex, hasKatex, () => false);
  if (!ready) loadKatex().catch(() => {});
  return ready;
}
