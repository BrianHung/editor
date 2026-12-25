import type { EditorView } from "prosemirror-view";
import { isDOMElement, isDOMNode } from "./dom";
import { requestMeasure } from "./view";

/** Where the pointer is, and the element it is over. */
export interface PointerPoint {
  x: number;
  y: number;
  target: Element | null;
}

/** What `PointerHover` follows, and how. */
export interface PointerHoverSpec<T> {
  /**
   * What is under the pointer at `point`, or null for nothing; `point` is null once the pointer has
   * left the window, or a key was pressed with `keys: "forget"`. Read in the view's measure, so it
   * may read the layout. Undefined leaves the value as it is (while a menu of it is open, say).
   */
  find: (view: EditorView, point: PointerPoint | null) => T | null | undefined;
  /** Whether two values are the same, so a pointer moving within one changes nothing. Default `Object.is`. */
  equal?: ((a: T, b: T) => boolean) | undefined;
  /** Which moves it follows: over the editor's element alone (`"editor"`), the default, or anywhere in the window. */
  over?: "editor" | "window" | undefined;
  /** While a button is held, follow the pointer (`"follow"`, the default) or leave the value where it is (`"pause"`). */
  pressed?: "follow" | "pause" | undefined;
  /** A key in the editor `"forget"`s the pointer until it moves again, or `"keep"`s it (the default). */
  keys?: "forget" | "keep" | undefined;
  /** A finger, which hovers nothing, shows what it tapped, where the tap ends. Default false. */
  taps?: boolean | undefined;
  /** How long, in milliseconds, the value stays once the pointer has left it, on its way to a toolbar over it (`hold`). Default 0. */
  grace?: number | undefined;
}

/**
 * What is under the pointer in an editor, followed as it moves, the page scrolls and keys are
 * pressed: the block beside a handle, the media block under a toolbar, the table under its controls.
 * It is the pointer's, not the document's, so it lives outside the state, and a framework reads it as
 * a store (`get`, `subscribe`; React's `useSyncExternalStore`). Only a pointer that hovers moves it:
 * neither a finger (save a tap, with `taps`) nor a device whose primary pointer can't hover.
 */
export class PointerHover<T> {
  private value: T | null = null;
  private readonly listeners = new Set<() => void>();
  private point: PointerPoint | null = null;
  private touch = false;
  private foundByTouch = false;
  private pressed = false;
  private held = false;
  private leaving: ReturnType<typeof setTimeout> | undefined;
  private readonly win: Window & typeof globalThis;
  private readonly canHover: MediaQueryList | undefined;

  constructor(
    private readonly view: EditorView,
    private readonly spec: PointerHoverSpec<T>,
  ) {
    this.win = view.dom.ownerDocument.defaultView ?? globalThis.window;
    this.canHover = this.win.matchMedia?.("(hover: hover)");
    this.win.addEventListener("pointerdown", this.down, true);
    this.win.addEventListener("pointerup", this.up, true);
    // Over the editor, on its element, so an editor outside the page's tree follows them too.
    if (spec.over === "window") this.win.addEventListener("pointermove", this.move, { capture: true, passive: true });
    else view.dom.addEventListener("pointermove", this.move, { capture: true, passive: true });
    this.win.addEventListener("pointerout", this.out, true);
    this.win.addEventListener("scroll", this.scrolled, { capture: true, passive: true });
    view.dom.addEventListener("keydown", this.key);
  }

  /** What is under the pointer, or null. */
  get = (): T | null => this.value;

  /**
   * Whether the value was found by a finger's tap, not a hovering pointer: where a finger is, a part
   * over the text covers what it would tap next, so a look puts it beside or above the text instead.
   */
  get byTouch(): boolean {
    return this.value !== null && this.foundByTouch;
  }

  /** Hear each change of the value; returns what stops it. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Set the value, as the pointer would: to follow the document through an edit, or to drop it. */
  set(value: T | null) {
    clearTimeout(this.leaving);
    this.leaving = undefined;
    const { value: was } = this;
    if (was === value || (was !== null && value !== null && this.spec.equal?.(was, value))) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }

  /**
   * Keep the value while the pointer is on something of its own outside it (a toolbar over a block),
   * and once it leaves that, let the value go after the grace, as it would leaving the block.
   */
  hold(on: boolean) {
    this.held = on;
    if (on) {
      clearTimeout(this.leaving);
      this.leaving = undefined;
    } else this.measure();
  }

  /** Find what is under the pointer again, where it is: after the document changed under it. `now` does it at once, not in the view's next measure. */
  refresh({ now = false }: { now?: boolean } = {}) {
    if (!now) return this.measure();
    if (!this.view.isDestroyed) this.apply(this.spec.find(this.view, this.point));
  }

  destroy() {
    clearTimeout(this.leaving);
    this.listeners.clear();
    this.win.removeEventListener("pointerdown", this.down, true);
    this.win.removeEventListener("pointerup", this.up, true);
    this.win.removeEventListener("pointermove", this.move, { capture: true });
    this.view.dom.removeEventListener("pointermove", this.move, { capture: true });
    this.win.removeEventListener("pointerout", this.out, true);
    this.win.removeEventListener("scroll", this.scrolled, { capture: true });
    this.view.dom.removeEventListener("keydown", this.key);
  }

  private hovers() {
    return !this.touch && (this.canHover?.matches ?? true);
  }

  /** Whether the editor follows an event there: anywhere, or over its element. */
  private follows(target: EventTarget | null) {
    return this.spec.over === "window" || (isDOMNode(target) && this.view.dom.contains(target));
  }

  private at(e: PointerEvent): PointerPoint {
    return { x: e.clientX, y: e.clientY, target: isDOMElement(e.target) ? e.target : null };
  }

  private measure() {
    requestMeasure(this.view, {
      key: this,
      read: (view) => (this.pressed && this.spec.pressed === "pause" ? undefined : this.spec.find(view, this.point)),
      write: (found) => {
        const changed = found !== undefined && found !== null && found === this.value && this.foundByTouch !== this.touch;
        if (found !== undefined) this.foundByTouch = this.touch;
        this.apply(found);
        // The same value, found another way: readers of `byTouch` hear it.
        if (changed) for (const listener of this.listeners) listener();
      },
    });
  }

  private apply(found: T | null | undefined) {
    if (found === undefined) return;
    if (found !== null || this.value === null) return this.set(found);
    // Leaving: kept while held, and for the grace.
    const grace = this.spec.grace ?? 0;
    if (this.held || this.leaving !== undefined) return;
    if (!grace) return this.set(null);
    this.leaving = setTimeout(() => {
      this.leaving = undefined;
      if (!this.held) this.set(null);
    }, grace);
  }

  private down = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
    this.pressed = true;
    if (this.spec.pressed === "pause") this.point = null;
  };

  private up = (e: PointerEvent) => {
    this.pressed = false;
    if ((this.touch ? this.spec.taps : this.hovers()) && this.follows(e.target)) {
      this.point = this.at(e);
      this.measure();
    }
  };

  private move = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
    if (!this.hovers() || !this.follows(e.target)) return;
    if (e.buttons && this.spec.pressed === "pause") {
      this.point = null;
      return;
    }
    if (!e.buttons) this.pressed = false;
    this.point = this.at(e);
    this.measure();
  };

  // The pointer left the window: nothing is under it.
  private out = (e: PointerEvent) => {
    if (e.relatedTarget || this.touch) return;
    this.point = null;
    this.measure();
  };

  private scrolled = () => {
    if (this.point) this.measure();
  };

  private key = () => {
    if (this.spec.keys !== "forget") return;
    this.point = null;
    this.measure();
  };
}
