import { rangeAnchor, useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useCallback, useMemo } from "react";
import {
  acceptAllChanges,
  acceptChange,
  type Change,
  changesOf,
  currentChangeOf,
  rejectAllChanges,
  rejectChange,
  goToChange,
  selectChange,
} from "@editor-components/review";
import { reviewBaseOf } from "#internal";

/** A change, with where it is on screen. */
export interface ReviewItem extends Change {
  /** The change's box: its block, the widget showing what was removed, or its text. Null before the view mounts. */
  anchor: VirtualAnchor | null;
}

/** What `useReview` returns. */
export interface UseReview {
  /** Whether a review against an earlier document is shown (`review.show`). */
  active: boolean;
  /** The changes, suggestions and reviewed blocks alike, in document order. */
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

function anchorOf(view: EditorView, change: Change): VirtualAnchor {
  const range = rangeAnchor(view, change);
  if (change.source === "suggestion") return range;
  return {
    getBoundingClientRect: () => elementOf(view, change.id)?.getBoundingClientRect() ?? range.getBoundingClientRect(),
    contextElement: view.dom,
  };
}

const sameChanges = (a: readonly Change[], b: readonly Change[]) =>
  a.length === b.length && a.every((c, i) => c.id === b[i]?.id && c.kind === b[i]?.kind && c.from === b[i]?.from && c.to === b[i]?.to);

/**
 * The changes in the nearest `Editor.Root`, suggestions and reviewed blocks alike (`changesOf`): the
 * current one, and how to move between them and accept or reject them. Behaviour only; draw the
 * list, the counter and the buttons as you like, and anchor a popover to a change with its `anchor`.
 */
export function useReview(): UseReview {
  const view = useEditorView();
  const run = useCommand();
  const active = useEditorState((state) => reviewBaseOf(state) !== null);
  const found = useEditorState(changesOf, sameChanges);
  const currentId = useEditorState((state) => currentChangeOf(state)?.id ?? null);
  const changes = useMemo<ReviewItem[]>(() => found.map((change) => ({ ...change, anchor: view ? anchorOf(view, change) : null })), [found, view]);
  return {
    active,
    changes,
    current: changes.find((c) => c.id === currentId) ?? null,
    next: useCallback(() => void run(goToChange(1)), [run]),
    previous: useCallback(() => void run(goToChange(-1)), [run]),
    select: useCallback((id: string) => void run(selectChange(id)), [run]),
    accept: useCallback((id: string) => void run(acceptChange(id)), [run]),
    reject: useCallback((id: string) => void run(rejectChange(id)), [run]),
    acceptAll: useCallback(() => void run(acceptAllChanges), [run]),
    rejectAll: useCallback(() => void run(rejectAllChanges), [run]),
  };
}
