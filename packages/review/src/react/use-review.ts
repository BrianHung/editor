import { rangeAnchor, useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useCallback, useMemo } from "react";
import { acceptAllChanges, acceptChange, type ReviewChange, rejectAllChanges, rejectChange, reviewOf, selectChange } from "@editor-components/review";

/** A change, with where it is on screen. */
export interface ReviewItem extends ReviewChange {
  /** The change's box: its block, or the widget showing what was removed. Null before the view mounts. */
  anchor: VirtualAnchor | null;
}

/** What `useReview` returns. */
export interface UseReview {
  /** Whether a review is shown. */
  active: boolean;
  /** The changes, in document order. */
  changes: readonly ReviewItem[];
  /** The change last moved to, or the one the cursor is in. */
  current: ReviewItem | null;
  /** Move to the next change, or the previous one, wrapping around. */
  next: () => void;
  previous: () => void;
  /** Move to a change. */
  select: (id: string) => void;
  accept: (id: string) => void;
  reject: (id: string) => void;
  acceptAll: () => void;
  rejectAll: () => void;
}

function elementOf(view: EditorView, id: string): Element | null {
  for (const el of view.dom.querySelectorAll("[data-review-id]")) if (el.getAttribute("data-review-id") === id) return el;
  return null;
}

function anchorOf(view: EditorView, change: ReviewChange): VirtualAnchor {
  const range = rangeAnchor(view, change.after);
  return {
    getBoundingClientRect: () => elementOf(view, change.id)?.getBoundingClientRect() ?? range.getBoundingClientRect(),
    contextElement: view.dom,
  };
}

/**
 * The review in the nearest `Editor.Root`: its changes, the current one, and how to move between
 * them and accept or reject them. Behaviour only; draw the list, the counter and the buttons as you
 * like, and anchor a popover to a change with its `anchor`.
 */
export function useReview(): UseReview {
  const view = useEditorView();
  const run = useCommand();
  const review = useEditorState(reviewOf);
  const changes = useMemo<ReviewItem[]>(
    () => (review?.changes ?? []).map((change) => ({ ...change, anchor: view ? anchorOf(view, change) : null })),
    [review, view],
  );
  return {
    active: review !== null,
    changes,
    current: changes.find((c) => c.id === review?.current) ?? null,
    next: useCallback(() => void run(selectChange(1)), [run]),
    previous: useCallback(() => void run(selectChange(-1)), [run]),
    select: useCallback((id: string) => void run(selectChange(id)), [run]),
    accept: useCallback((id: string) => void run(acceptChange(id)), [run]),
    reject: useCallback((id: string) => void run(rejectChange(id)), [run]),
    acceptAll: useCallback(() => void run(acceptAllChanges()), [run]),
    rejectAll: useCallback(() => void run(rejectAllChanges()), [run]),
  };
}
