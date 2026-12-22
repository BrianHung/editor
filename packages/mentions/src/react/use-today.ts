import { dateMentions } from "@editor-components/mentions/dates";
import { useSyncExternalStore } from "react";

/**
 * Today, one store for every component that reads it: one timer to the next local midnight, and one
 * listener for the page showing again after sleeping through one, however many dates are drawn.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

const changed = () => {
  for (const listener of listeners) listener();
};

function schedule() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(() => {
    changed();
    schedule();
  }, midnight.getTime() - now.getTime());
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    schedule();
    // One clock for every editor on the page, so the page's document: an editor in an iframe shares the top page's day.
    document.addEventListener("visibilitychange", changed);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}

/** The same string while the day is the same, so React sees no change until it isn't. */
const today = () => dateMentions.toISO(new Date());

/**
 * The server, and the page as it hydrates, don't know the reader's day: the server's time zone may
 * be another. Null there, so what they draw matches, and the reader's day comes in the render after.
 */
const unknown = () => null;

/** Today, as ISO 8601, re-rendering the component when the day changes; null while the page is drawn on the server or hydrates. */
export function useToday(): string | null {
  return useSyncExternalStore(subscribe, today, unknown);
}
