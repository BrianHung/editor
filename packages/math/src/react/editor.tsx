import { useEditorState, useEditorView, useFloatingAt } from "@editor-components/react";
import { type ComponentPropsWithoutRef, createContext, type KeyboardEvent, useCallback, useContext, useEffect, useRef } from "react";
import { cancelMath, commitMath, mathEditing, setMathDraft } from "@editor-components/math";
import { renderMath } from "./render";

/** The open equation and what can be done to it; what `MathEditor`'s parts are built from. */
export interface UseMathEditor {
  /** An equation is open. */
  open: boolean;
  /** Its source as typed so far. */
  draft: string;
  /** It is a block equation, so Enter types a new line and ⌘Enter commits. */
  block: boolean;
  /** KaTeX's message when the draft doesn't parse. */
  error: string | null;
  setDraft: (draft: string) => void;
  /** Keep the draft, close, and give the text its focus back. */
  commit: () => void;
  /** Close as it was, and give the text its focus back. */
  cancel: () => void;
}

/** The equation open for editing in the nearest `<Editor.Root>`, to build your own editor from. */
export function useMathEditor(): UseMathEditor {
  const view = useEditorView();
  const editing = useEditorState(mathEditing);
  const block = useEditorState((state) => {
    const open = mathEditing(state);
    return !!open && state.doc.nodeAt(open.pos)?.type.name === "math_block";
  });
  const run = useCallback(
    (command: typeof commitMath, focus: boolean) => {
      if (!view) return;
      command()(view.state, view.dispatch);
      if (focus) view.focus();
    },
    [view],
  );
  const draft = editing?.draft ?? "";
  return {
    open: !!editing,
    draft,
    block,
    error: draft.trim() ? renderMath(draft, block).error : null,
    setDraft: useCallback((next: string) => view && setMathDraft(next)(view.state, view.dispatch), [view]) as (draft: string) => void,
    commit: useCallback(() => run(commitMath, true), [run]),
    cancel: useCallback(() => run(cancelMath, true), [run]),
  };
}

const Context = createContext<UseMathEditor | null>(null);

function useMathEditorContext(part: string) {
  const context = useContext(Context);
  if (!context) throw new Error(`<MathEditor.${part}> must be inside <MathEditor.Root>.`);
  return context;
}

/**
 * A popover under the open equation, as Notion has one: a box for the TeX source, previewed in place
 * as you type. It renders only while an equation is open. Put `Input` and `Done` inside.
 */
export function Root({ style, children, ...props }: ComponentPropsWithoutRef<"div">) {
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
        // Clicking elsewhere in the popover keeps it open; leaving it commits, as Notion does.
        onBlur={(e) => {
          props.onBlur?.(e);
          if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) editor.commit();
        }}
      >
        {children}
      </div>
    </Context.Provider>
  );
}

/**
 * The TeX source, focused when the popover opens. Enter commits (⌘Enter in a block equation, where
 * Enter types a new line), Escape cancels.
 */
export function Input({ onKeyDown, ...props }: ComponentPropsWithoutRef<"textarea">) {
  const { draft, block, error, setDraft, commit, cancel } = useMathEditorContext("Input");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }, []);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter" && (!block || e.metaKey || e.ctrlKey) && !e.shiftKey) {
      e.preventDefault();
      commit();
    }
  };
  return (
    <textarea
      aria-label="TeX"
      aria-invalid={error ? true : undefined}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      rows={block ? 3 : 1}
      {...props}
      ref={ref}
      data-slot="math-editor-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={keyDown}
    />
  );
}

/** Commits the draft. */
export function Done({ children = "Done", onClick, ...props }: ComponentPropsWithoutRef<"button">) {
  const { commit } = useMathEditorContext("Done");
  return (
    <button
      type="button"
      {...props}
      data-slot="math-editor-done"
      // Keep focus in the popover, so the click isn't first a blur that commits.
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
