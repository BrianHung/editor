import { scrollerOf } from "@editor-components/core";

/** How near the top or bottom of what scrolls the text a dragged block starts scrolling it. */
export const EDGE_ZONE = 70;
const SLOWEST = 60;
const FASTEST = 1500;

/**
 * How fast, in pixels a second, a block dragged `distance` pixels from the scroller's edge scrolls
 * it: none outside the zone, then faster the deeper in, from a crawl at its inner side to fast at
 * the edge. A square, so the first pixels in are fine control and the edge is a fling.
 */
export function edgeScrollSpeed(distance: number): number {
  if (distance >= EDGE_ZONE) return 0;
  const depth = Math.min(1, (EDGE_ZONE - Math.max(0, distance)) / EDGE_ZONE);
  return SLOWEST + (FASTEST - SLOWEST) * depth * depth;
}

/**
 * Scrolls what holds the text while a block is dragged near its top or bottom: the nearest
 * ancestor that scrolls, else the page, its edges where it shows in the window, so an editor in a
 * box scrolls the box from its own edges. `follow` with each drag move's point, `stop` when the drag
 * ends. One frame loop, which runs only while the pointer is in a zone.
 */
export class EdgeScroll {
  private y: number | null = null;
  private frame = 0;
  private last = 0;
  private scroller: Element | null = null;

  constructor(
    private readonly dom: HTMLElement,
    private readonly win: Window & typeof globalThis,
  ) {}

  follow(y: number) {
    this.y = y;
    if (this.frame) return;
    const doc = this.dom.ownerDocument;
    this.scroller = scrollerOf(this.dom, { overflowing: true }) ?? doc.scrollingElement ?? doc.documentElement;
    if (this.velocity() === 0) return;
    this.last = 0;
    this.frame = this.win.requestAnimationFrame(this.tick);
  }

  stop() {
    this.y = null;
    if (this.frame) this.win.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Pixels a second, up (negative) or down, for where the pointer is. */
  private velocity(): number {
    if (this.y === null || !this.scroller) return 0;
    const { top, bottom } = this.edges(this.scroller);
    const up = edgeScrollSpeed(this.y - top);
    return up ? -up : edgeScrollSpeed(bottom - this.y);
  }

  /** Where `scroller`'s visible part is in the window: the window itself for the page. */
  private edges(scroller: Element): { top: number; bottom: number } {
    const height = this.win.innerHeight;
    if (scroller === scroller.ownerDocument.scrollingElement || scroller === scroller.ownerDocument.documentElement) return { top: 0, bottom: height };
    const top = scroller.getBoundingClientRect().top + scroller.clientTop;
    return { top: Math.max(0, top), bottom: Math.min(height, top + scroller.clientHeight) };
  }

  private tick = (now: number) => {
    const speed = this.velocity();
    if (!speed || !this.scroller) return this.stop();
    // The first frame has no time before it: a sixtieth of a second.
    const seconds = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.scroller.scrollTop += speed * seconds;
    this.frame = this.win.requestAnimationFrame(this.tick);
  };
}
