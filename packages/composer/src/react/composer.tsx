import { type ComposerHandlers, composerOf, composer } from "@editor-components/composer";
import { rootSettings } from "#internal";
import {
  Editor,
  keepFocus,
  useEditorState,
  useExtension,
  useEditorView,
  usePhrase,
  type VirtualAnchor,
  useFocusChange,
  type PartDataAttributes,
  type PartProps,
  type PartState,
} from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import { type EditorState, Selection } from "prosemirror-state";
import { type ComponentProps, forwardRef, useContext, useEffect, useMemo, useState } from "react";
import { ComposerContext, isEditing, isStreaming, useComposer } from "./use-composer";
import type { EditorView } from "prosemirror-view";
import { textOf } from "@editor-components/core/serialize";
import type { Node } from "prosemirror-model";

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
  // In a microtask: an effect of a click's render runs inside React's commit, which a dispatch
  // (focusing dispatches too) would flush in the middle of. Still before any key, so keys typed right
  // after what opened the box (↑ to edit) land in it.
  queueMicrotask(() => {
    if (!live || view.isDestroyed) return;
    const { state } = view;
    view.dispatch(state.tr.setSelection(at === "start" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc)));
    attempt();
  });
  return () => {
    live = false;
    if (id) win?.cancelAnimationFrame(id);
  };
}

/** Whether the text has focus: unlike `:focus-within`, not while a button in the box does. */
function useTextFocus(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  return focused;
}

/**
 * The text has a line break, a second block or a block other than a paragraph (code, a quote), which
 * takes a row of its own as in the apps, or has wrapped: it is taller than one line. Measured
 * from the element, not with `coordsAtPos`, which flushes the DOM observer, and so would read a key
 * the browser has typed in the middle of React's commit.
 */
function spansLines(view: EditorView): boolean {
  const { doc } = view.state;
  if (textOf(doc, "\n").includes("\n") || doc.firstChild?.type !== doc.type.contentMatch.defaultType) return true;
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
 * multiline text more room (a row of its own) would otherwise unwrap it and flip back.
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

export {
  Attachment,
  AttachmentDataAttributes,
  AttachmentEdit,
  AttachmentEditDataAttributes,
  AttachmentError,
  AttachmentErrorDataAttributes,
  AttachmentLines,
  AttachmentLinesDataAttributes,
  AttachmentName,
  AttachmentNameDataAttributes,
  AttachmentPreview,
  AttachmentPreviewDataAttributes,
  AttachmentProgress,
  AttachmentProgressDataAttributes,
  type AttachmentProps,
  AttachmentRemove,
  AttachmentRemoveDataAttributes,
  AttachmentRetry,
  AttachmentRetryDataAttributes,
  AttachmentSize,
  AttachmentSizeDataAttributes,
  type AttachmentState,
  Attachments,
  AttachmentsDataAttributes,
  type AttachmentsProps,
} from "./attachments";
import { editorError, mode } from "@editor-components/core";
import { useIsomorphicLayoutEffect, useLatest } from "@editor-components/react-internal";

/**
 * What the `/`, `@` and `:` menus open against: `"caret"`, each menu at its query, or `"box"`, the
 * whole box (a chat box's often open above it, at its edge), or an element or anchor of the app's.
 */
export type MenuAnchor = "caret" | "box" | Element | VirtualAnchor;

/** The box's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface RootState extends PartState {
  /** The text is empty. */
  empty: boolean;
  /** The text runs past one line, until the box is emptied. */
  multiline: boolean;
  /** `Composer.Expand` gives the box more room. */
  expanded: boolean;
  /** The text has focus; not a button in the box. */
  focused: boolean;
  /** The editor can't be changed. */
  disabled: boolean;
  /** It edits a message already sent. */
  editing: boolean;
  /** A reply is coming in. */
  streaming: boolean;
  /** A send is pending. */
  sending: boolean;
  /** One of the `composer.sendRule` holds the message back. */
  refused: boolean;
  /** How many files the tray holds. */
  attachments: number;
}

/** Props for `Composer.Root`: what the box calls, and how it shows. Every one is live. */
export interface RootProps extends Omit<PartProps<"div", RootState>, "autoFocus">, ComposerHandlers {
  /** Editing a message already sent: send saves, `Composer.Cancel` shows, and Escape cancels. */
  editing?: boolean | undefined;
  /** A reply is coming in: nothing sends, `Composer.Stop` shows, and pressing it calls `onStop`. */
  streaming?: boolean | undefined;
  /**
   * Shown while the box is empty, and the text's name (`Composer.Content`) unless it has an
   * `aria-label`; null shows none, over `composer`'s.
   */
  placeholder?: string | null | undefined;
  /**
   * What the box's menus open against, given to them by `useComposer().menuAnchor`: `"caret"` (the
   * default), `"box"`, or an element or anchor of yours. On the box as `data-menu-anchor`.
   */
  menuAnchor?: MenuAnchor | undefined;
}

const placeholderOf = (state: EditorState) => composerOf(state)?.placeholder ?? undefined;

/** Handlers that each read `latest` as the box calls them, so the box sees a prop that went away as gone. */
const latestHandlers = (latest: { readonly current: ComposerHandlers }): ComposerHandlers => ({
  get onSend() {
    return latest.current.onSend;
  },
  get onSendError() {
    return latest.current.onSendError;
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

/**
 * A message box's layout inside an editor with `composer()`, connecting what the box calls
 * and setting its state as `data-*` attributes.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root(
  {
    onSend,
    onSendError,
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
  if (!defined) throw editorError("composer/missing-extension", "Composer.Root: put composer() in the editor's extension.");
  // What the box calls, connected once for each view: every handler is read from the latest props as it is called.
  const handlers = useLatest<ComposerHandlers>({ onSend, onSendError, onRefused, onCancel, onEditLast, onStop, onFiles, upload });
  useIsomorphicLayoutEffect(() => (view ? composer.connect(view, latestHandlers(handlers)) : undefined), [view]);
  // The props given win over `composer`'s options: swapped in under a `<ProseMirror>` of the app's, as under `Editor.Root`.
  useExtension(
    useMemo(
      () => composer.settings.of({ editing: editingProp, streaming: streamingProp, placeholder: placeholderProp }),
      [editingProp, streamingProp, placeholderProp],
    ),
    { compartment: rootSettings },
  );
  // What the box shows: a prop at once, else the editor's settings.
  const settings = { editing: useEditorState(isEditing), streaming: useEditorState(isStreaming), placeholder: useEditorState(placeholderOf) };
  const editing = editingProp ?? settings.editing;
  const streaming = streamingProp ?? settings.streaming;
  const placeholder = placeholderProp === undefined ? settings.placeholder : (placeholderProp ?? undefined);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const anchor = menuAnchor === "caret" ? null : menuAnchor === "box" ? box : menuAnchor;
  const multiline = useMultiline(view);
  const focused = useTextFocus();
  const empty = useEditorState(composer.isEmpty);
  const sending = useEditorState(composer.isSending);
  const refused = useEditorState((state) => composer.refusalOf(state) !== null);
  const disabled = !useEditorState(mode.isEditable);
  const files = useEditorState((state) => composer.attachmentsOf(state).length);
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
  const element = usePart({
    render,
    ref: [setBox, ref],
    state: { empty, multiline, expanded, focused, disabled, editing, streaming, sending, refused, attachments: files } satisfies RootState,
    props: { "data-slot": "composer", "data-menu-anchor": typeof menuAnchor === "string" ? menuAnchor : "element", ...props },
  });
  return <ComposerContext.Provider value={context}>{element}</ComposerContext.Provider>;
});

export const RootDataAttributes = {
  ...slotAttribute,
  /** Present while the text is empty. */
  empty: "data-empty",
  /** Present while the text runs past one line. */
  multiline: "data-multiline",
  /** Present while `Composer.Expand` gives the box more room. */
  expanded: "data-expanded",
  /** Present while the text has focus. */
  focused: "data-focused",
  /** Present while the editor can't be changed. */
  disabled: "data-disabled",
  /** Present while editing a sent message. */
  editing: "data-editing",
  /** Present while a reply is coming in. */
  streaming: "data-streaming",
  /** Present while a send is pending. */
  sending: "data-sending",
  /** Present while one of the `composer.sendRule` holds the message back. */
  refused: "data-refused",
  /** How many files the tray holds; absent while it has none. */
  attachments: "data-attachments",
  /** What the menus open against: `element` for an element or anchor of yours. */
  menuAnchor: "data-menu-anchor",
} as const satisfies PartDataAttributes<RootState>;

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

export const ContentDataAttributes = Editor.ContentDataAttributes;

/** Above the text: a formatting toolbar, files attached, the message being replied to. */
export const Header = forwardRef<HTMLDivElement, PartProps<"div">>(function Header({ render, ...props }, ref) {
  return usePart({ render, ref, props: { "data-slot": "composer-header", ...props } });
});

export const HeaderDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Below the text, or beside it in a one-line layout: the box's buttons, in `Start` and `End`. */
export const Footer = forwardRef<HTMLDivElement, PartProps<"div">>(function Footer({ render, ...props }, ref) {
  return usePart({ render, ref, props: { "data-slot": "composer-footer", ...props } });
});

export const FooterDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The buttons at the start: attach, formatting, emoji. */
export const Start = forwardRef<HTMLDivElement, PartProps<"div">>(function Start({ render, ...props }, ref) {
  return usePart({ render, ref, props: { "data-slot": "composer-start", ...props } });
});

export const StartDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The buttons at the end: a model picker, then `Send`. */
export const End = forwardRef<HTMLDivElement, PartProps<"div">>(function End({ render, ...props }, ref) {
  return usePart({ render, ref, props: { "data-slot": "composer-end", ...props } });
});

export const EndDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The send button's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface SendState extends PartState {
  /** A send is pending. */
  sending: boolean;
  /** One of the `composer.sendRule` holds the message back. */
  refused: boolean;
}

/**
 * Sends the message, or saves the edit: named Send, or Save while editing. It runs
 * `composer.send`, as the send key does, so the command's handlers apply to it too. Disabled while there
 * is nothing to send or a send is pending (`data-sending`). A message one of the `composer.sendRule` holds back
 * leaves it enabled, with `data-refused`: pressing it refuses the send, and `onRefused` says why.
 * Pressing it leaves focus in the text.
 */
export const Send = forwardRef<HTMLButtonElement, PartProps<"button">>(function Send({ disabled, onMouseDown, onClick, render, ...props }, ref) {
  const composer = useComposer();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    state: { sending: composer.sending, refused: composer.refusal !== null } satisfies SendState,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-send",
      "aria-label": composer.editing ? say("Save") : say("Send"),
      ...props,
      disabled: disabled || (!composer.sendable && composer.refusal === null),
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => composer.send()),
    },
  });
});

export const SendDataAttributes = {
  ...slotAttribute,
  /** Present while a send is pending. */
  sending: "data-sending",
  /** Present while one of the `composer.sendRule` holds the message back: pressing it refuses the send. */
  refused: "data-refused",
} as const satisfies PartDataAttributes<SendState>;

/**
 * Gives the box more room, and takes it back: a toggle (`aria-pressed`) that sets `data-expanded` on
 * `Composer.Root`, for the style to make it taller. The box goes back to its size when it is emptied,
 * as a send leaves it. Pressing it leaves focus in the text.
 */
export const Expand = forwardRef<HTMLButtonElement, PartProps<"button">>(function Expand({ onMouseDown, onClick, render, ...props }, ref) {
  const context = useContext(ComposerContext);
  const say = usePhrase();
  const expanded = context?.expanded ?? false;
  return usePart({
    render,
    ref,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-expand",
      "aria-label": say("Expand"),
      "aria-pressed": expanded,
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => context?.setExpanded(!expanded)),
    },
  });
});

export const ExpandDataAttributes = slotAttribute satisfies PartDataAttributes;

/**
 * Stops the reply coming in, `onStop`: drawn only while `Composer.Root` is `streaming`, often in
 * Send's place. Pressing it leaves focus in the text.
 */
export const Stop = forwardRef<HTMLButtonElement, PartProps<"button">>(function Stop({ onMouseDown, onClick, render, ...props }, ref) {
  const composer = useComposer();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: composer.streaming,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-stop",
      "aria-label": say("Stop"),
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => composer.stop()),
    },
  });
});

export const StopDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Leaves the edit without saving: `onCancel`, as Escape does. Drawn only while editing. */
export const Cancel = forwardRef<HTMLButtonElement, PartProps<"button">>(function Cancel({ onClick, children, render, ...props }, ref) {
  const composer = useComposer();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: composer.editing,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-cancel",
      ...props,
      onClick: defaultAction(onClick, () => composer.cancel()),
      children: children ?? say("Cancel"),
    },
  });
});

export const CancelDataAttributes = slotAttribute satisfies PartDataAttributes;
