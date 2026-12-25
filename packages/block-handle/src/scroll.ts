/** How near the window's top or bottom edge a dragged block scrolls the page. */
export const EDGE_ZONE = 70;
const SLOWEST = 60;
const FASTEST = 1500;

/**
 * How fast, in pixels a second, a block dragged `distance` pixels from the window's edge scrolls
 * it: none outside the zone, then faster the deeper in, from a crawl at its inner side to fast at
 * the edge, as Notion's. A square, so the first pixels in are fine control and the edge is a fling.
 */
export function edgeScrollSpeed(distance: number): number {
  if (distance >= EDGE_ZONE) return 0;
  const depth = Math.min(1, (EDGE_ZONE - Math.max(0, distance)) / EDGE_ZONE);
  return SLOWEST + (FASTEST - SLOWEST) * depth * depth;
}

/** What scrolls when the text does: its nearest scrolling ancestor, else the page. */
export function scrollerOf(dom: HTMLElement): Element {
  const doc = dom.ownerDocument;
  for (let at = dom.parentElement; at && at !== doc.body; at = at.parentElement) {
    const { overflowY } = doc.defaultView?.getComputedStyle(at) ?? { overflowY: "" };
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return doc.scrollingElement ?? doc.documentElement;
}

/**
 * Scrolls while a block is dragged near the window's top or bottom: `follow` with each drag move's
 * point, `stop` when the drag ends. One frame loop, which runs only while the pointer is in a zone.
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
    if (this.frame || this.velocity() === 0) return;
    this.scroller = scrollerOf(this.dom);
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
    if (this.y === null) return 0;
    const up = edgeScrollSpeed(this.y);
    return up ? -up : edgeScrollSpeed(this.win.innerHeight - this.y);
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
