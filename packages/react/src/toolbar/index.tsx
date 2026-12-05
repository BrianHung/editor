import { isActive, toggleBlockType, toggleMark } from "@editor-components/core";
import type { Attrs } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { type ComponentPropsWithoutRef, type KeyboardEvent, forwardRef, useCallback, useLayoutEffect, useRef } from "react";
import { useEditorContext } from "../context";
import { useEditorState } from "../hooks";

const BUTTONS = "button:not(:disabled), [role=button]:not([aria-disabled=true])";

/**
 * A row of controls: `role="toolbar"`, one tab stop (the button last focused, or the first), and
 * Left, Right, Home and End move between its buttons, as WAI-ARIA's toolbar pattern has it. Keys
 * pressed in a field inside it (a link's URL) stay with the field.
 */
export const Root = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function Root({ onKeyDown, onFocus, ...props }, ref) {
  const own = useRef<HTMLDivElement | null>(null);
  const current = useRef<HTMLElement | null>(null);
  // Roving tabindex: one button is tabbable, the last focused or else the first. Buttons come and go
  // and turn on and off as the editor changes, each rendering on its own, so the toolbar watches
  // its own DOM for that rather than its renders.
  useLayoutEffect(() => {
    const root = own.current;
    if (!root) return;
    const rove = () => {
      const buttons = [...root.querySelectorAll<HTMLElement>(BUTTONS)];
      const stop = current.current && buttons.includes(current.current) ? current.current : buttons[0];
      for (const button of buttons) button.tabIndex = button === stop ? 0 : -1;
    };
    rove();
    const observer = new MutationObserver(rove);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
    return () => observer.disconnect();
  }, []);
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      own.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.defaultPrevented || (step === undefined && e.key !== "Home" && e.key !== "End")) return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLElement>(BUTTONS)];
    // Only from a button: an input, a select or a menu inside the toolbar keeps its own keys.
    const at = buttons.indexOf(e.target as HTMLElement);
    if (at === -1) return;
    const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (at + (step ?? 0) + buttons.length) % buttons.length;
    buttons[next]?.focus();
    e.preventDefault();
  };
  return (
    <div
      role="toolbar"
      aria-orientation="horizontal"
      data-slot="toolbar"
      {...props}
      ref={setRef}
      onKeyDown={move}
      onFocus={(e) => {
        onFocus?.(e);
        if (e.target !== e.currentTarget && e.target instanceof HTMLElement) {
          for (const button of e.currentTarget.querySelectorAll<HTMLElement>(BUTTONS)) button.tabIndex = button === e.target ? 0 : -1;
          current.current = e.target;
        }
      }}
    />
  );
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
  const { view } = useEditorContext("Toolbar.Button");
  // Asked on every change; a command that throws when asked counts as not applying.
  const applies = useEditorState((state) => {
    try {
      return command(state);
    } catch {
      return false;
    }
  });
  const disabled = props.disabled ?? !applies;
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
  const active = useEditorState((state) => isActive(state, mark, attrs));
  return <Button {...props} ref={ref} data-mark={mark} command={toggleMark(mark, attrs)} active={active} />;
});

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

/** A line between groups of buttons. */
export function Separator(props: ComponentPropsWithoutRef<"div">) {
  return <div role="separator" aria-orientation="vertical" data-slot="toolbar-separator" {...props} />;
}
