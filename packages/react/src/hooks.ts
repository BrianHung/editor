import {
  type Command,
  type Compartment,
  type EditorMode,
  editorError,
  StateEffect,
  type Extension,
  mode,
  type KeyBindings,
  keymap,
  modeOf,
  type TransactionUpdate,
  Prec,
  type Phrases,
  phrases,
  translate,
} from "@editor-components/core";
import { addTransactionListener, type Direction, textDirection } from "@editor-components/core/binding";
import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorEventListener,
  useEditorStateSelector,
  useIsEditorStatic,
  useMergedDOMRefs,
} from "@handlewithcare/react-prosemirror";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type DependencyList, type RefCallback, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { swapsOf } from "./compartments";
import { EditorContext } from "./context";

/** `useLayoutEffect` in a browser, `useEffect` on a server, where React 18 warns about a layout effect it can't run. */
export const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/**
 * `value` as of the last committed render, for a callback that runs later (a key, a listener) to
 * read: a render React throws away never sets it. React's `useEffectEvent`, where it is stable; a
 * callback that takes the view is `useEditorEventCallback`'s.
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const latest = useRef(value);
  useIsomorphicLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/*
 * Hooks over the nearest react-prosemirror `<ProseMirror>`: the one `Editor.Root` renders, or one the
 * app renders itself. They hand out ProseMirror's own state and view: read with any helper that takes
 * a state (`isActive(state, "strong")`), run any command on the view.
 */

const same = (state: EditorState) => state;

/** Two objects with the same keys and `Object.is` values; for selectors that return a few fields. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const entries = Object.entries(a);
  return entries.length === Object.keys(b).length && entries.every(([k, v]) => Object.is(v, Reflect.get(b, k)));
}

const outsideEditor = (hook: string) =>
  editorError("react/outside-editor", `${hook} must be called inside <Editor.Root> or a react-prosemirror <ProseMirror>.`);

/**
 * The editor's state, or a value derived from it such as whether bold is on: react-prosemirror's
 * `useEditorStateSelector`, so every part of one render reads the same state. The component
 * re-renders only when the selected value changes by `equal` (`Object.is` by default): a new value
 * equal to the last is answered with the last, so a selector may return a new object each time
 * when `equal` is `shallowEqual`, say. `select` runs on every state change, so keep it cheap.
 */
export function useEditorState(): EditorState;
export function useEditorState<T>(select: (state: EditorState) => T, equal?: (a: T, b: T) => boolean): T;
export function useEditorState(select: (state: EditorState) => unknown = same, equal: (a: unknown, b: unknown) => boolean = Object.is): unknown {
  return useSelected(select, equal, () => {
    throw outsideEditor("useEditorState");
  });
}

/** `useEditorState`'s value, or `outside()` outside any `<ProseMirror>`. */
function useSelected<T>(select: (state: EditorState) => T, equal: (a: T, b: T) => boolean, outside: () => T): T {
  // The value the last committed render read, which an equal new one is answered with.
  const committed = useRef<{ value: T } | null>(null);
  const selector = useMemo(() => {
    // The answer for one state, as React asks the snapshot more than once a render.
    let last: { state: EditorState; value: T } | null = null;
    return (state: EditorState) => {
      if (last?.state === state) return last.value;
      const next = select(state);
      const prev = last ?? committed.current;
      last = { state, value: prev && equal(prev.value, next) ? prev.value : next };
      return last.value;
    };
  }, [select, equal]);
  let value: T;
  let selected = false;
  try {
    // biome-ignore lint/correctness/useHookAtTopLevel: outside a <ProseMirror> it throws before it keeps any hook state, and a component is inside one or not for its whole life.
    value = useEditorStateSelector((state) => ((selected = true), selector(state)));
  } catch (error) {
    // react-prosemirror's store is private, and null outside a <ProseMirror>, where its hook throws before it selects.
    if (selected) throw error;
    value = outside();
  }
  useIsomorphicLayoutEffect(() => {
    committed.current = { value };
  });
  return value;
}

/**
 * ProseMirror's `EditorView`, or null before it mounts, under `Editor.Static` and outside an editor
 * (a menu that also serves fields of its own). Use it in effects and event handlers; one that only
 * runs a command on it is `useEditorEventCallback`'s.
 */
export function useEditorView(): EditorView | null {
  const [view, setView] = useState<EditorView | null>(null);
  try {
    // biome-ignore lint/correctness/useHookAtTopLevel: outside a <ProseMirror> it throws before it keeps any hook state, and a component is inside one or not for its whole life.
    useEditorEffect((mounted) => {
      setView(mounted);
      return () => setView(null);
    }, []);
  } catch (error) {
    // react-prosemirror's context is private: outside a <ProseMirror> its effect throws a TypeError reading it.
    if (!(error instanceof TypeError)) throw error;
  }
  return view;
}

const viewing = (): EditorMode => "view";
const never = () => false;

/** The editor's mode (`Editor.Root`'s `mode`): `"edit"`, `"suggest"`, `"comment"` or `"view"`; always `"view"` under `Editor.Static`. */
export function useMode(): EditorMode {
  return useEditorState(useIsEditorStatic() ? viewing : modeOf);
}

/**
 * Whether the person can change the document, directly or as suggestions: false in the `"comment"`
 * and `"view"` modes. A part hides or disables what would edit when it is false.
 */
export function useEditable(): boolean {
  return useEditorState(useIsEditorStatic() ? never : mode.isEditable);
}

/**
 * Run a command on the view, then give the text its focus back, as a button does:
 * `const run = useCommand(); <button onClick={() => run(bold.toggle)}>`. Returns whether it applied,
 * false before the view mounts and under `Editor.Static`.
 */
export function useCommand(): (command: Command) => boolean {
  const view = useEditorView();
  return useCallback(
    (command: Command) => {
      if (!view || view.isDestroyed) return false;
      const applied = command(view.state, view.dispatch, view);
      view.focus();
      return applied;
    },
    [view],
  );
}

/** Run the command `make` makes once the view has drawn the render, and again when `deps` change, without taking focus. */
export function useCommandEffect(make: () => Command | null | undefined, deps: DependencyList): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `deps` are the caller's, for `make`, as useMemo's are.
  const command = useMemo(make, deps);
  useEditorEffect(
    (view) => {
      if (command) command(view.state, view.dispatch, view);
    },
    [command],
  );
}

/**
 * Add an extension for as long as the component is mounted: a menu brings its own keys and
 * plugins, and takes them away when it goes. Its nodes and marks are not read (a state's schema
 * never changes). Pass a stable extension (made outside the component, or memoized); a new one
 * each render would be added and removed every time. Only `Editor.Root` keeps a state it can add
 * plugins to: under a `<ProseMirror>` of the app's own, put the extension in its state.
 */
export function useExtension(extension: Extension | null | undefined): void {
  const context = useContext(EditorContext);
  const drawnOnly = useIsEditorStatic();
  // Before paint, so the editor has it before the first key can reach it.
  useIsomorphicLayoutEffect(() => {
    if (!extension || drawnOnly) return;
    if (!context)
      throw editorError(
        "react/extension-outside-root",
        "useExtension adds plugins to the state Editor.Root keeps. Under a <ProseMirror> whose state is yours, put the extension in that state.",
      );
    return context.addExtension(extension);
  }, [context, drawnOnly, extension]);
}

/** Options for `useKeymap`. */
export interface UseKeymapOptions {
  /** Where its keys sit among the editor's: `Prec.default`, so above a named command's (low) and below a menu's (highest). */
  prec?: ((extension: Extension) => Extension) | undefined;
}

/**
 * Keys bound while the component is mounted: `useKeymap({ "Mod-m": () => (setOpen(true), true) })`,
 * for a control of your own (a model picker on ⌘M). Sugar for `useExtension(prec(keymap.of(keys)))`:
 * each key runs the command of the latest render, so `keys` can be a new object every time; the
 * keymap is made again only when a key is added or removed, turns null or stops being null, or the
 * precedence changes. `null` unbinds a key below.
 */
export function useKeymap(keys: KeyBindings, { prec = Prec.default }: UseKeymapOptions = {}): void {
  const latest = useLatest(keys);
  // What the keymap is made from: the keys bound and the keys unbound, a line each.
  const names = Object.keys(keys);
  const bound = names.filter((key) => keys[key] !== null).join("\n");
  const unbound = names.filter((key) => keys[key] === null).join("\n");
  const extension = useMemo(() => {
    const bindings: Record<string, Command | null> = {};
    for (const key of unbound.split("\n")) if (key) bindings[key] = null;
    for (const key of bound.split("\n")) if (key) bindings[key] = (state, dispatch, view) => latest.current[key]?.(state, dispatch, view) ?? false;
    return prec(keymap.of(bindings));
  }, [bound, unbound, prec]);
  useExtension(extension);
}

/**
 * Hold `extension` in `compartment` while the component is mounted, giving the compartment back
 * what the tree put in it when it unmounts. Under a `<ProseMirror>` whose state is the app's, the
 * compartment is swapped in a transaction (`compartment.reconfigure`), its facet values at once and
 * its plugins once the app's dispatch settles the state (`settle`, from
 * `@editor-components/core/binding`), and swapped in again when the app sets a state of its own.
 * Pass a stable extension (memoized), as to `useExtension`.
 */
export function useCompartment(compartment: Compartment, extension: Extension): void {
  const context = useContext(EditorContext);
  const drawnOnly = useIsEditorStatic();
  useIsomorphicLayoutEffect(() => context?.reconfigure(compartment, extension), [context, compartment, extension]);
  const owned = !context && !drawnOnly;
  const holds = useEditorState((state) => compartment.get(state));
  useEditorEffect((view) => (owned ? swapsOf(view).ask(compartment, extension) : undefined), [owned, compartment, extension]);
  useEditorEffect(
    (view) => {
      if (owned) swapsOf(view).restore(compartment);
    },
    [owned, compartment, holds],
  );
}

/**
 * Run `listener` for each effect of `type` a transaction carries while the component is mounted,
 * with the latest render's closure.
 */
export function useEffectListener<T>(type: StateEffect.Type<T>, listener: (value: T, update: TransactionUpdate) => void): void {
  const hear = useEditorEventCallback((_view, value: T, update: TransactionUpdate) => listener(value, update));
  useEditorEffect(
    (view) =>
      addTransactionListener(view, (update) => {
        for (const tr of update.transactions) for (const value of StateEffect.valuesOf(tr, type)) hear(value, update);
      }),
    [type, hear],
  );
}

/**
 * Hear whether the editor's text has focus: `onChange(focused, null)` once the view mounts, then
 * `onChange(focused, event)` on each focus and blur.
 */
export function useFocusChange(onChange: (focused: boolean, event: FocusEvent | null) => void): void {
  const hear = useEditorEventCallback((_view, focused: boolean, event: FocusEvent | null) => onChange(focused, event));
  useEditorEffect((view) => hear(view.hasFocus(), null), [hear]);
  useEditorEventListener("focus", (_view, event) => void hear(true, event));
  useEditorEventListener("blur", (_view, event) => void hear(false, event));
}

/** A ref a part sets: a callback (a state setter too) or an object, as React 18 and 19 both type them. */
export type SetRef<T> = RefCallback<T> | { current: T | null } | null | undefined;

/**
 * One ref that sets both a part's own and the one passed to it: react-prosemirror's
 * `useMergedDOMRefs`, for refs that may be unset (a component's forwarded `ref`), which its types refuse.
 */
export function useMergedRef<T>(own: SetRef<T>, passed: SetRef<T>): RefCallback<T> {
  return useMergedDOMRefs<T>(own ?? null, passed ?? null);
}

/** Says a phrase in the editor's words: `say("Copy code")`, `say("$1 of $2", 3, 12)`. */
export type Phrase = (english: string, ...insert: unknown[]) => string;

const none: readonly Phrases[] = [];
const phrasesOf = (state: EditorState) => phrases.get(state);

/** The nearest editor's translations, and none outside one. */
function useTranslations(): readonly Phrases[] {
  try {
    // biome-ignore lint/correctness/useHookAtTopLevel: as in useEditorState, it throws only outside a <ProseMirror>, before it keeps any hook state.
    return useEditorStateSelector(phrasesOf);
  } catch {
    // react-prosemirror's store is private, and its hook throws outside a <ProseMirror>, before it selects.
    return none;
  }
}

/**
 * A function that says a phrase as the nearest editor's `phrases` translate it, as `phrase(state, …)`
 * does: the same translation for node views, plugin views and React parts. Outside an editor, and
 * for phrases no translation has, it says the English. The component re-renders only when the
 * translations change.
 */
export function usePhrase(): Phrase {
  const records = useTranslations();
  return useCallback<Phrase>((english, ...insert) => translate(records, english, insert), [records]);
}

const leftToRight = (): Direction => "ltr";

/**
 * Which way the nearest editor's text runs, read from its DOM as core's `textDirection` reads it (a
 * `dir` attribute or CSS `direction` on the editor or anything around it), as of its last state:
 * for a part placed beside the text (a block's handle at the line's start), or a popup portalled out
 * of the editor that should run the same way (`dir={useTextDirection()}`). `"ltr"` until the view
 * mounts, and outside an editor.
 */
export function useTextDirection(): Direction {
  const view = useEditorView();
  const read = useCallback(() => (view && !view.isDestroyed ? textDirection(view) : "ltr"), [view]);
  return useSelected<Direction>(view ? read : leftToRight, Object.is, leftToRight);
}

/** What `useCopy` gives: `copy(text)` puts text on the clipboard, and `copied` is true for a moment after. */
export interface UseCopy {
  copied: boolean;
  copy: (text: string) => void;
}

/** Options for `useCopy`. */
export interface UseCopyOptions {
  /** How long `copied` stays true after a copy, in ms. Default 1500. */
  duration?: number | undefined;
}

/**
 * Copy text to the clipboard, with `copied` true for `duration` ms after (for a "Copied" label or a
 * check), from the last copy. A refused copy (no permission, or the page isn't focused) copied
 * nothing, so nothing shows.
 */
export function useCopy({ duration = 1500 }: UseCopyOptions = {}): UseCopy {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const copy = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text).then(
        () => {
          if (!live.current) return;
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), duration);
        },
        // A copy the browser refused (no permission, no focus) leaves the button as it was.
        () => {},
      );
    },
    [duration],
  );
  return { copied, copy };
}
