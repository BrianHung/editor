import { announce } from "@react-aria/live-announcer";
import { defineKeymap, Priority, withPriority } from "@editor-components/core";
import { type FindOptions, openFind } from "@editor-components/find";
import { useEditorView, useExtension } from "@editor-components/react";
import { keydownHandler } from "prosemirror-keymap";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { mergeProps, useButton, useLandmark, useSearchField, useTextField, useToggleButton } from "react-aria";
import { useSearchFieldState, useToggleState } from "react-stately";
import { FindLabels } from "./labels";
import { focusField, type UseFind } from "./use-find";

interface FindContextValue {
  find: UseFind;
  replacement: string;
  setReplacement: (replacement: string) => void;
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
export interface RootProps extends ComponentPropsWithoutRef<"div"> {
  /** Find in the editor, from `useFind()`. */
  value: UseFind;
}

/**
 * A find bar: a search landmark that holds the replacement text for its parts and announces the
 * count ("3 of 12") as it changes. Inside it, Escape closes find and gives the text its focus back,
 * ⌘G and ⇧⌘G go to the next and previous match, and ⌘F selects the find field. While it is
 * mounted, ⌘F in the text focuses the field too.
 *
 * `data-open` while find is open, `data-empty` while a query has no matches, and `data-invalid`
 * while a regular expression doesn't compile.
 */
export function Root({ value: find, children, onKeyDown, ...props }: RootProps & { children?: ReactNode }) {
  const labels = useContext(FindLabels);
  const [replacement, setReplacement] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const { landmarkProps } = useLandmark({ role: "search", "aria-label": props["aria-label"] ?? labels.find, "aria-labelledby": props["aria-labelledby"] }, ref);
  const context = useMemo(() => ({ find, replacement, setReplacement }), [find, replacement]);
  // ⌘F in the text, with find already open, takes focus back to the field.
  const field = find.inputRef;
  useExtension(
    useMemo(
      () => withPriority(defineKeymap({ "Mod-f": (state, dispatch) => openFind()(state, dispatch) && (focusField(field.current), true) }), Priority.high),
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
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    if (handle(view, e)) e.preventDefault();
  };

  return (
    <FindContext.Provider value={context}>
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
    </FindContext.Provider>
  );
}

type KeyHandler = ((e: KeyboardEvent<HTMLInputElement>) => void) | undefined;

/**
 * A field's keys: the caller's first, then the part's own (`own` returns whether it took the key),
 * then React Aria's. Escape skips React Aria's, which would clear a search field, so it reaches
 * the Root and closes find.
 */
function keys(user: KeyHandler, aria: KeyHandler, own: (e: KeyboardEvent<HTMLInputElement>) => boolean) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    user?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.key === "Escape") return;
    if (own(e)) e.preventDefault();
    else aria?.(e);
  };
}

type InputProps = Omit<ComponentPropsWithoutRef<"input">, "value" | "defaultValue" | "onChange">;

/**
 * The find field. Enter goes to the next match and Shift-Enter to the previous. It takes focus,
 * with its text selected, when find opens and each time it is asked for (⌘F).
 */
export function Input(props: InputProps) {
  const { find } = useFindContext("Input");
  const labels = useContext(FindLabels);
  const ref = find.inputRef;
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
    <input
      {...mergeProps(props, inputProps)}
      ref={ref}
      data-slot="find-input"
      data-invalid={!!find.error || undefined}
      onKeyDown={keys(props.onKeyDown, inputProps.onKeyDown, (e) => {
        if (e.key !== "Enter" || !e.shiftKey) return false;
        find.previous();
        return true;
      })}
    />
  );
}

/** The replacement field. Enter replaces the current match; ⌘Enter replaces them all. */
export function ReplaceInput(props: InputProps) {
  const { find, replacement, setReplacement } = useFindContext("ReplaceInput");
  const view = useEditorView();
  const handle = keyHandler({ Enter: () => find.replace(replacement), "Mod-Enter": () => find.replaceAll(replacement) });
  const labels = useContext(FindLabels);
  const ref = useRef<HTMLInputElement>(null);
  const { inputProps } = useTextField(
    {
      "aria-label": props["aria-label"] ?? labels.replace,
      placeholder: props.placeholder ?? labels.replace,
      value: replacement,
      onChange: setReplacement,
      enterKeyHint: "done",
    },
    ref,
  );
  return (
    <input
      {...mergeProps(props, inputProps)}
      ref={ref}
      data-slot="find-replace-input"
      onKeyDown={keys(props.onKeyDown, inputProps.onKeyDown, (e) => handle(view, e))}
    />
  );
}

/**
 * Where the current match is among them: "3 of 12", "No results", or nothing without a query.
 * `data-empty` while a query has no matches. The Root announces the same text.
 */
export function Count(props: ComponentPropsWithoutRef<"span">) {
  const { find } = useFindContext("Count");
  const labels = useContext(FindLabels);
  return (
    <span data-slot="find-count" data-empty={(find.query && !find.total) || undefined} {...props}>
      {countText(find, labels)}
    </span>
  );
}

type ButtonProps = Omit<ComponentPropsWithoutRef<"button">, "onClick" | "disabled" | "type">;

function ActionButton({ slot, label, disabled, action, ...props }: ButtonProps & { slot: string; label: string; disabled: boolean; action: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { buttonProps } = useButton({ "aria-label": props["aria-label"] ?? label, isDisabled: disabled, onPress: action }, ref);
  return <button {...mergeProps(props, buttonProps)} ref={ref} data-slot={slot} data-disabled={disabled || undefined} />;
}

/** Goes to the next match, wrapping around. Disabled while there are none. */
export function Next(props: ButtonProps) {
  const { find } = useFindContext("Next");
  return <ActionButton {...props} slot="find-next" label={useContext(FindLabels).next} disabled={!find.total} action={find.next} />;
}

/** Goes to the previous match, wrapping around. Disabled while there are none. */
export function Previous(props: ButtonProps) {
  const { find } = useFindContext("Previous");
  return <ActionButton {...props} slot="find-previous" label={useContext(FindLabels).previous} disabled={!find.total} action={find.previous} />;
}

/** Replaces the current match with the replacement text. Disabled while there are no matches. */
export function Replace(props: ButtonProps) {
  const { find, replacement } = useFindContext("Replace");
  return <ActionButton {...props} slot="find-replace" label={useContext(FindLabels).replace} disabled={!find.total} action={() => find.replace(replacement)} />;
}

/** Replaces every match, as one undoable change. Disabled while there are no matches. */
export function ReplaceAll(props: ButtonProps) {
  const { find, replacement } = useFindContext("ReplaceAll");
  return (
    <ActionButton
      {...props}
      slot="find-replace-all"
      label={useContext(FindLabels).replaceAll}
      disabled={!find.total}
      action={() => find.replaceAll(replacement)}
    />
  );
}

/** Closes find and gives the text its focus back, with the current match selected. */
export function Close(props: ButtonProps) {
  const { find } = useFindContext("Close");
  return <ActionButton {...props} slot="find-close" label={useContext(FindLabels).close} disabled={false} action={() => find.close()} />;
}

/** Props for `Find.Toggle`. */
export interface ToggleProps extends ButtonProps {
  /** The option it turns on and off. */
  option: keyof FindOptions;
}

/** Turns an option on and off: a toggle button, with `aria-pressed` and `data-selected` while on. */
export function Toggle({ option, ...props }: ToggleProps) {
  const { find } = useFindContext("Toggle");
  const labels = useContext(FindLabels);
  const ref = useRef<HTMLButtonElement>(null);
  const on = find.options[option];
  const state = useToggleState({ isSelected: on, onChange: (next) => find.setOption(option, next) });
  const { buttonProps, isSelected } = useToggleButton({ "aria-label": props["aria-label"] ?? labels[option] }, state, ref);
  return <button {...mergeProps(props, buttonProps)} ref={ref} data-slot="find-toggle" data-option={option} data-selected={isSelected || undefined} />;
}
