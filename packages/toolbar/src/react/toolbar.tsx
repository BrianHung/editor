import { mergePartProps, preventable, skipsEditorHandler, slotAttribute, usePart } from "@editor-components/react/utils";
import { blockTypeItem, type Command, markItem, type MenuItem, menuItemState, toggleBlockType } from "@editor-components/core";
import { keepFocus, type PartDataAttributes, type PartProps, type PartState, useEditorState } from "@editor-components/react";
import type { Attrs } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { createContext, forwardRef, type MouseEvent, useContext, useMemo } from "react";
import { useCommandState } from "./use-command-state";
import { type ToolbarOrientation, useToolbar } from "./use-toolbar";

/** A toolbar's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface RootState extends PartState {
  /** Which way its items run. */
  orientation: ToolbarOrientation;
}

/** Props for `Toolbar.Root`. */
export interface RootProps extends PartProps<"div", RootState> {
  /** Which way its items run: a row, or a column, as in a popover of options. Default `"horizontal"`. */
  orientation?: ToolbarOrientation | undefined;
  /** Whether the arrows go round from the last item to the first. Default true. */
  loop?: boolean | undefined;
}

/** Props for `Toolbar.Group`. */
export type GroupProps = PartProps<"div">;

/** The orientation of the toolbar a part is in, which a separator runs across. */
const Orientation = createContext<ToolbarOrientation>("horizontal");

/**
 * A row of controls, or a column (`orientation`, `data-orientation`): the arrow keys move between
 * its buttons, Tab leaves it, and coming back returns to the one last focused (`useToolbar`).
 * Give it an `aria-label`. Keys typed in a field inside it stay with the field.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ orientation = "horizontal", loop, render, ...props }, ref) {
  const { rootProps } = useToolbar({ orientation, loop });
  const drawn = usePart({
    render,
    ref,
    state: { orientation } satisfies RootState,
    props: mergePartProps({ "data-slot": "toolbar", ...rootProps }, props),
  });
  return <Orientation.Provider value={orientation}>{drawn}</Orientation.Provider>;
});

export const RootDataAttributes = {
  ...slotAttribute,
  /** Which way its items run. */
  orientation: "data-orientation",
} as const satisfies PartDataAttributes<RootState>;

/** Controls that belong together, inside a `Root`: `role="group"`, named by its `aria-label`. */
export const Group = forwardRef<HTMLDivElement, GroupProps>(function Group({ render, ...props }, ref) {
  return usePart({ render, ref, props: { role: "group", "data-slot": "toolbar-group", ...props } });
});

export const GroupDataAttributes = slotAttribute satisfies PartDataAttributes;

/** A toolbar button's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ButtonState extends PartState {
  /** It shows as on: `data-active`. */
  active: boolean;
  /** Its command doesn't apply now: `data-disabled`. */
  disabled: boolean;
}

/** Props for `Toolbar.Button`. */
export interface ButtonProps extends Omit<PartProps<"button", ButtonState>, "disabled"> {
  /**
   * Disabled whatever the command says, or a function of the state for where that isn't whenever
   * `command` doesn't apply: a clear-formatting button that stays on over text with nothing to clear
   * (keep it stable, as `command`). `false` never enables one that doesn't apply. Default:
   * disabled when `command`'s dry run fails.
   */
  disabled?: boolean | ((state: EditorState) => boolean) | undefined;
  /**
   * What it does: any ProseMirror command, disabled when it wouldn't apply. Without one it is only
   * one of the toolbar's controls, for what it renders: a menu's trigger.
   */
  command?: Command | undefined;
  /** Whether it shows as on (`aria-pressed`, `data-active`). Leave unset for a plain button. */
  active?: boolean | undefined;
  /**
   * The command leaves the document as it is (it comments, folds or selects), so it applies in a mode
   * that can't edit (`"comment"`, `"view"`) too. Otherwise such a mode disables it. Default false.
   */
  keepsDocument?: boolean | undefined;
}

interface ItemButtonProps extends Omit<ButtonProps, "command" | "active" | "keepsDocument" | "disabled"> {
  item: MenuItem;
  disabled: boolean;
}

/** A button for an item: its state from `useCommandState`, drawn as the part's own or as `render`. */
const ItemButton = forwardRef<HTMLButtonElement, ItemButtonProps>(function ItemButton({ item, disabled: off, onMouseDown, onClick, render, ...props }, ref) {
  const { active, enabled, buttonProps } = useCommandState(item);
  const disabled = off || !enabled;
  const state: ButtonState = { active, disabled };
  return usePart({
    render,
    ref,
    state,
    defaultTagName: "button",
    props: {
      "data-slot": "toolbar-button",
      "aria-keyshortcuts": buttonProps["aria-keyshortcuts"],
      ...props,
      type: "button",
      "aria-pressed": buttonProps["aria-pressed"],
      "aria-disabled": disabled || undefined,
      onMouseDown: keepFocus(onMouseDown),
      onClick(e: MouseEvent<HTMLButtonElement>) {
        onClick?.(preventable(e));
        if (!disabled && !skipsEditorHandler(e)) buttonProps.onClick(e);
      },
    },
  });
});

/** A button that is only one of the toolbar's controls: a menu's trigger. */
const trigger: MenuItem = { name: "", label: "", run: () => false, enable: () => true, keepsDocument: true };

/**
 * Runs a command on the view (`useCommandState`). Pressing it never takes focus or the selection
 * from the text, so the command acts on what is selected. When the command doesn't apply, or the
 * mode can't edit (`"comment"`, `"view"`) and it isn't `keepsDocument`, it is disabled but stays
 * focusable (`aria-disabled`), so the arrow keys still reach it, as WAI-ARIA's toolbar pattern recommends.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ command, active, keepsDocument, disabled, ...props }, ref) {
  const item = useMemo<MenuItem>(
    () =>
      command
        ? {
            name: "",
            label: "",
            run: command,
            enable: typeof disabled === "function" ? (state) => !disabled(state) : undefined,
            active: active === undefined ? undefined : () => active,
            keepsDocument,
          }
        : { ...trigger, active: active === undefined ? undefined : () => active },
    [command, disabled, active, keepsDocument],
  );
  return <ItemButton {...props} ref={ref} item={item} disabled={disabled === true} />;
});

export const ButtonDataAttributes = {
  ...slotAttribute,
  /** Present while it shows as on. */
  active: "data-active",
  /** Present while its command can't apply, or the mode can't edit. */
  disabled: "data-disabled",
} as const satisfies PartDataAttributes<ButtonState>;

/** Props for `Toolbar.Item`. */
export interface ItemProps extends Omit<ButtonProps, "command" | "active" | "keepsDocument"> {
  /** What it runs and when it is on: a feature's (`bold.item`), or one of `markItem`, `blockTypeItem`, `commandItem`. */
  item: MenuItem;
}

/** Runs an item (`useCommandState`): disabled while it doesn't apply, pressed while it is on; it renders nothing while the item isn't offered. */
export const Item = forwardRef<HTMLButtonElement, ItemProps>(function Item({ item, disabled, ...props }, ref) {
  const own = useMemo(() => withDisabled(item, disabled), [item, disabled]);
  const shown = useEditorState((state) => menuItemState(state, own).shown);
  return shown ? <ItemButton {...props} ref={ref} data-item={item.name} item={own} disabled={disabled === true} /> : null;
});

export const ItemDataAttributes = {
  ...ButtonDataAttributes,
  /** The item's name: `"bold"`. */
  item: "data-item",
} as const satisfies PartDataAttributes<ButtonState>;

/** Props for `Toolbar.Mark`. */
export interface MarkProps extends Omit<ButtonProps, "command" | "active"> {
  /** The mark's name in the schema: `"strong"`, `"em"`, `"code"`. */
  mark: string;
  /** The mark's attributes, to toggle one with these only. */
  attrs?: Attrs | undefined;
}

/** Toggles a mark (`markItem`), pressed while it is on the selection. */
export const Mark = forwardRef<HTMLButtonElement, MarkProps>(function Mark({ mark, attrs, keepsDocument, disabled, ...props }, ref) {
  const item = useMemo(() => withDisabled(markItem(mark, { label: "", attrs, keepsDocument }), disabled), [mark, attrs, keepsDocument, disabled]);
  return <ItemButton {...props} ref={ref} data-mark={mark} item={item} disabled={disabled === true} />;
});

export const MarkDataAttributes = {
  ...ButtonDataAttributes,
  /** The mark it toggles. */
  mark: "data-mark",
} as const satisfies PartDataAttributes<ButtonState>;

/** Props for `Toolbar.Block`. */
export interface BlockProps extends Omit<ButtonProps, "command" | "active"> {
  /** The textblock's name: `"heading"`, `"code_block"`. Pressed again, it turns back into a paragraph. */
  node: string;
  /** The node's attributes: `{ level: 2 }` for a second-level heading. */
  attrs?: Attrs | undefined;
}

/** Turns the selected blocks into a type (`blockTypeItem`), pressed while they are that type; pressed again, back to a paragraph. */
export const Block = forwardRef<HTMLButtonElement, BlockProps>(function Block({ node, attrs, keepsDocument, disabled, ...props }, ref) {
  const item = useMemo(
    () => withDisabled(blockTypeItem(node, { label: "", attrs, keepsDocument, run: toggleBlockType(node, attrs) }), disabled),
    [node, attrs, keepsDocument, disabled],
  );
  return <ItemButton {...props} ref={ref} data-block={node} item={item} disabled={disabled === true} />;
});

export const BlockDataAttributes = {
  ...ButtonDataAttributes,
  /** The node it sets. */
  block: "data-block",
} as const satisfies PartDataAttributes<ButtonState>;

/** `item`, disabled also where `disabled(state)` says. */
const withDisabled = (item: MenuItem, disabled: ButtonProps["disabled"]): MenuItem =>
  typeof disabled === "function" ? { ...item, enable: (state) => !disabled(state) } : item;

/** A separator's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface SeparatorState extends PartState {
  /** Which way it runs: across the toolbar, unless given. */
  orientation: ToolbarOrientation;
}

/** Props for `Toolbar.Separator`. */
export interface SeparatorProps extends PartProps<"div", SeparatorState> {
  /** Which way it runs. Default across the toolbar: upright in a row, level in a column. */
  orientation?: ToolbarOrientation | undefined;
}

/** A line between groups of buttons: `role="separator"`, `data-orientation`. */
export const Separator = forwardRef<HTMLDivElement, SeparatorProps>(function Separator({ orientation: given, render, ...props }, ref) {
  const across = useContext(Orientation) === "horizontal" ? "vertical" : "horizontal";
  const orientation = given ?? across;
  return usePart({
    render,
    ref,
    state: { orientation } satisfies SeparatorState,
    props: { role: "separator", "aria-orientation": orientation, "data-slot": "toolbar-separator", ...props },
  });
});

export const SeparatorDataAttributes = {
  ...slotAttribute,
  /** Which way it runs: across the toolbar, unless given. */
  orientation: "data-orientation",
} as const satisfies PartDataAttributes<SeparatorState>;
