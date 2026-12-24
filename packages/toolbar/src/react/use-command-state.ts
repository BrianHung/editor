import {
  ariaKeyShortcuts,
  type ChangeSource,
  type Command,
  markSource,
  type MenuItem,
  menuItemKeys,
  type MenuItemState,
  menuItemState,
} from "@editor-components/core";
import { keepFocus, useEditorState, useEditorView } from "@editor-components/react";
import { shallowEqual, stateAttributes } from "@editor-components/react/utils";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type MouseEvent, type MouseEventHandler, useMemo } from "react";

/** What a button for an item is given: its state as ARIA and `data-*`, a press that keeps focus in the text, and a click that runs it. */
export interface CommandButtonProps {
  type: "button";
  "aria-pressed": boolean | undefined;
  "aria-disabled": true | undefined;
  "aria-keyshortcuts": string | undefined;
  "data-active": string | undefined;
  "data-disabled": string | undefined;
  onMouseDown: MouseEventHandler<HTMLElement>;
  onClick: (event: MouseEvent<HTMLElement>) => void;
}

/** An item's state now, with a way to run it and the props for a button that does. */
export interface CommandState extends MenuItemState {
  /** Run it, if it applies, marked as made from `source`, and give focus back to the text. Whether it ran. */
  run(source?: ChangeSource): boolean;
  /** Spread on its button. Its handlers are the item's own: put yours first with the part's `mergePartProps`, or call `run` from them. */
  buttonProps: CommandButtonProps;
}

interface Flags extends MenuItemState {
  keys: string | undefined;
  /** Whether it shows as on or off at all: a plain command has no `active`, and no `aria-pressed`. */
  toggles: boolean;
}

const flagsOf = (state: EditorState, item: MenuItem): Flags => {
  const keys = menuItemKeys(state, item);
  return { ...menuItemState(state, item), keys: keys.length ? ariaKeyShortcuts(keys) : undefined, toggles: !!item.active };
};

function run(view: EditorView | null, item: MenuItem, source?: ChangeSource): boolean {
  if (!view || view.isDestroyed || !menuItemState(view.state, item).enabled) return false;
  const ran = item.run(view.state, source ? (tr) => view.dispatch(markSource(tr, source)) : view.dispatch, view);
  view.focus();
  return ran;
}

const keepTextFocus = keepFocus<HTMLElement>();

function commandState(view: EditorView | null, item: MenuItem, { keys, toggles, ...flags }: Flags): CommandState {
  const press = (source?: ChangeSource) => run(view, item, source);
  return {
    ...flags,
    run: press,
    buttonProps: {
      type: "button",
      "aria-pressed": toggles ? flags.active : undefined,
      // Disabled but still focusable, so the arrow keys reach it, as WAI-ARIA's toolbar pattern recommends.
      "aria-disabled": flags.enabled ? undefined : true,
      "aria-keyshortcuts": keys,
      ...(stateAttributes({ active: flags.active, disabled: !flags.enabled }) as { "data-active": string | undefined; "data-disabled": string | undefined }),
      onMouseDown: keepTextFocus,
      // A click from Enter or Space has no pointer behind it.
      onClick: (event) => void press({ reason: event.detail === 0 ? "keyboard" : "pointer", event: event.nativeEvent }),
    },
  };
}

/** An item not yet asked: one list's flags are made from the same items, so only for the type. */
const OFF: Flags = { shown: false, enabled: false, active: false, keys: undefined, toggles: false };

const sameFlags = (a: readonly Flags[], b: readonly Flags[]) => a.length === b.length && a.every((flags, i) => shallowEqual(flags, b[i]));

/** A command as an item, for `useCommandState(command, options)`. */
const asItem = (target: MenuItem | Command, options: Partial<MenuItem> | undefined): MenuItem =>
  typeof target === "function" ? { name: "", label: "", ...options, run: target } : options ? { ...target, ...options } : target;

/**
 * One item's state for a button of your own: whether it is offered, applies and is on, re-rendering
 * only when one of those flips, and `buttonProps` that give it to the button. Give it an item
 * (`bold.item`, `markItem(…)`), or any command with what `MenuItem` adds (`{ active }`).
 *
 * ```tsx
 * const bold = useCommandState(bold.item);
 * <button {...bold.buttonProps}>Bold</button>
 * ```
 */
export function useCommandState(target: MenuItem | Command, options?: Partial<MenuItem>): CommandState {
  const view = useEditorView();
  // Options given inline are new each render, which only means the item is asked again.
  const item = useMemo(() => asItem(target, options), [target, options]);
  const flags = useEditorState((state: EditorState) => flagsOf(state, item), shallowEqual);
  return useMemo(() => commandState(view, item, flags), [view, item, flags]);
}

/** An item and its state now, as `useMenuItems` gives each. */
export interface MenuItemWithState extends CommandState {
  /** The item: its `name`, `label`, `icon` and the rest. */
  item: MenuItem;
}

/**
 * Each of `items` with its state now (offered, applies, on), how to run it and its button's props:
 * a list from a feature (`blockItemsOf`, `[bold.item, italic.item]`) for a toolbar or a menu you draw.
 * It re-renders only when some item's `shown`, `enabled` or `active` flips. Leave out what isn't
 * `shown`, as prosemirror-menu does.
 */
export function useMenuItems(items: readonly MenuItem[]): readonly MenuItemWithState[] {
  const view = useEditorView();
  const flags = useEditorState((state: EditorState) => items.map((item) => flagsOf(state, item)), sameFlags);
  return useMemo(() => items.map((item, i) => ({ ...commandState(view, item, flags[i] ?? OFF), item })), [view, items, flags]);
}
