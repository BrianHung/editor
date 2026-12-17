import { addEffects, type Filled } from "@editor-components/core";
import { editorError, skipHistory } from "@editor-components/core/internal";
import type { EditorState, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { Announcer } from "./announce";
import { acceptCompletion, closeCompletion } from "./commands";
import type { AutocompleteOptions } from "./config";
import { CompletionContext } from "./context";
import { cursor, PENDING, type Request } from "./active";
import { type Answer, answerEffect, closeEffect, holdEffect, key } from "./state";

/** A request sent to a source that answers later. */
interface Query {
  request: Request;
  context: CompletionContext;
}

/**
 * An editor's completions: it asks the sources the state waits on, takes in their answers, says
 * what the list on screen is, and lets a held key go once they answer, as CodeMirror's completion
 * plugin does. It asks in a microtask, never while the view updates.
 */
export class CompletionView implements PluginView {
  private readonly asked = new WeakSet<Request>();
  private readonly queries = new Set<Query>();
  private due = false;
  private blurTimer: ReturnType<typeof setTimeout> | undefined;
  /** The live region, while the editor's `announce` isn't false. */
  private announcer: Announcer | null = null;
  /** The key held (`hold`), the event itself, to press again where no list opens: the view's, not the state's. */
  private held: KeyboardEvent | null = null;

  constructor(
    private readonly view: EditorView,
    private readonly read: (state: EditorState) => Filled<AutocompleteOptions>,
  ) {
    this.update();
  }

  update() {
    this.drop();
    const value = key.getState(this.view.state);
    if (!this.due && value?.active.some((a) => a.state === PENDING && a.request && !this.asked.has(a.request))) {
      this.due = true;
      queueMicrotask(() => {
        this.due = false;
        if (!this.view.isDestroyed) this.ask();
      });
    }
    const say = this.read(this.view.state).announce;
    if (say) {
      this.announcer ??= new Announcer(this.view.dom.ownerDocument);
      this.announcer.update(value?.list && value.open ? { label: value.list.label, state: value.open } : null, say);
    } else {
      this.announcer?.destroy();
      this.announcer = null;
    }
  }

  /** The text lost focus: close the list once focus has settled, unless it moved into the list. */
  blurred() {
    clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => {
      const { view } = this;
      if (!view.isDestroyed && !view.hasFocus() && key.getState(view.state)?.open) view.dispatch(skipHistory(addEffects(view.state.tr, closeEffect.of(false))));
    }, 10);
  }

  destroy() {
    clearTimeout(this.blurTimer);
    this.drop(true);
    this.announcer?.destroy();
  }

  /** Abort what the state no longer asks, or everything. */
  private drop(all = false) {
    const value = all || this.view.isDestroyed ? undefined : key.getState(this.view.state);
    const current = new Set(value?.active.map((a) => a.request));
    for (const query of this.queries) {
      if (current.has(query.request)) continue;
      this.queries.delete(query);
      const listeners = query.context.abortListeners;
      query.context.abortListeners = null;
      for (const listener of listeners ?? []) listener();
    }
  }

  /**
   * Ask every source the state waits on that hasn't been asked: those that answer now, in one
   * transaction. The sources are the state's own, which its `active` lines up with, not the
   * configuration's, which may have changed since the state last took them in.
   */
  private ask() {
    this.drop();
    const { state } = this.view;
    const value = key.getState(state);
    if (!value) return;
    const now: Answer[] = [];
    value.active.forEach((a, i) => {
      const { request } = a;
      const ask = value.sources[i];
      if (a.state !== PENDING || !request || !ask || this.asked.has(request)) return;
      this.asked.add(request);
      const context = new CompletionContext(state, cursor(state) ?? state.selection.head, a.explicit);
      const at = a.maps.length;
      const answer = ask(context);
      if (!isPromise(answer)) {
        now.push({ request, at, result: answer });
        return;
      }
      const query: Query = { request, context };
      this.queries.add(query);
      answer.then(
        (result) => this.answered(query, [{ request, at, result }]),
        (error) => {
          console.error(editorError("autocomplete/source-failed", "A completion source's answer failed: the menu shows nothing for it.", { cause: error }));
          this.answered(query, [{ request, at, result: null }]);
        },
      );
    });
    if (now.length) this.answered(null, now);
  }

  private answered(query: Query | null, answers: Answer[]) {
    const { view } = this;
    if (query) {
      if (view.isDestroyed || query.context.aborted || !this.queries.has(query)) return;
      this.queries.delete(query);
    }
    view.dispatch(skipHistory(addEffects(view.state.tr, answerEffect.of(answers))));
    this.release();
  }

  /** Keep Enter or Tab, the key `event` pressed, until the sources have answered. */
  hold(event: KeyboardEvent): true {
    this.held = event;
    this.view.dispatch(skipHistory(addEffects(this.view.state.tr, holdEffect.of(true))));
    return true;
  }

  /**
   * Once no source is answering, act on a held key: pick from the list, dismiss a list kept open
   * with nothing in it, or, where no list opened, let the key go on to the text, as it would have
   * gone with no source to wait for.
   */
  private release() {
    const { view } = this;
    const value = key.getState(view.state);
    if (!value?.held || value.active.some((a) => a.state === PENDING)) return;
    const event = this.held;
    this.held = null;
    view.dispatch(skipHistory(addEffects(view.state.tr, holdEffect.of(false))));
    if (acceptCompletion(view.state, view.dispatch, view)) return;
    if (key.getState(view.state)?.open || !event) closeCompletion(view.state, view.dispatch, view);
    else view.someProp("handleKeyDown", (f) => f(view, event));
  }
}

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
