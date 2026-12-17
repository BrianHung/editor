import { isActive, isDOMElement, isEditable, toggleBlockType, toggleMark } from "@editor-components/core";
import type { Attrs } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import { type ForwardedRef, type KeyboardEvent, forwardRef, useCallback, useMemo } from "react";
import { mergeProps, useObjectRef, useSeparator, useToolbar } from "react-aria";
import { useEditorState, useEditorView, Part, type PartProps } from "@editor-components/react";

/** Props for `Toolbar.Root` and `Toolbar.Group`. */
export interface RootProps extends PartProps<"div"> {
  "aria-orientation"?: "horizontal" | "vertical" | undefined;
}

/** Whether a key pressed here belongs to a field (a link's URL) rather than to the toolbar. */
const inField = (target: EventTarget) =>
  isDOMElement(target) &&
  (("isContentEditable" in target && target.isContentEditable) || target.matches("input, textarea, select, [role=combobox], [role=textbox]"));

/**
 * The toolbar pattern from React Aria's `useToolbar`: `role="toolbar"`, the arrow keys move between
 * its controls, Tab leaves it, and coming back returns to the control last focused. Inside another
 * toolbar it is a `role="group"`. Keys pressed in a field inside it stay with the field.
 */
function useRow({ "aria-orientation": orientation = "horizontal", onKeyDownCapture, ...props }: RootProps, forwarded: ForwardedRef<HTMLDivElement>) {
  const ref = useObjectRef(forwarded);
  // Of the props, the toolbar reads only its labels; the rest are the element's, merged below.
  const { "aria-label": label, "aria-labelledby": labelledBy } = props;
  const labels = { ...(label === undefined ? {} : { "aria-label": label }), ...(labelledBy === undefined ? {} : { "aria-labelledby": labelledBy }) };
  const { toolbarProps } = useToolbar({ ...labels, orientation }, ref);
  const { onKeyDownCapture: rove, ...rest } = toolbarProps;
  return {
    ref,
    props: mergeProps(props, rest, {
      onKeyDownCapture: (e: KeyboardEvent<HTMLDivElement>) => {
        onKeyDownCapture?.(e);
        if (!e.defaultPrevented && !inField(e.target)) rove?.(e);
      },
    }),
  };
}

/** A row of controls: React Aria's toolbar. Give it an `aria-label`. */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ render, ...props }, forwarded) {
  const { ref, props: row } = useRow(props, forwarded);
  return (
    <Part render={render}>
      <div data-slot="toolbar" {...row} ref={ref} />
    </Part>
  );
});

/** Controls that belong together, inside a `Root`: `role="group"`, named by its `aria-label`. */
export const Group = forwardRef<HTMLDivElement, RootProps>(function Group({ render, ...props }, forwarded) {
  const { ref, props: row } = useRow(props, forwarded);
  return (
    <Part render={render}>
      <div data-slot="toolbar-group" {...row} ref={ref} />
    </Part>
  );
});

/** Props for `Toolbar.Button`. */
export interface ButtonProps extends PartProps<"button"> {
  /** What it does: any ProseMirror command. Disabled when it wouldn't apply. */
  command: Command;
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
 * (`"comment"`, `"view"`) and it isn't `keepsDocument`, it is `aria-disabled`, not `disabled`, so
 * the arrow keys still reach it, as WAI-ARIA's toolbar pattern recommends.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { command, active, keepsDocument = false, enabled, disabled: off, onMouseDown, onClick, render, ...props },
  ref,
) {
  const view = useEditorView();
  // Asked, without dispatch, on every change, as prosemirror-menu's `enable` is.
  const runs = useEditorState(
    useCallback((state: EditorState) => (keepsDocument || isEditable(state)) && (enabled ?? command)(state), [command, enabled, keepsDocument]),
  );
  const disabled = !!off || !runs;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="toolbar-button"
        aria-pressed={active}
        data-active={active || undefined}
        {...props}
        ref={ref}
        aria-disabled={disabled || undefined}
        data-disabled={disabled || undefined}
        onMouseDown={(e) => {
          e.preventDefault();
          onMouseDown?.(e);
        }}
        onClick={(e) => {
          onClick?.(e);
          if (!view || view.isDestroyed || disabled || e.defaultPrevented) return;
          command(view.state, view.dispatch, view);
          view.focus();
        }}
      />
    </Part>
  );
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

/** Props for `Toolbar.Separator`. */
export interface SeparatorProps extends PartProps<"div"> {
  /** Which way the line runs; a toolbar's row needs a vertical one. Default `"vertical"`. */
  orientation?: "horizontal" | "vertical" | undefined;
}

/** A line between groups of buttons: React Aria's `useSeparator`, across the toolbar's direction. */
export const Separator = forwardRef<HTMLDivElement, SeparatorProps>(function Separator({ orientation = "vertical", render, ...props }, ref) {
  const { separatorProps } = useSeparator({ orientation, elementType: "div" });
  return (
    <Part render={render}>
      <div data-slot="toolbar-separator" {...mergeProps(separatorProps, props)} ref={ref} />
    </Part>
  );
});
