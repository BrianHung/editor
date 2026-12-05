import { isActive, toggleBlockType, toggleMark } from "@editor-components/core";
import type { Attrs } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { type ComponentPropsWithoutRef, type KeyboardEvent, forwardRef } from "react";
import { useEditorContext } from "../context";

/**
 * A row of controls: `role="toolbar"`, one tab stop, and the arrow keys (and Home and End) move
 * between its buttons, as WAI-ARIA's toolbar pattern has it.
 */
export const Root = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function Root({ onKeyDown, ...props }, ref) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.defaultPrevented || (step === undefined && e.key !== "Home" && e.key !== "End")) return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), [role=button]:not([aria-disabled=true])")];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (at + (step ?? 0) + buttons.length) % buttons.length;
    buttons[next]?.focus();
    e.preventDefault();
  };
  return <div role="toolbar" aria-orientation="horizontal" data-slot="toolbar" {...props} ref={ref} onKeyDown={move} />;
});

export interface ButtonProps extends Omit<ComponentPropsWithoutRef<"button">, "onClick"> {
  /** What it does: any ProseMirror command. Disabled when it wouldn't apply. */
  command: Command;
  /** Whether it shows as on (`aria-pressed`, `data-active`). Leave unset for a plain button. */
  active?: boolean;
}

/**
 * Runs a command on the view. Pressing it never takes focus or the selection from the text, so
 * the command acts on what is selected.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ command, active, onMouseDown, ...props }, ref) {
  const { state, view } = useEditorContext("Toolbar.Button");
  const disabled = props.disabled ?? !command(state);
  return (
    <button
      type="button"
      data-slot="toolbar-button"
      aria-pressed={active}
      data-active={active || undefined}
      {...props}
      ref={ref}
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown?.(e);
      }}
      onClick={() => {
        if (!view) return;
        command(view.state, view.dispatch, view);
        view.focus();
      }}
    />
  );
});

export interface MarkProps extends Omit<ButtonProps, "command" | "active"> {
  /** The mark's name in the schema: `"strong"`, `"em"`, `"code"`. */
  mark: string;
  attrs?: Attrs;
}

/** Toggles a mark, pressed while it is on the selection. */
export const Mark = forwardRef<HTMLButtonElement, MarkProps>(function Mark({ mark, attrs, ...props }, ref) {
  const { state } = useEditorContext("Toolbar.Mark");
  return <Button {...props} ref={ref} data-mark={mark} command={toggleMark(mark, attrs)} active={isActive(state, mark, attrs)} />;
});

export interface BlockProps extends Omit<ButtonProps, "command" | "active"> {
  /** The textblock's name: `"heading"`, `"code_block"`. Pressed again, it turns back into a paragraph. */
  node: string;
  attrs?: Attrs;
}

/** Turns the selected blocks into a type, pressed while they are that type. */
export const Block = forwardRef<HTMLButtonElement, BlockProps>(function Block({ node, attrs, ...props }, ref) {
  const { state } = useEditorContext("Toolbar.Block");
  return <Button {...props} ref={ref} data-block={node} command={toggleBlockType(node, attrs)} active={isActive(state, node, attrs)} />;
});

/** A line between groups of buttons. */
export function Separator(props: ComponentPropsWithoutRef<"div">) {
  return <div role="separator" aria-orientation="vertical" data-slot="toolbar-separator" {...props} />;
}
