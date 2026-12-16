import { announce } from "@react-aria/live-announcer";
import { defineKeymap, isComposingKey, Priority, withPriority } from "@editor-components/core";
import { type FindOptions, openFind } from "@editor-components/find";
import { useEditorView, useExtension, Part, type PartProps } from "@editor-components/react";
import { keydownHandler } from "prosemirror-keymap";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, forwardRef, type KeyboardEvent, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { mergeProps, mergeRefs, useButton, useLandmark, useObjectRef, useSearchField, useTextField, useToggleButton } from "react-aria";
import { useSearchFieldState, useToggleState } from "react-stately";
import { type FindLabels, useFindLabels } from "./labels";
import { focusField, type UseFind } from "./use-find";

interface FindContextValue {
  find: UseFind;
}

const FindContext = createContext<FindContextValue | null>(null);

function useFindContext(part: string): FindContextValue {
  const value = useContext(FindContext);
  if (!value) throw new Error(`<Find.${part}> must be inside <Find.Root>.`);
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

/** The count as the labels read it, or nothing when there is no query. */
function countText({ query, current, total }: UseFind, labels: FindLabels) {
  return query ? labels.count(current + 1, total) : "";
}

/** Props for `Find.Root`. */
export interface RootProps extends PartProps<"div"> {
  /** Find in the editor, from `useFind()`. */
  value: UseFind;
  /** The find bar's fields and buttons. */
  children?: ReactNode;
}

/**
 * A find bar: a search landmark holding the replacement text and announcing the count, with
 * `data-open`, `data-empty` and `data-invalid`.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ value: find, children, onKeyDown, render, ...props }, forwarded) {
  const labels = useFindLabels();
  const ref = useObjectRef(forwarded);
  const { landmarkProps } = useLandmark({ role: "search", "aria-label": props["aria-label"] ?? labels.find, "aria-labelledby": props["aria-labelledby"] }, ref);
  const context = useMemo(() => ({ find }), [find]);
  // ⌘F in the text, with find already open, takes focus back to the field.
  const field = find.inputRef;
  useExtension(
    useMemo(
      () =>
        withPriority(
          defineKeymap({
            "Mod-f": (state, dispatch) => {
              if (!openFind(state, dispatch)) return false;
              if (dispatch) focusField(field.current);
              return true;
            },
          }),
          Priority.high,
        ),
      [field],
    ),
  );

  // Say the count once typing pauses, rather than after every letter.
  const message = find.open ? countText(find, labels) : "";
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => announce(message, "polite"), 300);
    return () => clearTimeout(timer);
  }, [message]);

  const view = useEditorView();
  const handle = keyHandler({ Escape: () => find.close(), "Mod-g": find.next, "Shift-Mod-g": find.previous, "Mod-f": find.show });
  const keyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (isComposingKey(e.nativeEvent) || e.defaultPrevented) return;
    if (handle(view, e)) e.preventDefault();
  };

  return (
    <FindContext.Provider value={context}>
      <Part render={render}>
        <div
          role="search"
          data-slot="find"
          data-open={find.open || undefined}
          data-empty={(find.query && !find.total) || undefined}
          data-invalid={!!find.error || undefined}
          {...mergeProps(props, landmarkProps)}
          ref={ref}
          onKeyDown={keyDown}
        >
          {children}
        </div>
      </Part>
    </FindContext.Provider>
  );
});

type KeyHandler = ((e: KeyboardEvent<HTMLInputElement>) => void) | undefined;

/**
 * A field's keys: the caller's first, then the part's own (`own` returns whether it took the key),
 * then React Aria's. Escape skips React Aria's, which would clear a search field, so it reaches
 * the Root and closes find.
 */
function keys(user: KeyHandler, aria: KeyHandler, own: (e: KeyboardEvent<HTMLInputElement>) => boolean) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    user?.(e);
    if (isComposingKey(e.nativeEvent) || e.defaultPrevented || e.key === "Escape") return;
    if (own(e)) e.preventDefault();
    else aria?.(e);
  };
}

/** Props for `Find.Input` and `Find.ReplaceInput`. */
export type InputProps = Omit<PartProps<"input">, "value" | "defaultValue" | "onChange">;

/**
 * The find field. Enter goes to the next match and Shift-Enter to the previous. It takes focus,
 * with its text selected, when find opens and each time it is asked for (⌘F).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ render, ...props }, forwarded) {
  const { find } = useFindContext("Input");
  const labels = useFindLabels();
  // Typed as a plain holder: React 18's types take no ref object of `T | null` where a ref of `T` goes.
  const ref: { current: HTMLInputElement | null } = find.inputRef;
  const refs = useMemo(() => mergeRefs<HTMLInputElement>(ref, forwarded), [ref, forwarded]);
  // The field keeps its own text, so typing never waits on the editor; the editor's query wins
  // when it changes from elsewhere (⌘F with text selected).
  const [text, setText] = useState(find.query);
  useLayoutEffect(() => setText(find.query), [find.query]);
  const change = (value: string) => {
    setText(value);
    find.setQuery(value);
  };
  const state = useSearchFieldState({ value: text, onChange: change });
  const { inputProps } = useSearchField(
    {
      "aria-label": props["aria-label"] ?? labels.find,
      placeholder: props.placeholder ?? labels.find,
      value: text,
      onChange: change,
      onSubmit: () => find.next(),
      isInvalid: !!find.error,
      enterKeyHint: "search",
    },
    state,
    ref,
  );

  // When find opens, or the field mounts with it open (a bar that shows only then).
  const { open } = find;
  useEffect(() => {
    if (open) focusField(ref.current);
  }, [open, ref]);

  return (
    <Part render={render}>
      <input
        {...mergeProps(props, inputProps)}
        ref={refs}
        data-slot="find-input"
        data-invalid={!!find.error || undefined}
        onKeyDown={keys(props.onKeyDown, inputProps.onKeyDown, (e) => {
          if (e.key !== "Enter" || !e.shiftKey) return false;
          find.previous();
          return true;
        })}
      />
    </Part>
  );
});

/** The replacement field. Enter replaces the current match; ⌘Enter replaces them all. */
export const ReplaceInput = forwardRef<HTMLInputElement, InputProps>(function ReplaceInput({ render, ...props }, forwarded) {
  const { find } = useFindContext("ReplaceInput");
  const view = useEditorView();
  const handle = keyHandler({ Enter: find.replace, "Mod-Enter": find.replaceAll });
  const labels = useFindLabels();
  const ref = useObjectRef(forwarded);
  const { inputProps } = useTextField(
    {
      "aria-label": props["aria-label"] ?? labels.replace,
      placeholder: props.placeholder ?? labels.replace,
      value: find.replacement,
      onChange: find.setReplacement,
      enterKeyHint: "done",
    },
    ref,
  );
  return (
    <Part render={render}>
      <input
        {...mergeProps(props, inputProps)}
        ref={ref}
        data-slot="find-replace-input"
        onKeyDown={keys(props.onKeyDown, inputProps.onKeyDown, (e) => handle(view, e))}
      />
    </Part>
  );
});

/**
 * Where the current match is among them: "3 of 12", "No results", or nothing without a query.
 * `data-empty` while a query has no matches. The Root announces the same text.
 */
export const Count = forwardRef<HTMLSpanElement, PartProps<"span">>(function Count({ render, ...props }, ref) {
  const { find } = useFindContext("Count");
  const labels = useFindLabels();
  return (
    <Part render={render}>
      <span data-slot="find-count" data-empty={(find.query && !find.total) || undefined} {...props} ref={ref}>
        {countText(find, labels)}
      </span>
    </Part>
  );
});

/** Props for find's buttons: `Find.Next`, `Find.Close` and the rest. */
export type ButtonProps = Omit<PartProps<"button">, "onClick" | "disabled" | "type">;

const ActionButton = forwardRef<HTMLButtonElement, ButtonProps & { slot: string; label: string; disabled: boolean; action: () => void }>(function ActionButton(
  { slot, label, disabled, action, render, ...props },
  forwarded,
) {
  const ref = useObjectRef(forwarded);
  const { buttonProps } = useButton({ "aria-label": props["aria-label"] ?? label, isDisabled: disabled, onPress: action }, ref);
  return (
    <Part render={render}>
      <button {...mergeProps(props, buttonProps)} ref={ref} data-slot={slot} data-disabled={disabled || undefined} />
    </Part>
  );
});

/** Goes to the next match, wrapping around. Disabled while there are none. */
export const Next = forwardRef<HTMLButtonElement, ButtonProps>(function Next(props, ref) {
  const { find } = useFindContext("Next");
  return <ActionButton {...props} ref={ref} slot="find-next" label={useFindLabels().next} disabled={!find.total} action={find.next} />;
});

/** Goes to the previous match, wrapping around. Disabled while there are none. */
export const Previous = forwardRef<HTMLButtonElement, ButtonProps>(function Previous(props, ref) {
  const { find } = useFindContext("Previous");
  return <ActionButton {...props} ref={ref} slot="find-previous" label={useFindLabels().previous} disabled={!find.total} action={find.previous} />;
});

/** Replaces the current match with the replacement text. Disabled while there are no matches, or the mode can't edit. */
export const Replace = forwardRef<HTMLButtonElement, ButtonProps>(function Replace(props, ref) {
  const { find } = useFindContext("Replace");
  return <ActionButton {...props} ref={ref} slot="find-replace" label={useFindLabels().replace} disabled={!find.canReplace} action={find.replace} />;
});

/** Replaces every match, as one undoable change. Disabled while there are no matches, or the mode can't edit. */
export const ReplaceAll = forwardRef<HTMLButtonElement, ButtonProps>(function ReplaceAll(props, ref) {
  const { find } = useFindContext("ReplaceAll");
  return <ActionButton {...props} ref={ref} slot="find-replace-all" label={useFindLabels().replaceAll} disabled={!find.canReplace} action={find.replaceAll} />;
});

/** Closes find and gives the text its focus back, with the current match selected. */
export const Close = forwardRef<HTMLButtonElement, ButtonProps>(function Close(props, ref) {
  const { find } = useFindContext("Close");
  return <ActionButton {...props} ref={ref} slot="find-close" label={useFindLabels().close} disabled={false} action={() => find.close()} />;
});

/** Props for `Find.Toggle`. */
export interface ToggleProps extends ButtonProps {
  /** The option it turns on and off. */
  option: keyof FindOptions;
}

/** Turns an option on and off: a toggle button, with `aria-pressed` and `data-selected` while on. */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(function Toggle({ option, render, ...props }, forwarded) {
  const { find } = useFindContext("Toggle");
  const labels = useFindLabels();
  const ref = useObjectRef(forwarded);
  const on = find.options[option];
  const state = useToggleState({ isSelected: on, onChange: (next) => find.setOption(option, next) });
  const { buttonProps, isSelected } = useToggleButton({ "aria-label": props["aria-label"] ?? labels[option] }, state, ref);
  return (
    <Part render={render}>
      <button {...mergeProps(props, buttonProps)} ref={ref} data-slot="find-toggle" data-option={option} data-selected={isSelected || undefined} />
    </Part>
  );
});
