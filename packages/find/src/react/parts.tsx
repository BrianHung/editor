import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { useRender } from "@base-ui/react/use-render";
import { type Command, keymap, Prec } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

import { type FindOptions, find as search } from "@editor-components/find";
import { defaultAction, fieldKeyDown, type Say, useEditorView, useExtension, useMergedRef, usePhrase } from "@editor-components/react";
import { keydownHandler } from "prosemirror-keymap";

import type { EditorView } from "prosemirror-view";
import {
  type ChangeEvent,
  type ComponentProps,
  createContext,
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { focusField, type UseFind } from "./use-find";

interface FindContextValue {
  find: UseFind;
}

const FindContext = createContext<FindContextValue | null>(null);

function useFindContext(part: string): FindContextValue {
  const value = useContext(FindContext);
  if (!value) throw editorError("find/outside-root", `<Find.${part}> must be inside <Find.Root>.`);
  return value;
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
function countText({ query, current, total }: UseFind, say: Say) {
  if (!query) return "";
  return total ? say("$1 of $2", current + 1, total) : say("No results");
}

/** Props for `Find.Root`. */
export interface RootProps extends useRender.ComponentProps<"div"> {
  /** Find in the editor, from `useFind()`. */
  value: UseFind;
  /** The find bar's fields and buttons. */
  children?: ReactNode | undefined;
}

/** Hidden from the eye, not from a screen reader. */
const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

/**
 * A find bar: a search landmark holding the replacement text and announcing the count, with
 * `data-open`, `data-empty` and `data-invalid`. F6 moves focus between the text and the open bar,
 * as between a page's landmarks; Escape closes it and gives the text focus back.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ value: find, children, onKeyDown, render, ...props }, ref) {
  const say = usePhrase();
  const context = useMemo(() => ({ find }), [find]);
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

  // Say the count once typing pauses, rather than after every letter.
  const count = find.open ? countText(find, say) : "";
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(count), 300);
    return () => clearTimeout(timer);
  }, [count]);

  const view = useEditorView();
  const handle = keyHandler({
    Escape: () => find.close(),
    F6: () => view?.focus(),
    "Mod-g": find.next,
    "Shift-Mod-g": find.previous,
    "Mod-f": find.show,
  });
  const element = useRender({
    render,
    ref,
    state: { open: find.open, empty: !!find.query && !find.total, invalid: !!find.error },
    props: {
      role: "search",
      "aria-label": say("Find"),
      "data-slot": "find",
      ...props,
      onKeyDown: fieldKeyDown(onKeyDown, (e: KeyboardEvent<HTMLDivElement>) => {
        if (handle(view, e)) e.preventDefault();
      }),
      children: (
        <>
          {children}
          <span aria-live="polite" style={visuallyHidden}>
            {announced}
          </span>
        </>
      ),
    },
  });
  return <FindContext.Provider value={context}>{element}</FindContext.Provider>;
});

/** Props for `Find.Input` and `Find.ReplaceInput`. */
export type InputProps = Omit<useRender.ComponentProps<"input">, "value" | "defaultValue" | "onChange">;

/**
 * The find field. Enter goes to the next match and Shift-Enter to the previous. It takes focus,
 * with its text selected, when find opens and each time it is asked for (⌘F).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ onKeyDown, render, ...props }, ref) {
  const { find } = useFindContext("Input");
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
  const merged = useMergedRef(inputRef, ref);
  return useRender({
    render,
    ref: merged,
    state: { invalid: !!find.error },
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
      onChange: (e: ChangeEvent<HTMLInputElement>) => find.setQuery(e.currentTarget.value),
      onKeyDown: fieldKeyDown(onKeyDown, (e: KeyboardEvent<HTMLInputElement>) => {
        if (handle(view, e)) e.preventDefault();
      }),
    },
  });
});

/** The replacement field. Enter replaces the current match; ⌘Enter replaces them all. */
export const ReplaceInput = forwardRef<HTMLInputElement, InputProps>(function ReplaceInput({ onKeyDown, render, ...props }, ref) {
  const { find } = useFindContext("ReplaceInput");
  const say = usePhrase();
  const view = useEditorView();
  const handle = keyHandler({ Enter: find.replace, "Mod-Enter": find.replaceAll });
  return useRender({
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

/**
 * Where the current match is among them: "3 of 12", "No results", or nothing without a query.
 * `data-empty` while a query has no matches. The Root announces the same text.
 */
export const Count = forwardRef<HTMLSpanElement, useRender.ComponentProps<"span">>(function Count({ render, ...props }, ref) {
  const { find } = useFindContext("Count");
  const say = usePhrase();
  return useRender({
    render,
    ref,
    state: { empty: !!find.query && !find.total },
    defaultTagName: "span",
    props: { "data-slot": "find-count", ...props, children: countText(find, say) },
  });
});

/** Props for find's buttons: `Find.Next`, `Find.Close` and the rest. */
export type ButtonProps = Omit<useRender.ComponentProps<"button">, "disabled" | "type">;

interface ActionProps extends ButtonProps {
  slot: string;
  /** Its name, in English: a phrase. */
  label: string;
  disabled: boolean;
  action: () => void;
}

const Action = forwardRef<HTMLButtonElement, ActionProps>(function Action({ slot, label, disabled, action, onClick, render, ...props }, ref) {
  const say = usePhrase();
  return useRender({
    render,
    ref,
    state: { disabled },
    defaultTagName: "button",
    props: { type: "button", "aria-label": say(label), ...props, "data-slot": slot, disabled, onClick: defaultAction(onClick, action) },
  });
});

/** Goes to the next match, wrapping around. Disabled while there are none. */
export const Next = forwardRef<HTMLButtonElement, ButtonProps>(function Next(props, ref) {
  const { find } = useFindContext("Next");
  return <Action {...props} ref={ref} slot="find-next" label="Next match" disabled={!find.total} action={find.next} />;
});

/** Goes to the previous match, wrapping around. Disabled while there are none. */
export const Previous = forwardRef<HTMLButtonElement, ButtonProps>(function Previous(props, ref) {
  const { find } = useFindContext("Previous");
  return <Action {...props} ref={ref} slot="find-previous" label="Previous match" disabled={!find.total} action={find.previous} />;
});

/** Replaces the current match with the replacement text. Disabled while there are no matches, or the mode can't edit. */
export const Replace = forwardRef<HTMLButtonElement, ButtonProps>(function Replace(props, ref) {
  const { find } = useFindContext("Replace");
  return <Action {...props} ref={ref} slot="find-replace" label="Replace" disabled={!find.canReplace} action={find.replace} />;
});

/** Replaces every match, as one undoable change. Disabled while there are no matches, or the mode can't edit. */
export const ReplaceAll = forwardRef<HTMLButtonElement, ButtonProps>(function ReplaceAll(props, ref) {
  const { find } = useFindContext("ReplaceAll");
  return <Action {...props} ref={ref} slot="find-replace-all" label="Replace all" disabled={!find.canReplace} action={find.replaceAll} />;
});

/** Closes find and gives the text its focus back, with the current match selected. */
export const Close = forwardRef<HTMLButtonElement, ButtonProps>(function Close(props, ref) {
  const { find } = useFindContext("Close");
  return <Action {...props} ref={ref} slot="find-close" label="Close" disabled={false} action={() => find.close()} />;
});

/** Props for `Find.Toggle`. */
export interface ToggleProps extends Omit<ComponentProps<typeof TogglePrimitive>, "pressed" | "defaultPressed" | "onPressedChange" | "value"> {
  /** The option it turns on and off. */
  option: keyof FindOptions;
}

/** Each option's name. */
const optionNames = { caseSensitive: "Match case", wholeWord: "Match whole word", regex: "Use regular expression" } as const;

/** Turns an option on and off: Base UI's `Toggle`, with `aria-pressed`, and `data-pressed` and `data-selected` while on. */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(function Toggle({ option, ...props }, ref) {
  const { find } = useFindContext("Toggle");
  const say = usePhrase();
  const on = find.options[option];
  return (
    <TogglePrimitive
      aria-label={say(optionNames[option])}
      {...props}
      ref={ref}
      pressed={on}
      onPressedChange={(next) => find.setOption(option, next)}
      data-slot="find-toggle"
      data-option={option}
      data-selected={on || undefined}
    />
  );
});
