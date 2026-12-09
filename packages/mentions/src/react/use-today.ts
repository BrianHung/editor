import { toISODate } from "@editor-components/mentions";
import { useSyncExternalStore } from "react";

/** Calls `onChange` at each local midnight, and when the page shows again after sleeping through one. */
function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, midnight.getTime() - now.getTime());
  };
  schedule();
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

const today = () => toISODate(new Date());

/** Today, as ISO 8601, re-rendering the component when the day changes. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, today, today);
}
