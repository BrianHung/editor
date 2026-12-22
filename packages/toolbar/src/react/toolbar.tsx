import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import { useRender } from "@base-ui/react/use-render";
import { type Command, isActive, mode, toggleBlockType, toggleMark } from "@editor-components/core";
import { isDOMElement } from "@editor-components/core/internal";
import { keepFocus, useEditorState, useEditorView } from "@editor-components/react";
import type { Attrs } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { type ComponentProps, createContext, type FocusEvent, forwardRef, type KeyboardEvent, type MouseEvent, useCallback, useContext, useMemo } from "react";

/** Props for `Toolbar.Root`: Base UI's `Toolbar.Root`. */
export type RootProps = ComponentProps<typeof ToolbarPrimitive.Root>;

/** Props for `Toolbar.Group`: Base UI's `Toolbar.Group`. */
export type GroupProps = ComponentProps<typeof ToolbarPrimitive.Group>;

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

/** Controls that belong together, inside a `Root`: Base UI's `Toolbar.Group`, `role="group"`, named by its `aria-label`. */
export const Group = forwardRef<HTMLDivElement, GroupProps>(function Group(props, ref) {
  return <ToolbarPrimitive.Group data-slot="toolbar-group" {...props} ref={ref} />;
});

/** Props for `Toolbar.Button`. */
export interface ButtonProps extends Omit<useRender.ComponentProps<"button">, "disabled"> {
  /** Disabled whatever the command says; `false` never enables one that doesn't apply. */
  disabled?: boolean | undefined;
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
  /**
   * Whether it is enabled, where that isn't whenever `command` applies: a clear-formatting button
   * that stays on over text with nothing to clear. Keep it stable, as `command`. Default: `command`'s dry run.
   */
  enabled?: ((state: EditorState) => boolean) | undefined;
}

/**
 * Runs a command on the view. Pressing it never takes focus or the selection from the text, so
 * the command acts on what is selected. When the command doesn't apply, or the mode can't edit
 * (`"comment"`, `"view"`) and it isn't `keepsDocument`, it is disabled but stays focusable
 * (`aria-disabled`), so the arrow keys still reach it, as WAI-ARIA's toolbar pattern recommends.
 * Inside a `Root` it is Base UI's `Toolbar.Button`; outside one, a plain button.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { command, active, keepsDocument = false, enabled, disabled: off, onMouseDown, onClick, render, ...props },
  ref,
) {
  const view = useEditorView();
  const inToolbar = useContext(InToolbar);
  // Asked, without dispatch, on every change, as prosemirror-menu's `enable` is.
  const runs = useEditorState(
    useCallback(
      (state: EditorState) => !command || ((keepsDocument || mode.isEditable(state)) && (enabled ?? command)(state)),
      [command, enabled, keepsDocument],
    ),
  );
  const disabled = !!off || !runs;
  const own = {
    type: "button" as const,
    "data-slot": "toolbar-button",
    "aria-pressed": active,
    "data-active": active || undefined,
    ...props,
    "aria-disabled": disabled || undefined,
    "data-disabled": disabled || undefined,
    onMouseDown: command ? keepFocus(onMouseDown) : onMouseDown,
    onClick(e: MouseEvent<HTMLButtonElement>) {
      onClick?.(e);
      if (!command || !view || view.isDestroyed || disabled || e.defaultPrevented) return;
      command(view.state, view.dispatch, view);
      view.focus();
    },
  };
  const plain = useRender({ render, ref, enabled: !inToolbar, defaultTagName: "button", props: own });
  return plain ?? <ToolbarPrimitive.Button {...own} ref={ref} render={render} disabled={disabled} focusableWhenDisabled />;
});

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

/** Props for `Toolbar.Separator`: Base UI's `Toolbar.Separator`. */
export type SeparatorProps = ComponentProps<typeof ToolbarPrimitive.Separator>;

/** A line between groups of buttons: Base UI's `Toolbar.Separator`, across the toolbar's direction. */
export const Separator = forwardRef<HTMLDivElement, SeparatorProps>(function Separator(props, ref) {
  return <ToolbarPrimitive.Separator data-slot="toolbar-separator" {...props} ref={ref} />;
});
