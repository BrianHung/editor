import { preventable, skipsEditorHandler, slotAttribute, stateAttributes, usePart } from "@editor-components/react/utils";
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import { type Command, isActive, mode, toggleBlockType, toggleMark, isDOMElement } from "@editor-components/core";
import { keepFocus, type PartDataAttributes, type PartProps, type PartState, useEditorState, useEditorView } from "@editor-components/react";
import type { Attrs } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { type ComponentProps, createContext, type FocusEvent, forwardRef, type KeyboardEvent, type MouseEvent, useCallback, useContext, useMemo } from "react";

/** Props for `Toolbar.Root`: Base UI's `Toolbar.Root`. */
export type RootProps = ComponentProps<typeof ToolbarPrimitive.Root>;

/** Props for `Toolbar.Group`: Base UI's `Toolbar.Group`. */
export type GroupProps = ComponentProps<typeof ToolbarPrimitive.Group>;

/** What Base UI's toolbar parts set: the toolbar's direction. */
const orientationAttribute = {
  /**
   * The toolbar's direction (set by Base UI).
   * @type {"horizontal" | "vertical"}
   */
  orientation: "data-orientation",
} as const;

/** Whether the part is inside a `Toolbar.Root`, whose arrows it joins. */
const InToolbar = createContext(false);

/** Whether a key or focus here belongs to a field (a link's URL, an editor) rather than to the toolbar. */
const inField = (target: EventTarget) =>
  isDOMElement(target) &&
  (("isContentEditable" in target && target.isContentEditable) || target.matches("input, textarea, select, [role=combobox], [role=textbox]"));

/**
 * A row of controls: Base UI's `Toolbar.Root`, so the arrow keys move between its buttons, Tab
 * leaves it, and coming back returns to the one last focused. Give it an `aria-label`. Keys typed
 * in a field inside it stay with the field, which keeps its text selection as it takes focus.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ onKeyDown, onFocus, ...props }, ref) {
  return (
    <InToolbar.Provider value>
      <ToolbarPrimitive.Root
        data-slot="toolbar"
        {...props}
        ref={ref}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement> & { preventBaseUIHandler: () => void }) => {
          onKeyDown?.(e);
          if (inField(e.target)) e.preventBaseUIHandler();
        }}
        onFocus={(e: FocusEvent<HTMLDivElement> & { preventBaseUIHandler: () => void }) => {
          onFocus?.(e);
          if (inField(e.target)) e.preventBaseUIHandler();
        }}
      />
    </InToolbar.Provider>
  );
});

export const RootDataAttributes = {
  ...slotAttribute,
  ...orientationAttribute,
  /** Present while the toolbar is disabled (set by Base UI). */
  disabled: "data-disabled",
} as const satisfies PartDataAttributes;

/** Controls that belong together, inside a `Root`: Base UI's `Toolbar.Group`, `role="group"`, named by its `aria-label`. */
export const Group = forwardRef<HTMLDivElement, GroupProps>(function Group(props, ref) {
  return <ToolbarPrimitive.Group data-slot="toolbar-group" {...props} ref={ref} />;
});

export const GroupDataAttributes = {
  ...slotAttribute,
  ...orientationAttribute,
  /** Present while the group is disabled (set by Base UI). */
  disabled: "data-disabled",
} as const satisfies PartDataAttributes;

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

/**
 * Runs a command on the view. Pressing it never takes focus or the selection from the text, so
 * the command acts on what is selected. When the command doesn't apply, or the mode can't edit
 * (`"comment"`, `"view"`) and it isn't `keepsDocument`, it is disabled but stays focusable
 * (`aria-disabled`), so the arrow keys still reach it, as WAI-ARIA's toolbar pattern recommends.
 * Inside a `Root` it is Base UI's `Toolbar.Button`; outside one, a plain button.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { command, active, keepsDocument = false, disabled: off, onMouseDown, onClick, render, className, style, ...props },
  ref,
) {
  const view = useEditorView();
  const inToolbar = useContext(InToolbar);
  // Asked, without dispatch, on every change, as prosemirror-menu's `enable` is.
  const runs = useEditorState(
    useCallback(
      (state: EditorState) => !command || ((keepsDocument || mode.isEditable(state)) && (typeof off === "function" ? !off(state) : command(state))),
      [command, off, keepsDocument],
    ),
  );
  const disabled = off === true || !runs;
  const state: ButtonState = { active: !!active, disabled };
  const own = {
    type: "button" as const,
    "data-slot": "toolbar-button",
    "aria-pressed": active,
    ...stateAttributes(state),
    ...props,
    className: typeof className === "function" ? className(state) : className,
    style: typeof style === "function" ? style(state) : style,
    "aria-disabled": disabled || undefined,
    onMouseDown: command ? keepFocus(onMouseDown) : onMouseDown,
    onClick(e: MouseEvent<HTMLButtonElement>) {
      onClick?.(preventable(e));
      if (!command || !view || view.isDestroyed || disabled || skipsEditorHandler(e)) return;
      command(view.state, view.dispatch, view);
      view.focus();
    },
  };
  const plain = usePart({ render, ref, state, enabled: !inToolbar, defaultTagName: "button", props: own });
  // Base UI's own button gives `render` its state; this one is the editor's.
  const drawn = typeof render === "function" ? (given: ComponentProps<"button">) => render({ ...given }, state) : render;
  return plain ?? <ToolbarPrimitive.Button {...own} ref={ref} render={drawn} disabled={disabled} focusableWhenDisabled />;
});

export const ButtonDataAttributes = {
  ...slotAttribute,
  /** Present while it shows as on. */
  active: "data-active",
  /** Present while its command can't apply, or the mode can't edit. */
  disabled: "data-disabled",
  ...orientationAttribute,
  /** Present inside a `Root`, where it stays focusable while disabled (set by Base UI). */
  focusable: "data-focusable",
} as const satisfies PartDataAttributes<ButtonState>;

/** Props for `Toolbar.Mark`. */
export interface MarkProps extends Omit<ButtonProps, "command" | "active"> {
  /** The mark's name in the schema: `"strong"`, `"em"`, `"code"`. */
  mark: string;
  /** The mark's attributes, to toggle one with these only. */
  attrs?: Attrs | undefined;
}

/** Toggles a mark, pressed while it is on the selection. */
export const Mark = forwardRef<HTMLButtonElement, MarkProps>(function Mark({ mark, attrs, ...props }, ref) {
  const active = useEditorState(useCallback((state: EditorState) => isActive(state, mark, attrs), [mark, attrs]));
  const command = useMemo(() => toggleMark(mark, attrs), [mark, attrs]);
  return <Button {...props} ref={ref} data-mark={mark} command={command} active={active} />;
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

/** Turns the selected blocks into a type, pressed while they are that type. */
export const Block = forwardRef<HTMLButtonElement, BlockProps>(function Block({ node, attrs, ...props }, ref) {
  const active = useEditorState(useCallback((state: EditorState) => isActive(state, node, attrs), [node, attrs]));
  const command = useMemo(() => toggleBlockType(node, attrs), [node, attrs]);
  return <Button {...props} ref={ref} data-block={node} command={command} active={active} />;
});

export const BlockDataAttributes = {
  ...ButtonDataAttributes,
  /** The node it sets. */
  block: "data-block",
} as const satisfies PartDataAttributes<ButtonState>;

/** Props for `Toolbar.Separator`: Base UI's `Toolbar.Separator`. */
export type SeparatorProps = ComponentProps<typeof ToolbarPrimitive.Separator>;

/** A line between groups of buttons: Base UI's `Toolbar.Separator`, across the toolbar's direction. */
export const Separator = forwardRef<HTMLDivElement, SeparatorProps>(function Separator(props, ref) {
  return <ToolbarPrimitive.Separator data-slot="toolbar-separator" {...props} ref={ref} />;
});

export const SeparatorDataAttributes = {
  ...slotAttribute,
  /**
   * The line's direction, across the toolbar's (set by Base UI).
   * @type {"horizontal" | "vertical"}
   */
  orientation: "data-orientation",
} as const satisfies PartDataAttributes;
