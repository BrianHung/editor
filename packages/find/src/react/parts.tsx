import { announce, type Command, StateEffect, keymap, Prec, editorError, skipHistory } from "@editor-components/core";

import { type FindQuery, find as search } from "@editor-components/find";
import {
  fieldKeyDown,
  type PartDataAttributes,
  type PartProps,
  type PartState,
  type Phrase,
  useEditorView,
  useExtension,
  usePhrase,
} from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import { keydownHandler } from "prosemirror-keymap";

import type { EditorView } from "prosemirror-view";
import {
  type ChangeEvent,
  createContext,
  forwardRef,
  type KeyboardEvent,
  memo,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { focusField, type UseFind } from "./use-find";
import { type ValueStore, useStoreSlice, useValueStore } from "@editor-components/react-internal";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/** While `bar` is open over the text, matches are brought into view below it, as it resizes too. */
function useCover(view: EditorView | null, bar: Element | null) {
  useEffect(() => {
    if (!view || !bar) return;
    let uncover = search.cover(view, bar);
    const ResizeObserver = bar.ownerDocument.defaultView?.ResizeObserver;
    const observer =
      ResizeObserver &&
      new ResizeObserver(() => {
        uncover();
        uncover = search.cover(view, bar);
      });
    observer?.observe(bar);
    return () => {
      observer?.disconnect();
      uncover();
    };
  }, [view, bar]);
}

/** Find, for each part to select its slice of, so it draws again only when that changes. */
const FindContext = createContext<ValueStore<UseFind> | null>(null);

/** The part's slice of find, compared shallowly. */
function useFind<S>(part: string, select: (find: UseFind) => S): S {
  const store = useContext(FindContext);
  if (!store) throw editorError("find/outside-root", `<Find.${part}> must be inside <Find.Root>.`);
  return useStoreSlice(store, select);
}

/**
 * Keys bound as the editor's keymaps bind them, so ⌘G here (Ctrl-G off a Mac) and in the text agree:
 * each runs its action and takes the key. False when no key matched, or there is no view yet.
 */
function keyHandler(bindings: Readonly<Record<string, () => void>>) {
  const handle = keydownHandler(
    Object.fromEntries(
      Object.entries(bindings).map(([key, run]): [string, Command] => [
        key,
        () => {
          run();
          return true;
        },
      ]),
    ),
  );
  return (view: EditorView | null, e: KeyboardEvent) => !!view && handle(view, e.nativeEvent);
}

/** The count as it is shown and announced, "3 of 12" or "No results", or nothing when there is no query. */
function countText({ query, current, total }: Pick<UseFind, "query" | "current" | "total">, say: Phrase) {
  if (!query) return "";
  return total ? say("$1 of $2", current + 1, total) : say("No results");
}

/** The find bar's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface RootState extends PartState {
  /** Find is open. */
  open: boolean;
  /** The query has no matches. */
  empty: boolean;
  /** The query can't be searched for: a regular expression that doesn't parse. */
  invalid: boolean;
}

/** Props for `Find.Root`. */
export interface RootProps extends PartProps<"div", RootState> {
  /** Find in the editor, from `useFind()`. */
  value: UseFind;
  /** The find bar's fields and buttons. */
  children?: ReactNode | undefined;
}

/**
 * A find bar: a search landmark holding the replacement text and announcing the count, with
 * `data-open`, `data-empty` and `data-invalid`. F6 moves focus between the text and the open bar,
 * as between a page's landmarks; Escape closes it and gives the text focus back.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ value: find, children, onKeyDown, render, ...props }, ref) {
  const say = usePhrase();
  const context = useValueStore(find);
  // ⌘F in the text, with find already open, takes focus back to the field; F6 does too, without
  // opening it, as it moves between a page's landmarks.
  const field = find.inputRef;
  useExtension(
    useMemo(
      () =>
        Prec.high(
          keymap.of({
            "Mod-f": (state, dispatch) => {
              if (!search.open(state, dispatch)) return false;
              if (dispatch) focusField(field.current);
              return true;
            },
            F6: (_state, dispatch) => {
              if (!field.current) return false;
              if (dispatch) focusField(field.current);
              return true;
            },
          }),
        ),
      [field],
    ),
  );

  const view = useEditorView();
  // The count, said once typing pauses rather than after every letter (`announce`), and cleared as find closes.
  const count = find.open ? countText(find, say) : "";
  const said = useRef("");
  useEffect(() => {
    if (!view || count === said.current) return;
    const timer = setTimeout(() => {
      said.current = count;
      if (!view.isDestroyed) view.dispatch(skipHistory(StateEffect.add(view.state.tr, announce.of(count))));
    }, 300);
    return () => clearTimeout(timer);
  }, [count, view]);

  const [bar, setBar] = useState<Element | null>(null);
  useCover(view, find.open ? bar : null);

  const handle = keyHandler({
    Escape: () => find.close({ source: { reason: "keyboard" } }),
    F6: () => view?.focus(),
    "Mod-g": find.next,
    "Shift-Mod-g": find.previous,
    "Mod-f": find.show,
  });
  const element = usePart({
    render,
    ref: [ref, setBar],
    state: { open: find.open, empty: !!find.query && !find.total, invalid: !!find.error } satisfies RootState,
    props: {
      role: "search",
      "aria-label": say("Find"),
      "data-slot": "find",
      ...props,
      onKeyDown: fieldKeyDown(onKeyDown, (e: KeyboardEvent<HTMLDivElement>) => {
        if (handle(view, e)) e.preventDefault();
      }),
      children,
    },
  });
  return <FindContext.Provider value={context}>{element}</FindContext.Provider>;
});

export const RootDataAttributes = {
  ...slotAttribute,
  /** Present while find is open. */
  open: "data-open",
  /** Present while the query has no matches. */
  empty: "data-empty",
  /** Present while the query can't be searched for. */
  invalid: "data-invalid",
} as const satisfies PartDataAttributes<RootState>;

/** The find field's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface InputState extends PartState {
  /** The query can't be searched for. */
  invalid: boolean;
}

/** Props for `Find.Input`. */
export type InputProps = Omit<PartProps<"input", InputState>, "value" | "defaultValue" | "onChange">;

/**
 * The find field. Enter goes to the next match and Shift-Enter to the previous. It takes focus,
 * with its text selected, when find opens and each time it is asked for (⌘F).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ onKeyDown, render, ...props }, ref) {
  const find = useFind("Input", ({ open, inputRef, next, previous, error, query, setQuery }) => ({ open, inputRef, next, previous, error, query, setQuery }));
  const say = usePhrase();
  const view = useEditorView();
  // When find opens, or the field mounts with it open (a bar that shows only then).
  const { open, inputRef } = find;
  useEffect(() => {
    if (open) focusField(inputRef.current);
  }, [open, inputRef]);
  const handle = keyHandler({ Enter: find.next, "Shift-Enter": find.previous });
  // The field shows the editor's query: typing sets it in the same event, and a query set from
  // elsewhere (⌘F with text selected) shows at once, so there is no second copy to keep in step.
  // One ref for both: a ref object of React 19's types isn't a `Ref` of React 18's.
  const merged = useMergedDOMRefs(inputRef ?? null, ref ?? null);
  return usePart({
    render,
    ref: merged,
    state: { invalid: !!find.error } satisfies InputState,
    defaultTagName: "input",
    props: {
      type: "search",
      "aria-label": say("Find"),
      placeholder: say("Find"),
      enterKeyHint: "search",
      ...props,
      "data-slot": "find-input",
      value: find.query,
      "aria-invalid": !!find.error || undefined,
      onChange: (e: ChangeEvent<HTMLInputElement>) => find.setQuery(e.currentTarget.value, { reason: "input", event: e.nativeEvent }),
      onKeyDown: fieldKeyDown(onKeyDown, (e: KeyboardEvent<HTMLInputElement>) => {
        if (handle(view, e)) e.preventDefault();
      }),
    },
  });
});

export const InputDataAttributes = {
  ...slotAttribute,
  /** Present while the query can't be searched for. */
  invalid: "data-invalid",
} as const satisfies PartDataAttributes<InputState>;

/** Props for `Find.ReplaceInput`. */
export type ReplaceInputProps = Omit<PartProps<"input">, "value" | "defaultValue" | "onChange">;

/** The replacement field. Enter replaces the current match; ⌘Enter replaces them all. */
export const ReplaceInput = forwardRef<HTMLInputElement, ReplaceInputProps>(function ReplaceInput({ onKeyDown, render, ...props }, ref) {
  const find = useFind("ReplaceInput", ({ replace, replaceAll, replacement, setReplacement }) => ({ replace, replaceAll, replacement, setReplacement }));
  const say = usePhrase();
  const view = useEditorView();
  const handle = keyHandler({ Enter: find.replace, "Mod-Enter": find.replaceAll });
  return usePart({
    render,
    ref,
    defaultTagName: "input",
    props: {
      type: "text",
      "aria-label": say("Replace"),
      placeholder: say("Replace"),
      enterKeyHint: "done",
      ...props,
      "data-slot": "find-replace-input",
      value: find.replacement,
      onChange: (e: ChangeEvent<HTMLInputElement>) => find.setReplacement(e.currentTarget.value),
      onKeyDown: fieldKeyDown(onKeyDown, (e: KeyboardEvent<HTMLInputElement>) => {
        if (handle(view, e)) e.preventDefault();
      }),
    },
  });
});

export const ReplaceInputDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The count's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface CountState extends PartState {
  /** The query has no matches. */
  empty: boolean;
}

/**
 * Where the current match is among them: "3 of 12", "No results", or nothing without a query.
 * `data-empty` while a query has no matches. The Root announces the same text.
 */
export const Count = memo(
  forwardRef<HTMLSpanElement, PartProps<"span", CountState>>(function Count({ render, ...props }, ref) {
    const find = useFind("Count", ({ query, current, total }) => ({ query, current, total }));
    const say = usePhrase();
    return usePart({
      render,
      ref,
      state: { empty: !!find.query && !find.total } satisfies CountState,
      defaultTagName: "span",
      props: { "data-slot": "find-count", ...props, children: countText(find, say) },
    });
  }),
);

export const CountDataAttributes = {
  ...slotAttribute,
  /** Present while the query has no matches. */
  empty: "data-empty",
} as const satisfies PartDataAttributes<CountState>;

/** A find button's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ButtonState extends PartState {
  /** It has nothing to act on. */
  disabled: boolean;
}

/** Props for find's buttons: `Find.Next`, `Find.Close` and the rest. */
export type ButtonProps = Omit<PartProps<"button", ButtonState>, "disabled" | "type">;

interface ActionProps extends ButtonProps {
  "data-slot": string;
  /** Its name, in English: a phrase. */
  label: string;
  disabled: boolean;
  action: () => void;
}

const Action = forwardRef<HTMLButtonElement, ActionProps>(function Action({ label, disabled, action, onClick, render, ...props }, ref) {
  const say = usePhrase();
  return usePart({
    render,
    ref,
    state: { disabled } satisfies ButtonState,
    defaultTagName: "button",
    props: { type: "button", "aria-label": say(label), ...props, disabled, onClick: defaultAction(onClick, action) },
  });
});

/** What each of find's buttons writes. */
const buttonAttributes = {
  ...slotAttribute,
  /** Present while it has nothing to act on. */
  disabled: "data-disabled",
} as const satisfies PartDataAttributes<ButtonState>;

/** Goes to the next match, wrapping around. Disabled while there are none. */
export const Next = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function Next(props, ref) {
    const find = useFind("Next", ({ total, next }) => ({ total, next }));
    return <Action {...props} ref={ref} data-slot="find-next" label="Next match" disabled={!find.total} action={find.next} />;
  }),
);

export const NextDataAttributes = buttonAttributes;

/** Goes to the previous match, wrapping around. Disabled while there are none. */
export const Previous = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function Previous(props, ref) {
    const find = useFind("Previous", ({ total, previous }) => ({ total, previous }));
    return <Action {...props} ref={ref} data-slot="find-previous" label="Previous match" disabled={!find.total} action={find.previous} />;
  }),
);

export const PreviousDataAttributes = buttonAttributes;

/** Replaces the current match with the replacement text. Disabled while there are no matches, or the mode can't edit. */
export const Replace = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function Replace(props, ref) {
    const find = useFind("Replace", ({ replaceable, replace }) => ({ replaceable, replace }));
    return <Action {...props} ref={ref} data-slot="find-replace" label="Replace" disabled={!find.replaceable} action={find.replace} />;
  }),
);

export const ReplaceDataAttributes = buttonAttributes;

/** Replaces every match, as one undoable change. Disabled while there are no matches, or the mode can't edit. */
export const ReplaceAll = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function ReplaceAll(props, ref) {
    const find = useFind("ReplaceAll", ({ replaceable, replaceAll }) => ({ replaceable, replaceAll }));
    return <Action {...props} ref={ref} data-slot="find-replace-all" label="Replace all" disabled={!find.replaceable} action={find.replaceAll} />;
  }),
);

export const ReplaceAllDataAttributes = buttonAttributes;

/** Closes find and gives the text its focus back, with the current match selected. */
export const Close = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function Close(props, ref) {
    const close = useFind("Close", (find) => find.close);
    return <Action {...props} ref={ref} data-slot="find-close" label="Close" disabled={false} action={() => close({ source: { reason: "pointer" } })} />;
  }),
);

export const CloseDataAttributes = buttonAttributes;

/** `Find.Toggle`'s state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ToggleState extends PartState {
  /** The option is on. */
  pressed: boolean;
}

/** Props for `Find.Toggle`. */
export interface ToggleProps extends Omit<PartProps<"button", ToggleState>, "type"> {
  /** The option it turns on and off. */
  option: keyof FindQuery;
}

/** Each option's name. */
const optionNames = { caseSensitive: "Match case", wholeWord: "Match whole word", regexp: "Use regular expression" } as const;

/** Turns an option on and off, with `aria-pressed`, and `data-pressed` and `data-selected` while on. */
export const Toggle = memo(
  forwardRef<HTMLButtonElement, ToggleProps>(function Toggle({ option, onClick, render, ...props }, ref) {
    const find = useFind("Toggle", ({ options, setOption }) => ({ on: options[option], setOption }));
    const say = usePhrase();
    const { on } = find;
    return usePart({
      render,
      ref,
      state: { pressed: on } satisfies ToggleState,
      defaultTagName: "button",
      props: {
        type: "button",
        "aria-label": say(optionNames[option]),
        ...props,
        "aria-pressed": on,
        "data-slot": "find-toggle",
        "data-option": option,
        "data-selected": on || undefined,
        onClick: defaultAction(onClick, (event: MouseEvent<HTMLButtonElement>) => find.setOption(option, !on, { reason: "pointer", event: event.nativeEvent })),
      },
    });
  }),
);

export const ToggleDataAttributes = {
  ...slotAttribute,
  /** The option it turns on and off. */
  option: "data-option",
  /** Present while the option is on. */
  selected: "data-selected",
  /** Present while the option is on. */
  pressed: "data-pressed",
} as const satisfies PartDataAttributes<ToggleState>;
