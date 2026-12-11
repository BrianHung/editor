import { addEffects } from "@editor-components/core";
import type { EditorState, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { announcerOf, dropAnnouncer } from "./announce";
import { acceptCompletion, closeCompletion } from "./commands";
import type { AutocompleteOptions } from "./config";
import { CompletionContext } from "./context";
import { type Answer, answerEffect, closeEffect, cursor, type HeldKey, holdEffect, key, PENDING, type Request } from "./state";

/*
 * The plugin view: asking the sources the state waits on, taking in their answers, saying what the
 * list on screen is, and the keys held until the answers are in.
 */

const blurTimers = new WeakMap<EditorView, ReturnType<typeof setTimeout>>();

/** A request the plugin view has sent to a source that answers later. */
interface Query {
  request: Request;
  context: CompletionContext;
}

/** Per editor rather than per plugin view: reconfiguring the editor remakes its plugin views, and queries carry over. */
const inFlight = new WeakMap<EditorView, { asked: WeakSet<Request>; queries: Set<Query> }>();

/**
 * The state only says which sources are to be asked; asking them (user code, a fetch) is an
 * effect, so the view does it, as CodeMirror's completion plugin does. A state applied and
 * thrown away (a command asked whether it applies) asks nothing.
 *
 * The view never dispatches while it updates: an update is part of another dispatch, which a
 * host may be rendering (react-prosemirror updates plugin views in a layout effect, where a
 * dispatch would flush a render inside its own). It notes that a query is due and asks in a
 * microtask, after that dispatch and before the browser paints, so a list from a source that
 * answers at once shows in the same frame as the key that opened it. An answer to a request
 * the state has since dropped is ignored when it is applied.
 */
export function completionView(view: EditorView, read: (state: EditorState) => Required<AutocompleteOptions>): PluginView {
  const flight = inFlight.get(view) ?? { asked: new WeakSet<Request>(), queries: new Set<Query>() };
  inFlight.set(view, flight);
  const { asked, queries } = flight;
  let due = false;
  let destroyed = false;
  /** Abort what the state no longer asks: everything, once the editor is gone or has no autocomplete. */
  const drop = () => {
    const value = view.isDestroyed ? undefined : key.getState(view.state);
    const current = new Set(value?.active.map((a) => a.request));
    for (const query of queries) {
      if (current.has(query.request)) continue;
      queries.delete(query);
      const listeners = query.context.abortListeners;
      query.context.abortListeners = null;
      for (const listener of listeners ?? []) listener();
    }
  };
  const answered = (query: Query | null, answers: Answer[]) => {
    if (query) {
      if (view.isDestroyed || query.context.aborted || !queries.has(query)) return;
      queries.delete(query);
    }
    view.dispatch(addEffects(view.state.tr, answerEffect.of(answers)));
    release(view);
  };
  /** Ask every source the state waits on that hasn't been asked: those that answer now, in one transaction. */
  const ask = () => {
    drop();
    const value = key.getState(view.state);
    if (!value) return;
    const { state } = view;
    const { sources } = read(state);
    const now: Answer[] = [];
    value.active.forEach((a, source) => {
      const { request } = a;
      const ask = sources[source];
      if (a.state !== PENDING || !request || !ask || asked.has(request)) return;
      asked.add(request);
      const context = new CompletionContext(state, cursor(state) ?? state.selection.head, a.explicit);
      const at = a.maps.length;
      const answer = ask(context);
      if (!isPromise(answer)) {
        now.push({ source, request, at, result: answer });
        return;
      }
      const query: Query = { request, context };
      queries.add(query);
      answer.then(
        (result) => answered(query, [{ source, request, at, result }]),
        (error) => {
          console.error(error);
          answered(query, [{ source, request, at, result: null }]);
        },
      );
    });
    if (now.length) answered(null, now);
  };
  /** Abort what the state dropped now; ask what it waits on once the current dispatch is over. */
  const update = () => {
    drop();
    const value = key.getState(view.state);
    if (due || !value?.active.some((a) => a.state === PENDING && a.request && !asked.has(a.request))) return;
    due = true;
    queueMicrotask(() => {
      due = false;
      if (!destroyed && !view.isDestroyed) ask();
    });
  };
  /** Say what changed in the list on screen. */
  const announce = () => {
    const say = read(view.state).announce;
    const value = key.getState(view.state);
    if (say) announcerOf(view).update(value?.list && value.open ? { label: value.list.label, state: value.open } : null, say);
  };
  const changed = () => {
    update();
    announce();
  };
  changed();
  return {
    update: changed,
    // Destroyed for a reconfigure as well as with the editor: which one shows once it is over.
    destroy: () => {
      destroyed = true;
      clearTimeout(blurTimers.get(view));
      queueMicrotask(() => {
        drop();
        dropAnnouncer(view);
      });
    },
  };
}

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";

/** Keep Enter or Tab until the sources have answered (`release`). */
export function hold(view: EditorView, pressed: HeldKey): true {
  view.dispatch(addEffects(view.state.tr, holdEffect.of(pressed)));
  return true;
}

/** Once no source is answering, act on a held key: pick from the list, dismiss an empty one, or press the key in the text. */
function release(view: EditorView) {
  const value = key.getState(view.state);
  const held = value?.held;
  if (!held || value.active.some((a) => a.state === PENDING)) return;
  view.dispatch(addEffects(view.state.tr, holdEffect.of(null)));
  if (value.open?.options.length) acceptCompletion()(view.state, view.dispatch, view);
  else if (value.open) closeCompletion(view.state, view.dispatch, view);
  else view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: held })));
}

/** The text lost focus: close the list once focus has settled, unless it moved into the list. */
export function closeOnBlur(view: EditorView): false {
  // Focus may be passing to the list itself; look once it has settled.
  clearTimeout(blurTimers.get(view));
  blurTimers.set(
    view,
    setTimeout(() => {
      if (!view.isDestroyed && !view.hasFocus() && key.getState(view.state)?.open) view.dispatch(addEffects(view.state.tr, closeEffect.of(false)));
    }, 10),
  );
  return false;
}
