import { elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { type ComponentPropsWithoutRef, type KeyboardEvent, useCallback, useEffect, useMemo, useRef } from "react";
import { cancelMath, closeMath, commitMath, mathEditing, setMathDraft } from "@editor-components/math";
import { renderMath, useKatex } from "./render";

/** The open equation and what can be done to it; what `MathEditor`'s parts are built from. */
export interface UseMathEditor {
  /** An equation is open. */
  open: boolean;
  /** Its source as typed so far. */
  draft: string;
  /** It is a block equation. */
  block: boolean;
  /** KaTeX's message when the draft doesn't parse; it can't be committed until it does. */
  error: string | null;
  setDraft: (draft: string) => void;
  /** Keep the draft and close, if it parses. Returns whether it closed. */
  commit: () => boolean;
  /** Close as it was. */
  cancel: () => void;
  /**
   * Close the way leaving does (Escape, clicking away): an inline equation as it was, a block
   * keeping the draft. The text gets focus back unless `focusText` is false (a click went elsewhere).
   */
  close: (focusText?: boolean) => void;
  /** Leave on one side with the arrow keys: keep the draft if it parses, and put the cursor there. */
  exit: (side: "before" | "after") => void;
  /** The open equation, to position a popover against (Base UI's `anchor`, Floating UI's reference). */
  anchor: VirtualAnchor | null;
}

/** The equation open for editing in the nearest `<Editor.Root>`, to build your own editor from. */
export function useMathEditor(): UseMathEditor {
  const view = useEditorView();
  const editing = useEditorState(mathEditing);
  const block = useEditorState((state) => {
    const open = mathEditing(state);
    return !!open && state.doc.nodeAt(open.pos)?.type.name === "math_block";
  });
  const pos = editing?.pos ?? null;
  const draft = editing?.draft ?? "";
  const ready = useKatex();
  const error = ready && draft.trim() ? (renderMath(draft, block)?.error ?? null) : null;
  // Commands run against the view's current state, and give the text its focus back.
  const run = useCallback(
    (command: ReturnType<typeof commitMath>, focus = true) => {
      if (!view) return false;
      const done = command(view.state, view.dispatch);
      if (done && focus) view.focus();
      return done;
    },
    [view],
  );
  return {
    open: !!editing,
    draft,
    block,
    error,
    setDraft: useCallback((next: string) => void (view && setMathDraft(next)(view.state, view.dispatch)), [view]),
    commit: useCallback(() => !error && run(commitMath()), [run, error]),
    cancel: useCallback(() => void run(cancelMath()), [run]),
    close: useCallback((focusText = true) => void run(closeMath(), focusText), [run]),
    exit: useCallback((side: "before" | "after") => void run(error ? cancelMath(side) : commitMath(side)), [run, error]),
    anchor: useMemo(() => {
      if (!view || pos === null) return null;
      return elementAnchor(() => {
        const dom = view.isDestroyed ? null : view.nodeDOM(pos);
        return dom instanceof Element ? dom : null;
      }, view.dom);
    }, [view, pos]),
  };
}

/** The TeX source of the equation you'd write a block with: a placeholder for block equations. */
const blockPlaceholder = "|x| = \\begin{cases}\n  x, &\\quad x \\geq 0 \\\\\n -x, &\\quad x < 0\n\\end{cases}";

/**
 * The parts of an equation editor, each reading the open equation from the editor: put them in a
 * popover of your own, open while `useMathEditor().open` and anchored to its `anchor`.
 *
 * The TeX source, focused with all of it selected as it mounts. Enter commits and
 * Shift-Enter types a new line; Escape closes. In an inline equation, an arrow key with the cursor
 * already at that end leaves on that side.
 */
export function Input({ onKeyDown, placeholder, ...props }: ComponentPropsWithoutRef<"textarea">) {
  const { draft, block, error, setDraft, commit, close, exit } = useMathEditor();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const input = e.currentTarget;
    const collapsed = input.selectionStart === input.selectionEnd;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Enter" && !e.shiftKey) {
      // Enter never types a line break; one that doesn't parse stays open with its message.
      e.preventDefault();
      commit();
    } else if (!block && collapsed && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (e.key === "ArrowLeft" && input.selectionStart === 0) {
        e.preventDefault();
        exit("before");
      } else if (e.key === "ArrowRight" && input.selectionEnd === input.value.length) {
        e.preventDefault();
        exit("after");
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
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={keyDown}
    />
  );
}

/** Commits the draft; `aria-disabled` while it doesn't parse. */
export function Done({ children = "Done", onClick, ...props }: ComponentPropsWithoutRef<"button">) {
  const { commit, error } = useMathEditor();
  return (
    <button
      type="button"
      aria-disabled={error ? true : undefined}
      {...props}
      data-slot="math-editor-done"
      // Keep focus in the input, so the click isn't first a blur that closes the popover.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) commit();
      }}
    >
      {children}
    </button>
  );
}

/** KaTeX's message when the draft doesn't parse; renders nothing when it does. */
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
