import { editorError, getText } from "@editor-components/core";
import {
  attachmentsOf,
  type ComposerHandlers,
  composerOf,
  connectComposer,
  isComposerEmpty,
  isSending,
  sendRefusalOf,
  composerConfig,
} from "@editor-components/composer";
import { rootSettings } from "#internal";
import {
  Editor,
  keepFocus,
  Part,
  type PartProps,
  useCompartment,
  useEditable,
  useEditorState,
  useEditorView,
  useFocusChange,
  useIsomorphicLayoutEffect,
  useLatest,
  useMergedRef,
  type VirtualAnchor,
} from "@editor-components/react";
import type { Node } from "prosemirror-model";
import { type EditorState, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, forwardRef, useContext, useEffect, useMemo, useState } from "react";
import { useComposerLabels } from "./labels";

export {
  Attachment,
  AttachmentEdit,
  AttachmentError,
  AttachmentLines,
  AttachmentName,
  AttachmentPreview,
  AttachmentProgress,
  type AttachmentProps,
  AttachmentRemove,
  AttachmentRetry,
  AttachmentSize,
  Attachments,
  type AttachmentsProps,
} from "./attachments";
import { ComposerContext, isEditing, isStreaming, useComposer } from "./use-composer";

/**
 * What the `/`, `@` and `:` menus open against: `"caret"`, each menu at its query, or `"box"`, the
 * whole box (a chat box's often open above it, at its edge), or an element or anchor of the app's.
 */
export type MenuAnchor = "caret" | "box" | Element | VirtualAnchor;

/** Props for `Composer.Root`: what the box calls, and how it shows. Every one is live. */
export interface RootProps extends Omit<PartProps<"div">, "autoFocus">, ComposerHandlers {
  /** Editing a message already sent: send saves, `Composer.Cancel` shows, and Escape cancels. */
  editing?: boolean | undefined;
  /** A reply is coming in: nothing sends, `Composer.Stop` shows, and pressing it calls `onStop`. */
  streaming?: boolean | undefined;
  /**
   * Shown while the box is empty, and the text's name (`Composer.Content`) unless it has an
   * `aria-label`; null shows none, over `defineComposer`'s.
   */
  placeholder?: string | null | undefined;
  /**
   * What the box's menus open against, given to them by `useComposer().menuAnchor`: `"caret"` (the
   * default), `"box"`, or an element or anchor of yours. On the box as `data-menu-anchor`.
   */
  menuAnchor?: MenuAnchor | undefined;
}

/** How many frames `autoFocus` tries for: half a second, the time a popover takes to open. */
const FOCUS_FRAMES = 30;

/**
 * The caret at the start or end of the text, and the focus on it as soon as the text can take it:
 * now, or on a later frame while it is still hidden or being placed. Returns the stop.
 */
function focusWhenShown(view: EditorView, at: "start" | "end"): () => void {
  const win = view.dom.ownerDocument.defaultView;
  let frames = 0;
  let id = 0;
  let live = true;
  const attempt = () => {
    if (!live || view.isDestroyed || view.hasFocus()) return;
    view.focus();
    if (!view.hasFocus() && ++frames < FOCUS_FRAMES && win) id = win.requestAnimationFrame(attempt);
  };
  // From a passive effect, after React's commit, which a dispatch (focusing dispatches too) would
  // flush in the middle of, and before any key: keys typed right after what opened the box (↑ to edit) land in it.
  const { state } = view;
  view.dispatch(state.tr.setSelection(at === "start" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc)));
  attempt();
  return () => {
    live = false;
    if (id) win?.cancelAnimationFrame(id);
  };
}

/**
 * The text has a line break, a second block or a block other than a paragraph (code, a quote), which
 * takes a row of its own as in the apps, or has wrapped: it is taller than one line. Measured
 * from the element, not with `coordsAtPos`, which flushes the DOM observer, and so would read a key
 * the browser has typed in the middle of React's commit.
 */
function spansLines(view: EditorView): boolean {
  const { doc } = view.state;
  if (getText(doc, "\n").includes("\n") || doc.firstChild?.type !== doc.type.contentMatch.defaultType) return true;
  const style = view.dom.ownerDocument.defaultView?.getComputedStyle(view.dom);
  if (!style) return false;
  const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
  const text = view.dom.scrollHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
  // Half a line over: a chip a little taller than the text doesn't count.
  return text > line * 1.5;
}

/** One empty paragraph: the box as it starts, and as sending leaves it. */
const emptied = (doc: Node) => doc.childCount === 1 && doc.firstChild?.type === doc.type.contentMatch.defaultType && doc.firstChild.content.size === 0;

/**
 * Whether the text runs past one line. It stays so until the box is emptied: a layout that gives
 * multiline text more room (ChatGPT's own row) would otherwise unwrap it and flip back.
 */
function useMultiline(view: EditorView | null): boolean {
  const doc = useEditorState((state) => state.doc);
  const [multiline, setMultiline] = useState(false);
  // Before paint, so the layout it picks is the first one drawn.
  useIsomorphicLayoutEffect(() => {
    if (!view) return;
    const measure = () => setMultiline((was) => !emptied(doc) && (was || spansLines(view)));
    measure();
    const win = view.dom.ownerDocument.defaultView;
    if (!win?.ResizeObserver) return;
    // A narrower box can wrap what fitted.
    const observer = new win.ResizeObserver(measure);
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [view, doc]);
  return multiline;
}

const placeholderOf = (state: EditorState) => composerOf(state)?.placeholder ?? undefined;

/** Handlers that each read `latest` as the box calls them, so the box sees a prop that went away as gone. */
const latestHandlers = (latest: { readonly current: ComposerHandlers }): ComposerHandlers => ({
  get onSend() {
    return latest.current.onSend;
  },
  get onRefused() {
    return latest.current.onRefused;
  },
  get onCancel() {
    return latest.current.onCancel;
  },
  get onEditLast() {
    return latest.current.onEditLast;
  },
  get onStop() {
    return latest.current.onStop;
  },
  get onFiles() {
    return latest.current.onFiles;
  },
  get upload() {
    return latest.current.upload;
  },
});

/** Whether the text has focus: unlike `:focus-within`, not while a button in the box does. */
function useTextFocus(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  return focused;
}

/**
 * A message box's layout inside an editor with `defineComposer()`, connecting what the box calls
 * and setting its state as `data-*` attributes.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root(
  {
    onSend,
    onRefused,
    onCancel,
    onEditLast,
    onStop,
    onFiles,
    upload,
    editing: editingProp,
    streaming: streamingProp,
    placeholder: placeholderProp,
    menuAnchor = "caret",
    render,
    ...props
  },
  ref,
) {
  const view = useEditorView();
  const defined = useEditorState((state) => !!composerOf(state));
  if (!defined) throw editorError("composer/missing-extension", "Composer.Root: put defineComposer() in the editor's extension.");
  // What the box calls, connected once for each view: every handler is read from the latest props as it is called.
  const handlers = useLatest<ComposerHandlers>({ onSend, onRefused, onCancel, onEditLast, onStop, onFiles, upload });
  useIsomorphicLayoutEffect(() => (view ? connectComposer(view, latestHandlers(handlers)) : undefined), [view]);
  // The props given win over `defineComposer`'s options: swapped in under `Editor.Provider`, as under `Editor.Root`.
  useCompartment(
    rootSettings,
    useMemo(
      () => composerConfig.of({ editing: editingProp, streaming: streamingProp, placeholder: placeholderProp }),
      [editingProp, streamingProp, placeholderProp],
    ),
  );
  // What the box shows: a prop at once, else the editor's settings.
  const settings = { editing: useEditorState(isEditing), streaming: useEditorState(isStreaming), placeholder: useEditorState(placeholderOf) };
  const editing = editingProp ?? settings.editing;
  const streaming = streamingProp ?? settings.streaming;
  const placeholder = placeholderProp === undefined ? settings.placeholder : (placeholderProp ?? undefined);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useMergedRef(setBox, ref);
  const anchor = menuAnchor === "caret" ? null : menuAnchor === "box" ? box : menuAnchor;
  const multiline = useMultiline(view);
  const focused = useTextFocus();
  const empty = useEditorState(isComposerEmpty);
  const pending = useEditorState(isSending);
  const refused = useEditorState((state) => sendRefusalOf(state) !== null);
  const disabled = !useEditable();
  const files = useEditorState((state) => attachmentsOf(state).length);
  const [expanded, setExpanded] = useState(false);
  // Emptied, by a send or by hand, the box goes back to its size: on becoming empty, so an empty box can still expand.
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (empty !== wasEmpty) {
    setWasEmpty(empty);
    if (empty) setExpanded(false);
  }
  const context = useMemo(
    () => ({ editing, streaming, placeholder, multiline, focused, expanded, setExpanded, menuAnchor: anchor }),
    [editing, streaming, placeholder, multiline, focused, expanded, anchor],
  );
  return (
    <ComposerContext.Provider value={context}>
      <Part render={render}>
        <div
          data-slot="composer"
          data-empty={empty || undefined}
          data-multiline={multiline || undefined}
          data-expanded={expanded || undefined}
          data-focused={focused || undefined}
          data-disabled={disabled || undefined}
          data-editing={editing || undefined}
          data-streaming={streaming || undefined}
          data-pending={pending || undefined}
          data-refused={refused || undefined}
          data-attachments={files || undefined}
          data-menu-anchor={typeof menuAnchor === "string" ? menuAnchor : "element"}
          {...props}
          ref={boxRef}
        />
      </Part>
    </ComposerContext.Provider>
  );
});

/** Props for `Composer.Content`: `Editor.Content`'s, with `autoFocus` that places the caret. */
export type ContentProps = Omit<ComponentProps<typeof Editor.Content>, "autoFocus"> & {
  /**
   * Focus the text as it mounts, as an input's `autoFocus` does: the caret at its end (`true` or
   * `"end"`, for an edit that goes on from what was sent), or at its start (`"start"`). Read once. It
   * tries again on each frame, for a moment, while the text can't take focus yet (laid out hidden
   * first, in a popover that is opening).
   */
  autoFocus?: boolean | "start" | "end" | undefined;
};

/**
 * The text: `Editor.Content`, named by the box's placeholder unless it has an `aria-label` of its
 * own, and focused as it mounts with `autoFocus`. For a view you own and draw yourself, leave it out,
 * and focus your view yourself.
 */
export function Content({ autoFocus, ...props }: ContentProps) {
  const { placeholder } = useContext(ComposerContext) ?? {};
  const view = useEditorView();
  // Read once, as the text mounts.
  const [focusOnMount] = useState(autoFocus);
  useEffect(() => (view && focusOnMount ? focusWhenShown(view, focusOnMount === "start" ? "start" : "end") : undefined), [view, focusOnMount]);
  return <Editor.Content aria-label={placeholder} {...props} />;
}

/** Above the text: a formatting toolbar, files attached, the message being replied to. */
export const Header = forwardRef<HTMLDivElement, PartProps<"div">>(function Header({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <div data-slot="composer-header" {...props} ref={ref} />
    </Part>
  );
});

/** Below the text, or beside it in a one-line layout: the box's buttons, in `Start` and `End`. */
export const Footer = forwardRef<HTMLDivElement, PartProps<"div">>(function Footer({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <div data-slot="composer-footer" {...props} ref={ref} />
    </Part>
  );
});

/** The buttons at the start: attach, formatting, emoji. */
export const Start = forwardRef<HTMLDivElement, PartProps<"div">>(function Start({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <div data-slot="composer-start" {...props} ref={ref} />
    </Part>
  );
});

/** The buttons at the end: a model picker, then `Send`. */
export const End = forwardRef<HTMLDivElement, PartProps<"div">>(function End({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <div data-slot="composer-end" {...props} ref={ref} />
    </Part>
  );
});

/**
 * Sends the message, or saves the edit: named Send, or Save while editing (`ComposerLabels`). It runs
 * `sendMessage`, as the send key does, so the command's handlers apply to it too. Disabled while there
 * is nothing to send or a send is pending (`data-pending`). A message one of the `sendRules` holds back
 * leaves it enabled, with `data-refused`: pressing it refuses the send, and `onRefused` says why.
 * Pressing it leaves focus in the text.
 */
export const Send = forwardRef<HTMLButtonElement, PartProps<"button">>(function Send({ disabled, onMouseDown, onClick, render, ...props }, ref) {
  const composer = useComposer();
  const labels = useComposerLabels();
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-send"
        aria-label={composer.isEditing ? labels.save : labels.send}
        data-pending={composer.isPending || undefined}
        data-refused={composer.refusal !== null || undefined}
        {...props}
        ref={ref}
        disabled={disabled || (!composer.canSend && composer.refusal === null)}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) composer.send();
        }}
      />
    </Part>
  );
});

/**
 * Gives the box more room, and takes it back: a toggle (`aria-pressed`) that sets `data-expanded` on
 * `Composer.Root`, for the style to make it taller. The box goes back to its size when it is emptied,
 * as a send leaves it. Pressing it leaves focus in the text.
 */
export const Expand = forwardRef<HTMLButtonElement, PartProps<"button">>(function Expand({ onMouseDown, onClick, render, ...props }, ref) {
  const context = useContext(ComposerContext);
  const labels = useComposerLabels();
  const expanded = context?.expanded ?? false;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-expand"
        aria-label={labels.expand}
        aria-pressed={expanded}
        {...props}
        ref={ref}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) context?.setExpanded(!expanded);
        }}
      />
    </Part>
  );
});

/**
 * Stops the reply coming in, `onStop`: drawn only while `Composer.Root` is `streaming`, often in
 * Send's place. Pressing it leaves focus in the text.
 */
export const Stop = forwardRef<HTMLButtonElement, PartProps<"button">>(function Stop({ onMouseDown, onClick, render, ...props }, ref) {
  const composer = useComposer();
  const labels = useComposerLabels();
  if (!composer.isStreaming) return null;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-stop"
        aria-label={labels.stop}
        {...props}
        ref={ref}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) composer.stop();
        }}
      />
    </Part>
  );
});

/** Leaves the edit without saving: `onCancel`, as Escape does. Drawn only while editing. */
export const Cancel = forwardRef<HTMLButtonElement, PartProps<"button">>(function Cancel({ onClick, children, render, ...props }, ref) {
  const composer = useComposer();
  const labels = useComposerLabels();
  if (!composer.isEditing) return null;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-cancel"
        {...props}
        ref={ref}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) composer.cancel();
        }}
      >
        {children ?? labels.cancel}
      </button>
    </Part>
  );
});
