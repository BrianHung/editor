import { autocompleteOf } from "@editor-components/autocomplete";
import { useAutocomplete, useCompletionList } from "@editor-components/autocomplete/react";
import { useEditorView } from "@editor-components/react";
import type { ShortcodeCompletion } from "@emoji-components/core";
import { useEmojiLabels, type EmojiSuggestionsAnchor, type UseEmojiSuggestionsReturnValue } from "emoji-components";
import { type MouseEvent, type PointerEvent, useCallback, useId, useMemo } from "react";
import { type EmojiCompletion, emojiStoreOf, insertEmoji } from "@editor-components/emoji";
import { useEditorEmojiStore } from "./use-editor-emoji-store";

const nowhere: EmojiSuggestionsAnchor = { getBoundingClientRect: () => new DOMRect(), contextElement: undefined };
const noRef = () => {};

/** `props` with `own` over them; where both have a handler, the caller's runs first. */
function merge<P extends object, O extends object>(props: P | undefined, own: O): P & O {
  const merged = Object.assign({}, props, own);
  for (const [name, handler] of Object.entries(own)) {
    const theirs: unknown = props && Reflect.get(props, name);
    if (typeof theirs === "function" && typeof handler === "function")
      Reflect.set(merged, name, (event: unknown) => {
        theirs(event);
        handler(event);
      });
  }
  return merged;
}

/** Options for `useEmojiMenu`. */
export interface UseEmojiMenuOptions {
  /**
   * The menu moves its own highlight and picks with its own keys, as emoji-components'
   * `EmojiPicker` grid does with `keyboardTarget` set to the editor's DOM: the autocomplete leaves
   * it the arrows, Enter and Tab, and keeps Escape (`setCompletionList`'s `ownKeys`). Pick with
   * `insert`.
   */
  ownKeys?: boolean;
}

/**
 * The `:` list from `useEmojiMenu`: the open state, query, emoji and highlight, with the prop getters
 * for the input, the list and each option. It is emoji-components' `useEmojiSuggestions` value, so
 * its `EmojiSuggestions` draws it as it is.
 */
export interface UseEmojiMenu extends UseEmojiSuggestionsReturnValue {}

/**
 * The `:` list as emoji-components' suggestion menus take it (`EmojiSuggestions`, or a menu of your
 * own over `useEmojiSuggestions`' return value), read from the editor's autocomplete: the emoji
 * `emojiCompletions` offers, the highlighted one, and an anchor at the `:`. Highlighting, picking and
 * dismissing go to the autocomplete, and its keys stay in the text: `onKeyDown` takes none. A grid
 * that navigates itself takes them instead, with `ownKeys`.
 *
 * Inside `Editor.Root`, call `useEmojiCompletions()` beside it to offer the emoji. For a view you
 * own, under `Editor.Provider`, put `defineEmoji()` and `defineAutocomplete({ sources: [emojiCompletions()] })`
 * in its state.
 */
export function useEmojiMenu({ ownKeys = false }: UseEmojiMenuOptions = {}): UseEmojiMenu {
  const view = useEditorView();
  const list = useAutocomplete<EmojiCompletion>();
  const labels = useEmojiLabels();
  useEditorEmojiStore();
  // The listbox the text's `aria-controls` and `aria-activedescendant` name, as `Autocomplete.Root` does.
  const id = useId();
  useCompletionList({ id, label: labels.suggestions, ownKeys });

  // The emoji among the options, and where each is in the list: another source may answer beside them.
  const { suggestions, at } = useMemo(() => {
    const suggestions: ShortcodeCompletion[] = [];
    const at: number[] = [];
    list.options.forEach((option, index) => {
      const emoji = option.completion.emoji;
      if (!emoji) return;
      suggestions.push({ record: emoji.record, shortcode: emoji.shortcode, match: emoji.match });
      at.push(index);
    });
    return { suggestions, at };
  }, [list.options]);
  const open = list.open && suggestions.length > 0;
  const highlightedIndex = at.indexOf(list.highlighted);
  const optionId = (index: number) => `${id}-${at[index]}`;

  const { highlight: highlightOption, accept, close } = list;
  const highlight = useCallback(
    (index: number) => {
      const option = at[index];
      if (option !== undefined) highlightOption(option);
    },
    [at, highlightOption],
  );
  const pick = useCallback(
    (index = highlightedIndex) => {
      const option = at[index];
      if (option !== undefined) accept(option);
    },
    [at, highlightedIndex, accept],
  );
  const insert = useCallback<UseEmojiMenu["insert"]>(
    (selection) => {
      if (!view || view.isDestroyed) return;
      const from = autocompleteOf(view.state)?.from;
      emojiStoreOf(view.state)?.select(selection.unified);
      insertEmoji(selection.emoji, from == null ? undefined : { from, to: view.state.selection.to })(view.state, view.dispatch);
      view.focus();
    },
    [view],
  );

  const target = list.anchor;
  const anchor = useMemo<EmojiSuggestionsAnchor>(
    () =>
      target
        ? {
            getBoundingClientRect: () => target.getBoundingClientRect(),
            get contextElement() {
              return target.contextElement;
            },
          }
        : nowhere,
    [target],
  );

  return {
    open,
    query: list.query,
    suggestions,
    highlightedIndex,
    anchor,
    highlight,
    pick,
    insert,
    dismiss: close,
    onKeyDown: () => false,
    getInputProps: (props) =>
      merge(props, {
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": open,
        "aria-controls": open ? id : undefined,
        "aria-activedescendant": open && highlightedIndex >= 0 ? optionId(highlightedIndex) : undefined,
        ref: noRef,
      } as const),
    getListProps: (props) =>
      merge(Object.assign({ "aria-label": labels.suggestions }, props), {
        id,
        role: "listbox",
        // A press in the list keeps the text's focus and selection.
        onMouseDown: (e: MouseEvent) => e.preventDefault(),
      } as const),
    getOptionProps: (index, props) =>
      merge(props, {
        id: optionId(index),
        role: "option",
        "aria-selected": index === highlightedIndex,
        "data-highlighted": index === highlightedIndex ? "" : undefined,
        onMouseDown: (e: MouseEvent) => {
          e.preventDefault();
          pick(index);
        },
        onPointerMove: (e: PointerEvent) => {
          // A real move, not the list scrolling under a still pointer.
          if (index !== highlightedIndex && (e.movementX || e.movementY)) highlight(index);
        },
      } as const),
  };
}
