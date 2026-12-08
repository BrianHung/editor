import { useEditorState, useEditorView } from "@editor-components/react";
import { type ComponentPropsWithoutRef, type KeyboardEvent, useEffect, useLayoutEffect, useRef } from "react";
import { mathEditingOf } from "@editor-components/math";
import { useMathEditor } from "./use-math-editor";

/** The TeX source of the equation you'd write a block with: a placeholder for block equations. */
const blockPlaceholder = "|x| = \\begin{cases}\n  x, &\\quad x \\geq 0 \\\\\n -x, &\\quad x < 0\n\\end{cases}";

/** Keys the field hands to the editor: undo and redo, so the one history covers the field's edits. */
const editorKeys = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey) && !e.altKey && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y");

/**
 * The parts of an equation editor, each reading the open equation from the editor: put them in a
 * popover of your own, open while `useMathEditor().open` and anchored to its `anchor`.
 *
 * The TeX source, focused as it mounts with the cursor where it came in (from the left at the
 * start, from the right at the end, on a click all of it selected). Each change is an edit of the
 * document, so the equation previews it, another person's edit to it shows here, and ⌘Z and ⌘⇧Z
 * undo and redo in the editor's history. Enter or Escape closes it, Shift-Enter types a new line;
 * an arrow key with the cursor already at that end leaves on that side; Backspace in an empty field
 * takes the equation out (or, right after `$$`, back to the text).
 */
export function Input(props: ComponentPropsWithoutRef<"textarea">) {
  // A new field for each opening, which places its cursor as it mounts.
  const opened = useEditorState((state) => mathEditingOf(state)?.opened ?? 0);
  return <Field key={opened} {...props} />;
}

function Field({ onKeyDown, placeholder, ...props }: ComponentPropsWithoutRef<"textarea">) {
  const view = useEditorView();
  const select = useEditorState((state) => mathEditingOf(state)?.select ?? "all");
  const { latex, block, error, setLatex, close } = useMathEditor();
  const ref = useRef<HTMLTextAreaElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: where the cursor lands is read once, as the field opens.
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    if (select === "all") input.select();
    else input.setSelectionRange(select === "start" ? 0 : input.value.length, select === "start" ? 0 : input.value.length);
  }, []);
  // The field is uncontrolled: the source comes from the document, and a change there (another
  // person's, an undo) keeps the cursor on the same characters rather than jumping to the end.
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input || input.value === latex) return;
    const old = input.value;
    let start = 0;
    while (start < old.length && start < latex.length && old[start] === latex[start]) start++;
    let end = 0;
    while (end < old.length - start && end < latex.length - start && old[old.length - 1 - end] === latex[latex.length - 1 - end]) end++;
    const map = (offset: number) => (offset <= start ? offset : offset >= old.length - end ? offset + latex.length - old.length : latex.length - end);
    const [from, to] = [map(input.selectionStart), map(input.selectionEnd)];
    input.value = latex;
    if (document.activeElement === input) input.setSelectionRange(from, to);
  }, [latex]);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const input = e.currentTarget;
    const collapsed = input.selectionStart === input.selectionEnd;
    const plain = !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey;
    // Shift-Enter types a new line in a block's source; an inline equation has one line.
    if (e.key === "Escape" || (e.key === "Enter" && (!e.shiftKey || !block))) {
      e.preventDefault();
      close();
    } else if (editorKeys(e) || (e.key === "Backspace" && plain && !input.value)) {
      // The editor's own keys: its history, and Backspace on the selected equation.
      e.preventDefault();
      if (view) {
        view.someProp("handleKeyDown", (f) => f(view, e.nativeEvent));
        if (!mathEditingOf(view.state)) view.focus();
      }
    } else if (!block && collapsed && plain) {
      if (e.key === "ArrowLeft" && input.selectionStart === 0) {
        e.preventDefault();
        close("before");
      } else if (e.key === "ArrowRight" && input.selectionEnd === input.value.length) {
        e.preventDefault();
        close("after");
      }
    } else if (block && collapsed && plain) {
      if (e.key === "ArrowUp" && !input.value.slice(0, input.selectionStart).includes("\n")) {
        e.preventDefault();
        close("before");
      } else if (e.key === "ArrowDown" && !input.value.slice(input.selectionEnd).includes("\n")) {
        e.preventDefault();
        close("after");
      }
    }
  };
  return (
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
      ref={ref}
      data-slot="math-editor-input"
      defaultValue={latex}
      onChange={(e) => setLatex(e.target.value)}
      onKeyDown={keyDown}
    />
  );
}

/** Closes the equation, as Enter does. */
export function Done({ children = "Done", onClick, ...props }: ComponentPropsWithoutRef<"button">) {
  const { close } = useMathEditor();
  return (
    <button
      type="button"
      {...props}
      data-slot="math-editor-done"
      // Keep focus in the input, so the click isn't first a blur that closes the popover.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) close();
      }}
    >
      {children}
    </button>
  );
}

/** KaTeX's message when the source doesn't parse; renders nothing when it does. */
function ErrorMessage(props: ComponentPropsWithoutRef<"p">) {
  const { error } = useMathEditor();
  if (!error) return null;
  return (
    <p role="status" {...props} data-slot="math-editor-error">
      {error}
    </p>
  );
}

export { ErrorMessage as Error };
