import { deleteBackward, isComposingKey, redo, undo } from "@editor-components/core";
import { keepFocus, Part, type PartProps, useEditorState, useEditorView, useEffectListener } from "@editor-components/react";
import { mathEditingOf, mathOpened } from "@editor-components/math";
import { forwardRef, type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Command } from "prosemirror-state";
import { sharedEnds } from "#internal";
import { useMathEditor } from "./use-math-editor";

/** The TeX source of the equation you'd write a block with: a placeholder for block equations. */
const blockPlaceholder = "|x| = \\begin{cases}\n  x, &\\quad x \\geq 0 \\\\\n -x, &\\quad x < 0\n\\end{cases}";

/** The editor's command for a key the field hands it: undo and redo, so the one history covers the field's edits. */
function editorCommand(e: KeyboardEvent): Command | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  return key === "z" ? (e.shiftKey ? redo : undo) : key === "y" ? redo : null;
}

/**
 * The open equation's TeX source, for a popover of your own: each change is an edit of the
 * document, and Enter, Escape or an arrow past either end closes it.
 */
export const Input = forwardRef<HTMLTextAreaElement, PartProps<"textarea">>(function Input(props, ref) {
  // A new field for each opening, which places its cursor as it mounts.
  const [opened, setOpened] = useState(0);
  useEffectListener(mathOpened, () => setOpened((n) => n + 1));
  return <Field key={opened} {...props} ref={ref} />;
});

const Field = forwardRef<HTMLTextAreaElement, PartProps<"textarea">>(function Field({ onChange, onKeyDown, placeholder, render, ...props }, forwarded) {
  const view = useEditorView();
  const select = useEditorState((state) => mathEditingOf(state)?.select ?? "all");
  const { latex, block, error, setLatex, close } = useMathEditor();
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const refs = useCallback(
    (node: HTMLTextAreaElement | null) => {
      ref.current = node;
      if (typeof forwarded === "function") forwarded(node);
      else if (forwarded) forwarded.current = node;
    },
    [forwarded],
  );
  // Where the cursor lands: the field is made anew for each opening, so this runs as it mounts.
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    if (select === "all") input.select();
    else input.setSelectionRange(select === "start" ? 0 : input.value.length, select === "start" ? 0 : input.value.length);
  }, [select]);
  // Uncontrolled: the source comes from the document, and a change there (another person's, an
  // undo) keeps the cursor on the same characters.
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input || input.value === latex) return;
    const old = input.value;
    const { start, end } = sharedEnds(old, latex);
    const map = (offset: number) => (offset <= start ? offset : offset >= old.length - end ? offset + latex.length - old.length : latex.length - end);
    const [from, to] = [map(input.selectionStart), map(input.selectionEnd)];
    input.value = latex;
    if (input.ownerDocument.activeElement === input) input.setSelectionRange(from, to);
  }, [latex]);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (isComposingKey(e.nativeEvent) || e.defaultPrevented) return;
    const input = e.currentTarget;
    const collapsed = input.selectionStart === input.selectionEnd;
    const plain = !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey;
    // Shift-Enter types a new line in a block's source; an inline equation has one line.
    if (e.key === "Escape" || (e.key === "Enter" && (!e.shiftKey || !block))) {
      e.preventDefault();
      close();
    } else if (editorCommand(e) || (e.key === "Backspace" && plain && !input.value)) {
      // The editor's own commands: its history may be another's (y-prosemirror's), and Backspace
      // takes out the selected equation.
      e.preventDefault();
      if (view) {
        (editorCommand(e) ?? deleteBackward)(view.state, view.dispatch, view);
        if (!mathEditingOf(view.state)) view.focus();
      }
    } else if (!block && collapsed && plain) {
      if (e.key === "ArrowLeft" && input.selectionStart === 0) {
        e.preventDefault();
        close({ exit: "before" });
      } else if (e.key === "ArrowRight" && input.selectionEnd === input.value.length) {
        e.preventDefault();
        close({ exit: "after" });
      }
    } else if (block && collapsed && plain) {
      if (e.key === "ArrowUp" && !input.value.slice(0, input.selectionStart).includes("\n")) {
        e.preventDefault();
        close({ exit: "before" });
      } else if (e.key === "ArrowDown" && !input.value.slice(input.selectionEnd).includes("\n")) {
        e.preventDefault();
        close({ exit: "after" });
      }
    }
  };
  return (
    <Part render={render}>
      <textarea
        aria-label="Equation (LaTeX)"
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        rows={1}
        placeholder={placeholder ?? (block ? blockPlaceholder : "E = mc^2")}
        {...props}
        ref={refs}
        data-slot="math-editor-input"
        defaultValue={latex}
        onChange={(e) => {
          onChange?.(e);
          setLatex(e.target.value);
        }}
        onKeyDown={keyDown}
      />
    </Part>
  );
});

/** Closes the equation, as Enter does. */
export const Done = forwardRef<HTMLButtonElement, PartProps<"button">>(function Done({ children = "Done", onClick, onMouseDown, render, ...props }, ref) {
  const { close } = useMathEditor();
  return (
    <Part render={render}>
      <button
        type="button"
        {...props}
        ref={ref}
        data-slot="math-editor-done"
        // Keep focus in the input, so the click isn't first a blur that closes the popover.
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) close();
        }}
      >
        {children}
      </button>
    </Part>
  );
});

/** KaTeX's message when the source doesn't parse; renders nothing when it does. */
export const ErrorMessage = forwardRef<HTMLParagraphElement, PartProps<"p">>(function ErrorMessage({ render, ...props }, ref) {
  const { error } = useMathEditor();
  if (!error) return null;
  return (
    <Part render={render}>
      <p role="status" {...props} ref={ref} data-slot="math-editor-error">
        {error}
      </p>
    </Part>
  );
});
