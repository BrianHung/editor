import type { MediaAlign, MediaWidth } from "./schema";

// What a resize handle's drag or key does to a block's size, apart from the pointer and the DOM
// that measure it: the framework's handle feeds it the frame's box and the distance moved.

/** A side a block is resized from: its width from `left` or `right`, its height from `bottom`. */
export type MediaResizeSide = "left" | "right" | "bottom";

/** A block's size as stored: its width (pixels, a share of the column, or none) and its height. */
export interface StoredSize {
  width: MediaWidth;
  height: number | null;
}

/** What a resize starts from: the block's stored size and how it sits, and the limits it keeps to. */
export interface MediaResizeFrom extends StoredSize {
  align: MediaAlign;
  /** As wide as the column without a width of its own (a player), so reaching the column stores none. */
  fill: boolean;
  minWidth: number;
  minHeight: number;
}

/**
 * The size a handle on `side` moved by `dx`, `dy` gives, from the frame's `box` as the move started
 * and the `column` it sits in: a centred block grows on both sides, so twice as fast; the width stays
 * within the column and the limits.
 */
export function resizedSize(
  side: MediaResizeSide,
  from: MediaResizeFrom,
  box: { width: number; height: number },
  column: number,
  dx: number,
  dy: number,
): StoredSize {
  if (side === "bottom") return { width: from.width, height: Math.round(Math.max(from.minHeight, box.height + dy)) };
  const pace = (from.align === "center" ? 2 : 1) * (side === "left" ? -1 : 1);
  const w = Math.round(Math.min(column, Math.max(from.minWidth, box.width + dx * pace)));
  return { width: from.fill && w >= column ? null : w, height: from.height };
}

/**
 * The attributes that store `next`, or null when it is the size the block has: a width of its own
 * puts a block that reached past the column back in it.
 */
export function resizeAttrs(side: MediaResizeSide, next: StoredSize, current: StoredSize): Record<string, unknown> | null {
  if (side === "bottom") return next.height === current.height ? null : { height: next.height };
  return next.width === current.width ? null : { width: next.width, layout: null };
}

/** How far a key moves a handle on `side`, in pixels (Shift for a bigger step), or null for a key that doesn't. */
export function resizeKeyStep(side: MediaResizeSide, key: string, shift: boolean): number | null {
  const keys: Readonly<Record<string, number>> = side === "bottom" ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
  const direction = keys[key];
  return direction ? (shift ? 50 : 10) * direction : null;
}
