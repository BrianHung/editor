import { emoji, type EmojiCompletion, type EmojiCompletionsOptions } from "@editor-components/emoji";
import { useEditorView, useEditorState, useCompartment, useExtension } from "@editor-components/react";
import { type EmojiPickerRootProps, EmojiPicker as Parts, useEmojiLabels, useEmojiStore } from "emoji-components";
import type { EditorView } from "prosemirror-view";
import { forwardRef, type MouseEvent, type PointerEvent, useCallback, useId, useMemo, useEffect, useSyncExternalStore } from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { CompletionContext, autocompletion, completionSource } from "@editor-components/autocomplete";
import { type UseAutocomplete, useAutocomplete, useCompletionList } from "@editor-components/autocomplete/react";
import type { EmojiSelection, KeyLike, ShortcodeCompletion, EmojiStore } from "@emoji-components/core";
import type { EditorState } from "prosemirror-state";
import { emojiStoreOf, emojiConfig, suppliedStore, emojiCompletionConfig, emojiCompletionsEnabled, emojiCompletionSource, listOptions } from "#internal";
import { facetValue } from "@editor-components/core";

/**
 * The emoji data this editor uses: the store `emoji({ store })` was given, else
 * emoji-components' store (an `EmojiProvider`'s, or its shared one), which it supplies to the
 * editor as it mounts, so the `:shortcode:` rule, the `:` list and the picker share a skin tone and
 * frequently used emoji. Re-renders when the data loads. The editor loads it, when `emoji`
 * says; drawn with no view (`Editor.Static`), this does.
 */
export function useEditorEmojiStore(): EmojiStore {
  const view = useEditorView();
  const context = useEmojiStore();
  const store = useEditorState(emojiStoreOf) ?? context;
  useCompartment(
    suppliedStore,
    useMemo(() => emojiConfig.of({ store: context, lazy: undefined }), [context]),
  );
  useEffect(() => {
    if (!view) store.load().catch(() => {});
  }, [view, store]);
  useSyncExternalStore(store.subscribe, store.version, store.version);
  return store;
}

/** The `:` the cursor is after and the query typed since, as the emoji source reads them: another source's list may start earlier. */
const colonAt = (state: EditorState) => new CompletionContext(state, state.selection.head, false).trigger(":");

/** Where the menu is drawn from: the `:`. */
export interface EmojiMenuAnchor {
  getBoundingClientRect(): DOMRect;
  readonly contextElement: Element | undefined;
}

const nowhere: EmojiMenuAnchor = { getBoundingClientRect: () => new DOMRect(), contextElement: undefined };
const noRef = () => {};

/**
 * `props` with `own` over them, as Base UI merges them: where both have a handler, both run. A ref
 * isn't merged, so the caller's stays over `own`'s placeholder.
 */
const merge = <P extends object, O extends object>(props: P | undefined, own: O): P & O => {
  const merged = mergeProps(props ?? {}, own) as P & O;
  return props && "ref" in props ? { ...merged, ref: props.ref } : merged;
};

/** Options for `useEmojiMenu`. */
export interface UseEmojiMenuOptions {
  /**
   * The menu moves its own highlight and picks with its own keys, as emoji-components'
   * `EmojiPicker` grid does with `keyboardTarget` set to the editor's DOM: the autocomplete leaves
   * it the arrows, Enter and Tab, and keeps Escape (`autocompletion.setList`'s `ownKeys`). Pick with
   * `insert`.
   */
  ownKeys?: boolean | undefined;
}

/**
 * The `:` list from `useEmojiMenu`: the open state, query, emoji and highlight, with the prop getters
 * for the input, the list and each option. It has the shape of emoji-components'
 * `useEmojiSuggestions` value, so its `EmojiSuggestions` draws it as it is.
 */
export interface UseEmojiMenu {
  open: boolean;
  /** What is typed after the `:`. */
  query: string;
  /** The emoji offered, each with where the query is in its shortcode. */
  suggestions: readonly ShortcodeCompletion[];
  /** The highlighted one's index in `suggestions`, or -1. */
  highlightedIndex: number;
  anchor: EmojiMenuAnchor;
  highlight(index: number): void;
  /** Put in the one at `index`, the highlighted one by default, in place of the `:` and query. */
  pick(index?: number): void;
  /** Put in an emoji picked elsewhere (a picker grid), in place of the `:` and query. */
  insert(selection: EmojiSelection): void;
  dismiss(): void;
  /** Takes no keys: they stay with the editor. */
  onKeyDown(event: KeyLike): boolean;
  getInputProps<P extends object = object>(
    props?: P,
  ): P & {
    role: "combobox";
    "aria-autocomplete": "list";
    "aria-expanded": boolean;
    "aria-controls": string | undefined;
    "aria-activedescendant": string | undefined;
    ref: (node: HTMLElement | null) => void;
  };
  getListProps<P extends object = object>(props?: P): P & { id: string; role: "listbox"; onMouseDown: (event: MouseEvent) => void };
  getOptionProps<P extends object = object>(
    index: number,
    props?: P,
  ): P & {
    id: string;
    role: "option";
    "aria-selected": boolean;
    "data-highlighted": "" | undefined;
    onMouseDown: (event: MouseEvent) => void;
    onPointerMove: (event: PointerEvent) => void;
  };
}

/**
 * The `:` list as emoji-components' suggestion menus take it: the emoji offered, the highlighted
 * one, and an anchor at the `:`.
 */
export function useEmojiMenu({ ownKeys = false }: UseEmojiMenuOptions = {}): UseEmojiMenu {
  const view = useEditorView();
  const list = useAutocomplete<EmojiCompletion>();
  const query = useEditorState((state) => colonAt(state)?.query ?? "");
  const labels = useEmojiLabels();
  useEditorEmojiStore();
  // The listbox the text's `aria-controls` and `aria-activedescendant` name, as `Autocomplete.Root` does.
  const id = useId();
  useCompletionList({ id, label: labels.suggestions, ownKeys });

  // The emoji among the options, and where each is in the list: another source may answer beside them.
  const { suggestions, at } = useMemo(() => emojiOptions(list.options), [list.options]);
  const open = list.open && suggestions.length > 0;
  const highlightedIndex = at.indexOf(list.highlighted);
  const optionId = (index: number) => autocompletion.optionId(id, list, at[index] ?? -1);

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
      const at = colonAt(view.state);
      emojiStoreOf(view.state)?.select(selection.unified);
      emoji.insert(selection.emoji, at ? { from: at.from, to: view.state.selection.to } : undefined)(view.state, view.dispatch);
      view.focus();
    },
    [view],
  );

  const target = list.anchor;
  const anchor = useMemo<EmojiMenuAnchor>(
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
    query,
    suggestions,
    highlightedIndex,
    anchor,
    highlight,
    pick,
    insert,
    dismiss: close,
    onKeyDown: () => false,
    ...propGetters({ id, open, highlightedIndex, optionId, label: labels.suggestions, pick, highlight }),
  };
}

/** The emoji among the options, and where each is in the list: another source may answer beside them. */
function emojiOptions(options: UseAutocomplete<EmojiCompletion>["options"]) {
  const suggestions: ShortcodeCompletion[] = [];
  const at: number[] = [];
  options.forEach((option, index) => {
    const emoji = option.completion.emoji;
    if (!emoji) return;
    suggestions.push({ record: emoji.record, shortcode: emoji.shortcode, match: emoji.match });
    at.push(index);
  });
  return { suggestions, at };
}

/** The text's, the list's and each option's ARIA and handlers, as a combobox and its listbox. */
function propGetters({
  id,
  open,
  highlightedIndex,
  optionId,
  label,
  pick,
  highlight,
}: {
  id: string;
  open: boolean;
  highlightedIndex: number;
  optionId: (index: number) => string;
  label: string;
  pick: (index: number) => void;
  highlight: (index: number) => void;
}): Pick<UseEmojiMenu, "getInputProps" | "getListProps" | "getOptionProps"> {
  return {
    getInputProps: (props) =>
      merge(props, {
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": open,
        "aria-controls": open ? id : undefined,
        "aria-activedescendant": open && highlightedIndex >= 0 ? optionId(highlightedIndex) : undefined,
        // The editor is the input: there is no element of ours to attach.
        ref: noRef,
      } as const),
    getListProps: (props) =>
      merge(Object.assign({ "aria-label": label }, props), {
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

/** Options for `useEmojiCompletions`: `emojiCompletions`' own. */
export type UseEmojiCompletionsOptions = EmojiCompletionsOptions;

/** The source the hook adds, one for every component that calls it, so two add it once. */
const added = emojiCompletionSource();
const addedCompletions = completionSource.of(added);

/** The editor's owner put `emojiCompletions()` in its state: the hook adds none of its own. */
const ownedByEditor = (state: EditorState) => facetValue(state, emojiCompletionsEnabled);

/**
 * Offer the `:` completions while the component is mounted, supplying emoji-components' store to
 * the editor and configuring the list with `options`.
 */
export function useEmojiCompletions({ limit, minQuery, matchBy, rank, keywords }: UseEmojiCompletionsOptions = {}): void {
  useEditorEmojiStore();
  useCompartment(
    listOptions,
    useMemo(() => emojiCompletionConfig.of({ limit, minQuery, matchBy, rank, keywords }), [limit, minQuery, matchBy, rank, keywords]),
  );
  useExtension(useEditorState(ownedByEditor) ? null : addedCompletions);
}

/**
 * emoji-components' picker root, inserting what is picked into the editor it is inside. Compose it
 * from the other `EmojiPicker` parts: `SearchInput`, `CategoryNav`, `Viewport`, `SkinTone`, `Preview`.
 */
const Root = forwardRef<HTMLElement, EmojiPicker.RootProps>(function EmojiPickerRoot({ frequent = 16, onSelect, ...props }, ref) {
  const view = useEditorView();
  useEditorEmojiStore();
  return (
    <Parts.Root
      {...props}
      ref={ref}
      frequent={frequent}
      onSelect={(selection) => {
        if (!view || !selection.emoji) return;
        if (onSelect) onSelect(selection, view);
        else emoji.insert(selection.emoji)(view.state, view.dispatch);
        view.focus();
      }}
    />
  );
});

/** emoji-components' `EmojiPicker` parts, with a `Root` that inserts into the editor. */
export const EmojiPicker: Omit<typeof Parts, "Root"> & { Root: typeof Root } = { ...Parts, Root };

// The parts' props by name, as every package's parts have them: `EmojiPicker.RootProps`.
export declare namespace EmojiPicker {
  /** Props for `EmojiPicker.Root`. */
  interface RootProps extends Omit<EmojiPickerRootProps, "onSelect" | "frequent"> {
    /**
     * A "Frequently used" section first, of the emoji picked most and most recently here, in the `:`
     * menu and by `:shortcode:`: how many it shows, which ones, or `false` to leave it out. Defaults to
     * 16. emoji-components keeps them in `localStorage`; wrap the editor in its `EmojiProvider` with
     * `frequents` and `onFrequentsChange` to keep them elsewhere.
     */
    frequent?: EmojiPickerRootProps["frequent"] | undefined;
    /** Do what was picked. Defaults to inserting the emoji at the editor's selection. */
    onSelect?: ((selection: EmojiSelection, view: EditorView) => void) | undefined;
  }
}
