import { Plugin, type PluginView, type Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ChangeReason, ChangeSource } from "./details";
import { isDOMNode } from "./dom";
import { holdDOMSelection } from "./view-internals";
import { ViewPlugin } from "./view";

// What the view is handling as a transaction is dispatched, so every transaction a person made says
// why. ProseMirror's view marks a paste, a drop, a
// cut and a pointer's selection itself, and typing with nothing; the bindings read this to tell the
// rest (`applyDispatch`'s `view`).

/** The DOM events in the editor's text that make changes, by the reason each gives them. */
const reasons: Readonly<Record<string, ChangeReason>> = {
  keydown: "keyboard",
  beforeinput: "input",
  input: "input",
  compositionstart: "input",
  compositionupdate: "input",
  compositionend: "input",
  paste: "paste",
  cut: "cut",
  drop: "drop",
  pointerdown: "pointer",
  mousedown: "pointer",
  touchstart: "pointer",
  click: "pointer",
};

/** How long after a key or a press the browser's `selectionchange` is still its doing. */
const SELECTION_ORIGIN = 50;

/** What ends a press, wherever in the document the pointer is let go. */
const RELEASES = ["pointerup", "pointercancel", "dragstart"] as const;

class ViewEvents implements PluginView {
  /** The event the view is handling, or null once the task that brought it is over. */
  current: ChangeSource | null = null;
  /** The key or press whose `selectionchange` the view is handling, for the selection it reads. */
  selecting: ChangeSource | null = null;
  /**
   * The state's selection as a press in the text began, while the pointer is down: until the state
   * changes it (a triple-click's), the view leaves the browser's gesture selection be, and reads it
   * as it changes.
   */
  private pressedAt: Selection | null = null;
  /** The last key or press, and when, for the `selectionchange` that follows it. */
  private origin: { source: ChangeSource; at: number } | null = null;
  private ending: ReturnType<typeof setTimeout> | undefined;
  private selectedEnding: ReturnType<typeof setTimeout> | undefined;
  private readonly win: (Window & typeof globalThis) | null;

  constructor(private readonly view: EditorView) {
    this.win = view.dom.ownerDocument.defaultView;
    // In the capture phase on the window, before the view's own handlers, which dispatch.
    for (const type of Object.keys(reasons)) this.win?.addEventListener(type, this.handle, true);
    this.win?.addEventListener("selectionchange", this.selected, true);
    for (const type of RELEASES) this.win?.addEventListener(type, this.released, true);
  }

  private readonly handle = (event: Event) => {
    const reason = reasons[event.type];
    if (!reason || !isDOMNode(event.target) || !this.view.dom.contains(event.target)) return;
    const source = { reason, event };
    if (reason === "keyboard" || reason === "pointer") this.origin = { source, at: event.timeStamp };
    if (event.type === "pointerdown" && isPrimary(event)) {
      this.pressedAt = this.view.state.selection;
      holdDOMSelection(this.view, this.holding);
    }
    this.start(source);
  };

  private readonly holding = () => !!this.pressedAt && this.view.state.selection.eq(this.pressedAt);

  // In the capture phase, so the view's own release (prosemirror-view's mouseup) draws what it selects.
  private readonly released = () => {
    this.pressedAt = null;
  };

  private readonly selected = (event: Event) => {
    const { origin } = this;
    if (!origin || event.timeStamp - origin.at >= SELECTION_ORIGIN || !this.view.hasFocus()) return;
    this.selecting = origin.source;
    clearTimeout(this.selectedEnding);
    this.selectedEnding = setTimeout(() => {
      this.selecting = null;
    });
  };

  /** In flight for the rest of the event's task: its microtasks too, where the view reads the DOM's change. */
  private start(source: ChangeSource) {
    this.current = source;
    clearTimeout(this.ending);
    this.ending = setTimeout(() => {
      this.current = null;
    });
  }

  destroy() {
    clearTimeout(this.ending);
    clearTimeout(this.selectedEnding);
    for (const type of Object.keys(reasons)) this.win?.removeEventListener(type, this.handle, true);
    this.win?.removeEventListener("selectionchange", this.selected, true);
    for (const type of RELEASES) this.win?.removeEventListener(type, this.released, true);
  }
}

const isPrimary = (event: Event) => !("button" in event) || event.button === 0;

const events = ViewPlugin.define((view) => new ViewEvents(view), { name: "viewEvents" });

/** The plugin that follows what each view handles; `resolveExtension` adds it to every editor. */
export const viewEvents = new Plugin({ view: events.view });

/**
 * @internal The DOM event `view` is handling as it is dispatched `tr`, as the reason it gives a
 * change, or null when it handles none. A selection the view reads as the browser reports a key's
 * or a press's move is that key's or press's.
 */
export function viewEventOf(view: EditorView, tr: Transaction): ChangeSource | null {
  const handling = events.get(view);
  if (!handling) return null;
  return handling.current ?? (tr.selectionSet && !tr.docChanged ? handling.selecting : null);
}
