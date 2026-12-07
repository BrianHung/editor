import { isActive, isAllowedIn, isEditable, toggleBlockType, toggleMark } from "@editor-components/core";
import type { Attrs } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import { type ComponentPropsWithoutRef, type ForwardedRef, type KeyboardEvent, forwardRef } from "react";
import { type AriaToolbarProps, mergeProps, useObjectRef, useSeparator, useToolbar } from "react-aria";
import { useEditorState, useEditorView } from "@editor-components/react";

/** Props for `Toolbar.Root` and `Toolbar.Group`. */
export interface RootProps extends ComponentPropsWithoutRef<"div"> {
  "aria-orientation"?: "horizontal" | "vertical";
}

/** Whether a key pressed here belongs to a field (a link's URL) rather than to the toolbar. */
const inField = (target: EventTarget) =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select, [role=combobox], [role=textbox]"));

/**
 * The toolbar pattern from React Aria's `useToolbar`: `role="toolbar"`, the arrow keys move between
 * its controls, Tab leaves it, and coming back returns to the control last focused. Inside another
 * toolbar it is a `role="group"`. Keys pressed in a field inside it stay with the field.
 */
function useRow({ "aria-orientation": orientation = "horizontal", onKeyDownCapture, ...props }: RootProps, forwarded: ForwardedRef<HTMLDivElement>) {
  const ref = useObjectRef(forwarded);
  const { toolbarProps } = useToolbar({ ...props, orientation } as AriaToolbarProps, ref);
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
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root(props, forwarded) {
  const { ref, props: row } = useRow(props, forwarded);
  return <div data-slot="toolbar" {...row} ref={ref} />;
});

/** Controls that belong together, inside a `Root`: `role="group"`, named by its `aria-label`. */
export const Group = forwardRef<HTMLDivElement, RootProps>(function Group(props, forwarded) {
  const { ref, props: row } = useRow(props, forwarded);
  return <div data-slot="toolbar-group" {...row} ref={ref} />;
});

/** Props for `Toolbar.Button`. */
export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  /** What it does: any ProseMirror command. Disabled when it wouldn't apply. */
  command: Command;
  /** Whether it shows as on (`aria-pressed`, `data-active`). Leave unset for a plain button. */
  active?: boolean;
}

/**
 * Whether `command` applies in `state`, and, in a mode that can't edit (`"comment"`, `"view"`),
 * whether what it would do is allowed there: a comment is, formatting isn't. A command that throws
 * counts as not applying.
 */
function applies(command: Command, state: EditorState): boolean {
  try {
    if (isEditable(state)) return command(state);
    let allowed = false;
    const ran = command(state, (tr) => {
      allowed = isAllowedIn(state, tr);
    });
    return ran && allowed;
  } catch {
    return false;
  }
}

/**
 * Runs a command on the view. Pressing it never takes focus or the selection from the text, so
 * the command acts on what is selected. When the command doesn't apply, or would change the
 * document in a mode that can't (`"comment"`, `"view"`), it is `aria-disabled`, not `disabled`, so
 * the arrow keys still reach it, as WAI-ARIA's toolbar pattern recommends.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ command, active, disabled: off, onMouseDown, onClick, ...props }, ref) {
  const view = useEditorView();
  // Asked on every change.
  const runs = useEditorState((state) => applies(command, state));
  const disabled = off ?? !runs;
  return (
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
  );
});

/** Props for `Toolbar.Mark`. */
export interface MarkProps extends Omit<ButtonProps, "command" | "active"> {
  /** The mark's name in the schema: `"strong"`, `"em"`, `"code"`. */
  mark: string;
  attrs?: Attrs;
}

/** Toggles a mark, pressed while it is on the selection. */
export const Mark = forwardRef<HTMLButtonElement, MarkProps>(function Mark({ mark, attrs, ...props }, ref) {
  const active = useEditorState((state) => isActive(state, mark, attrs));
  return <Button {...props} ref={ref} data-mark={mark} command={toggleMark(mark, attrs)} active={active} />;
});

/** Props for `Toolbar.Block`. */
export interface BlockProps extends Omit<ButtonProps, "command" | "active"> {
  /** The textblock's name: `"heading"`, `"code_block"`. Pressed again, it turns back into a paragraph. */
  node: string;
  attrs?: Attrs;
}

/** Turns the selected blocks into a type, pressed while they are that type. */
export const Block = forwardRef<HTMLButtonElement, BlockProps>(function Block({ node, attrs, ...props }, ref) {
  const active = useEditorState((state) => isActive(state, node, attrs));
  return <Button {...props} ref={ref} data-block={node} command={toggleBlockType(node, attrs)} active={active} />;
});

/** A line between groups of buttons: React Aria's `useSeparator`, across the toolbar's direction. */
export function Separator({ orientation = "vertical", ...props }: ComponentPropsWithoutRef<"div"> & { orientation?: "horizontal" | "vertical" }) {
  const { separatorProps } = useSeparator({ orientation, elementType: "div" });
  return <div data-slot="toolbar-separator" {...mergeProps(separatorProps, props)} />;
}
