import type { LinkPreviewTarget } from "./popover";

// When a link's or a mention's card shows: a state machine over the pointer, the selection, keys
// and two timers, which a framework's hook drives (`useLinkPreview` in `/react`) and draws.

/** The card follows the selection rather than an element under the pointer. */
export const SELECTION = "selection";

/** A card's target, and what it follows: the element the pointer rests on, or the selection. */
export interface Preview {
  readonly source: Element | typeof SELECTION;
  readonly target: LinkPreviewTarget;
}

export interface Cards {
  /** The card showing. */
  shown: Preview | null;
  /** What the pointer or the selection rests on, until it has rested long enough to show. */
  resting: Preview | null;
  /** The pointer is off both the link and the card the pointer opened: it closes after `closeDelay`. */
  leaving: boolean;
}

export interface PreviewState extends Cards {
  /** The link or mention the selection was last on (`keyOf`), taken in as the hook renders. */
  selected: string;
}

export type Action =
  | { type: "over"; preview: Preview }
  | { type: "select"; target: LinkPreviewTarget | null }
  | { type: "leave" }
  | { type: "stay" }
  | { type: "key"; escape: boolean }
  | { type: "open" }
  | { type: "close" };

/** Which link or mention a target is, through typing that makes a link longer. */
export const idOf = (t: LinkPreviewTarget) => (t.kind === "link" ? `link:${t.from}:${t.href}` : `mention:${t.pos}:${t.id}`);
export const keyOf = (t: LinkPreviewTarget | null) => (!t ? "" : t.kind === "link" ? `${idOf(t)}:${t.to}` : idOf(t));

const show = (preview: Preview | null): Cards => ({ shown: preview, resting: null, leaving: false });
export const followsPointer = (preview: Preview | null) => !!preview && preview.source !== SELECTION;
/** A link or mention under the pointer stops resting; one the selection is on still opens. */
const unrest = (state: Cards): Cards => (followsPointer(state.resting) ? { ...state, resting: null } : state);

export const reduce = (state: PreviewState, action: Action): PreviewState => ({
  ...step(state, action),
  selected: action.type === "select" ? keyOf(action.target) : state.selected,
});

function step(state: Cards, action: Action): Cards {
  switch (action.type) {
    // Onto a link or mention: while a card shows, it switches at once; otherwise it opens after the delay.
    case "over": {
      const { shown, resting } = state;
      if (shown?.source === action.preview.source || (!shown && resting?.source === action.preview.source)) return { ...state, leaving: false };
      return shown ? show(action.preview) : { ...state, resting: action.preview, leaving: false };
    }
    // The selection is on a new link or mention, or none. A card the pointer opened stays; one the
    // selection opened switches at once, keeping its place in the delay while it is the same.
    case "select": {
      const { shown, resting } = state;
      const preview: Preview | null = action.target && { source: SELECTION, target: action.target };
      if (!preview) return shown?.source === SELECTION ? show(null) : resting?.source === SELECTION ? { ...state, resting: null } : state;
      if (shown?.source === SELECTION || (shown && !shown.source.isConnected)) return show(preview);
      return shown ? state : { ...state, resting: preview };
    }
    // Nothing shown, nothing to close: a card the selection is about to open stays coming.
    case "leave":
      return followsPointer(state.shown) ? { ...unrest(state), leaving: true } : unrest(state);
    case "stay":
      return state.leaving ? { ...state, leaving: false } : state;
    // Escape closes any card, and any key one the pointer opened.
    case "key":
      return action.escape || followsPointer(state.shown) ? show(null) : unrest(state);
    case "open":
      return state.resting ? show(state.resting) : state;
    case "close":
      return state.shown || state.resting ? show(null) : state;
  }
}
