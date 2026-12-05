import { useEditorState, useEditorView, useFloatingAt } from "@editor-components/react";
import { type ComponentPropsWithoutRef, createContext, type KeyboardEvent, useCallback, useContext, useEffect, useRef } from "react";
import { cancelMath, closeMath, commitMath, mathEditing, setMathDraft } from "@editor-components/math";
import { renderMath } from "./render";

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
  /** Close the way leaving does (Escape, clicking away): an inline equation as it was, a block keeping the draft. */
  close: () => void;
  /** Leave on one side with the arrow keys: keep the draft if it parses, and put the cursor there. */
  exit: (side: "before" | "after") => void;
}

/** The equation open for editing in the nearest `<Editor.Root>`, to build your own editor from. */
export function useMathEditor(): UseMathEditor {
  const view = useEditorView();
  const editing = useEditorState(mathEditing);
  const block = useEditorState((state) => {
    const open = mathEditing(state);
    return !!open && state.doc.nodeAt(open.pos)?.type.name === "math_block";
  });
  const draft = editing?.draft ?? "";
  const error = draft.trim() ? renderMath(draft, block).error : null;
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
    close: useCallback(() => void run(closeMath()), [run]),
    exit: useCallback((side: "before" | "after") => void run(error ? cancelMath(side) : commitMath(side)), [run, error]),
  };
}

const Context = createContext<UseMathEditor | null>(null);

function useMathEditorContext(part: string) {
  const context = useContext(Context);
  if (!context) throw new Error(`<MathEditor.${part}> must be inside <MathEditor.Root>.`);
  return context;
}

export interface RootProps extends ComponentPropsWithoutRef<"div"> {
  /** Space between the equation and the popover, in pixels: 8 under an inline one and 0 under a block, by default. */
  gap?: number;
}

/**
 * A popover under the open equation with a box for its TeX source, previewed in place as you type.
 * It renders only while an equation is open; put `Input` and `Done` inside. Clicking away closes it
 * as Escape does.
 */
export function Root({ gap, style, children, ...props }: RootProps) {
  const view = useEditorView();
  const editor = useMathEditor();
  const pos = useEditorState((state) => mathEditing(state)?.pos ?? null);
  const floating = useFloatingAt(
    () => {
      const dom = pos === null ? null : view?.nodeDOM(pos);
      return dom instanceof Element ? dom.getBoundingClientRect() : null;
    },
    editor.open,
    "bottom-start",
    pos,
    gap ?? (editor.block ? 0 : 8),
  );
  if (!editor.open) return null;
  return (
    <Context.Provider value={editor}>
      <div
        role="dialog"
        aria-label={editor.block ? "Block equation" : "Inline equation"}
        {...props}
        ref={floating.ref}
        data-slot="math-editor"
        data-side={floating.side}
        data-block={editor.block ? "" : undefined}
        data-invalid={editor.error ? "" : undefined}
        style={{ ...floating.style, ...style }}
        onBlur={(e) => {
          props.onBlur?.(e);
          // Focus moving within the popover keeps it open. Leaving it doesn't take focus back:
          // it went where the person clicked.
          if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
          if (view) closeMath()(view.state, view.dispatch);
        }}
      >
        {children}
      </div>
    </Context.Provider>
  );
}

/** The TeX source of the equation you'd write a block with: a placeholder for block equations. */
export const blockPlaceholder = "|x| = \\begin{cases}\n  x, &\\quad x \\geq 0 \\\\\n -x, &\\quad x < 0\n\\end{cases}";

/**
 * The TeX source, focused with all of it selected when the popover opens. Enter commits and
 * Shift-Enter types a new line; Escape closes. In an inline equation, an arrow key with the cursor
 * already at that end leaves on that side.
 */
export function Input({ onKeyDown, placeholder, ...props }: ComponentPropsWithoutRef<"textarea">) {
  const { draft, block, error, setDraft, commit, close, exit } = useMathEditorContext("Input");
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
  const { commit, error } = useMathEditorContext("Done");
  return (
    <button
      type="button"
      aria-disabled={error ? true : undefined}
      {...props}
      data-slot="math-editor-done"
      // Keep focus in the popover, so the click isn't first a blur that closes it.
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
  const { error } = useMathEditorContext("Error");
  if (!error) return null;
  return (
    <p role="status" {...props} data-slot="math-editor-error">
      {error}
    </p>
  );
}

export { ErrorMessage as Error };
