import { type Content as ContentValue, type Extension, getText, union } from "@editor-components/core";
import { attachmentsOf, defineComposer, isEmpty, isPending, type Message, type SendKey } from "@editor-components/composer";
import type { MediaUpload } from "@editor-components/media";
import { Editor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentProps,
  type ComponentPropsWithoutRef,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ComposerLabels } from "./labels";

export {
  Attachment,
  AttachmentError,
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
import { ComposerContext, useComposer } from "./use-composer";

/**
 * What the `/`, `@` and `:` menus open against: `"caret"`, each menu at its query, or `"box"`, the
 * whole box (Slack's and Claude's open above it, at its edge), or an element or anchor of the app's.
 */
export type MenuAnchor = "caret" | "box" | Element | VirtualAnchor;

/** Props for `Composer.Root`. */
export interface RootProps extends ComponentPropsWithoutRef<"div"> {
  /** The text's nodes, marks and menus: `defineMessage()`. Read once. */
  extension: Extension;
  /**
   * Gets the message. Return a promise to hold the box pending until it settles (`data-pending`,
   * send off); a message that fails comes back into the box, if nothing was typed since.
   */
  onSend?: (message: Message) => unknown;
  /**
   * Which key sends: `"enter"` (Shift+Enter starts a line) or `"mod-enter"` (Enter does). Default
   * `"enter"`. A preset in `extension` (`composerPresets.linearComment`) sets it as well. Read once.
   */
  sendKey?: SendKey;
  /** Shown while the box is empty, and the text's name. Read once. */
  placeholder?: string;
  /** What the box starts with: a message being edited. Read once. */
  defaultContent?: ContentValue;
  /** Editing a message already sent: send saves, `Composer.Cancel` shows, and Escape cancels. Read once. */
  editing?: boolean;
  /** Leave the edit without saving: `Composer.Cancel`, and Escape. */
  onCancel?: () => void;
  /** Open your last message to edit: ↑ in an empty box, where a preset binds it (`composerPresets.slack`). On if given at first. */
  onEditLast?: () => void;
  /** Files pasted or dropped in the box, for files the app keeps itself. Unset, they go to the tray, or to the editor. */
  onFiles?: (files: File[]) => void;
  /**
   * A tray of files that go with the message (`Composer.Attachments`): files pasted or dropped go to
   * it, and `useComposer().addFiles` adds them. `onSend` gets them, uploaded. On with `upload`. Read once.
   */
  attachments?: boolean;
  /**
   * Uploads each file put in the tray: call `onProgress`, stop when `signal` aborts, and give back
   * where it went (`{ src }`), as `defineMediaUpload`'s upload does. Without it, files are ready as
   * they go in, for `onSend` to upload.
   */
  upload?: MediaUpload;
  /** Nothing can be typed or sent. */
  disabled?: boolean;
  /** Focus the text as the box mounts, the caret at its end. */
  autoFocus?: boolean;
  /**
   * What the box's menus open against, given to them by `useComposer().menuAnchor`: `"caret"` (the
   * default), `"box"`, or an element or anchor of yours. On the box as `data-menu-anchor`.
   */
  menuAnchor?: MenuAnchor;
}

/**
 * The text has a line break or a second block, or has wrapped: it is taller than one line. Measured
 * from the element, not with `coordsAtPos`, which flushes the DOM observer, and so would read a key
 * the browser has typed in the middle of React's commit.
 */
function spansLines(view: EditorView): boolean {
  if (getText(view.state.doc, "\n").includes("\n")) return true;
  const style = getComputedStyle(view.dom);
  const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
  const text = view.dom.scrollHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
  // Half a line over: a chip a little taller than the text doesn't count.
  return text > line * 1.5;
}

/** One empty block: the box as it starts, and as sending leaves it. */
const emptied = (doc: Node) => doc.childCount === 1 && doc.firstChild?.content.size === 0;

/**
 * Whether the text runs past one line. It stays so until the box is emptied: a layout that gives
 * multiline text more room (ChatGPT's own row) would otherwise unwrap it and flip back.
 */
function useMultiline(view: EditorView | null): boolean {
  const doc = useEditorState((state) => state.doc);
  const [multiline, setMultiline] = useState(false);
  // Before paint, so the layout it picks is the first one drawn.
  useLayoutEffect(() => {
    if (!view) return;
    const measure = () => setMultiline((was) => !emptied(doc) && (was || spansLines(view)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // A narrower box can wrap what fitted.
    const observer = new ResizeObserver(measure);
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [view, doc]);
  return multiline;
}

/** Whether the text has focus: unlike `:focus-within`, not while a button in the box does. */
function useTextFocus(view: EditorView | null): boolean {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!view) return;
    const focus = () => setFocused(true);
    const blur = () => setFocused(false);
    setFocused(view.hasFocus());
    view.dom.addEventListener("focus", focus);
    view.dom.addEventListener("blur", blur);
    return () => {
      view.dom.removeEventListener("focus", focus);
      view.dom.removeEventListener("blur", blur);
    };
  }, [view]);
  return focused;
}

type BoxProps = ComponentPropsWithoutRef<"div"> & Pick<RootProps, "placeholder" | "editing" | "disabled" | "autoFocus" | "menuAnchor">;

/** The box's element, inside the editor: its state as `data-*` attributes, for a layout to select. */
const Box = forwardRef<HTMLDivElement, BoxProps>(function Box(
  { placeholder, editing = false, disabled = false, autoFocus, menuAnchor = "caret", ...props },
  ref,
) {
  const view = useEditorView();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useCallback(
    (node: HTMLDivElement | null) => {
      setBox(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  const anchor = menuAnchor === "caret" ? null : menuAnchor === "box" ? box : menuAnchor;
  const multiline = useMultiline(view);
  const focused = useTextFocus(view);
  const empty = useEditorState(isEmpty);
  const pending = useEditorState(isPending);
  const files = useEditorState((state) => attachmentsOf(state).length);
  // Read once, as the view mounts. The dispatches here are in react-prosemirror's editor effects,
  // which let a dispatch wait for React rather than flush in the middle of its commit.
  const [focusOnMount] = useState(autoFocus);
  useEditorEffect(
    (mounted) => {
      if (!focusOnMount) return;
      mounted.dispatch(mounted.state.tr.setSelection(Selection.atEnd(mounted.state.doc)));
      mounted.focus();
    },
    [focusOnMount],
  );
  const context = useMemo(
    () => ({ placeholder, editing, disabled, multiline, focused, menuAnchor: anchor }),
    [placeholder, editing, disabled, multiline, focused, anchor],
  );
  return (
    <ComposerContext.Provider value={context}>
      <div
        data-slot="composer"
        data-empty={empty || undefined}
        data-multiline={multiline || undefined}
        data-focused={focused || undefined}
        data-disabled={disabled || undefined}
        data-editing={editing || undefined}
        data-pending={pending || undefined}
        data-attachments={files || undefined}
        data-menu-anchor={typeof menuAnchor === "string" ? menuAnchor : "element"}
        {...props}
        ref={boxRef}
      />
    </ComposerContext.Provider>
  );
});

/**
 * A message box: an editor whose key sends (`sendKey`), with the parts inside laid out by you. Its
 * state is on it for a layout to select: `data-empty`, `data-multiline` (the text runs past a line,
 * until the box is emptied), `data-focused` (the text has focus), `data-disabled`, `data-editing`,
 * `data-pending`, `data-attachments` (how many files are in the tray), and `data-menu-anchor`.
 * Menus (`@`, `/`, `:`) take Enter and Escape before the box does, and open against `menuAnchor`.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root(
  { extension, onSend, sendKey, placeholder, defaultContent, editing, onCancel, onEditLast, onFiles, attachments, upload, disabled, ...props },
  ref,
) {
  // The extension is made once; its callbacks reach the latest props.
  const latest = useRef({ onSend, onCancel, onEditLast, onFiles, upload });
  useLayoutEffect(() => {
    latest.current = { onSend, onCancel, onEditLast, onFiles, upload };
  });
  const [made] = useState(() =>
    union(
      defineComposer({
        sendKey,
        editing,
        placeholder,
        onSend: (message) => latest.current.onSend?.(message),
        onCancel: () => latest.current.onCancel?.(),
        onEditLast: onEditLast && (() => latest.current.onEditLast?.()),
        onFiles: (files) => {
          const take = latest.current.onFiles;
          if (!take) return false;
          take(files);
          return true;
        },
        // Whether there is an upload is read once, as the rest; which one, each time.
        attachments: (attachments ?? !!upload) ? { upload: upload && ((file, options) => (latest.current.upload ?? upload)(file, options)) } : undefined,
      }),
      extension,
    ),
  );
  return (
    <Editor.Root extension={made} defaultContent={defaultContent} mode={disabled ? "view" : "edit"}>
      <Box ref={ref} placeholder={placeholder} editing={editing} disabled={disabled} {...props} />
    </Editor.Root>
  );
});

/** Props for `Composer.Content`: `Editor.Content`'s. */
export type ContentProps = ComponentProps<typeof Editor.Content>;

/** The text: `Editor.Content`, named by the placeholder unless it has an `aria-label` of its own. */
export function Content(props: ContentProps) {
  const { placeholder } = useContext(ComposerContext) ?? {};
  return <Editor.Content aria-label={placeholder} {...props} />;
}

/** Above the text: a formatting toolbar, files attached, the message being replied to. */
export const Header = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function Header(props, ref) {
  return <div data-slot="composer-header" {...props} ref={ref} />;
});

/** Below the text, or beside it in a one-line layout: the box's buttons, in `Start` and `End`. */
export const Footer = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function Footer(props, ref) {
  return <div data-slot="composer-footer" {...props} ref={ref} />;
});

/** The buttons at the start: attach, formatting, emoji. */
export const Start = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function Start(props, ref) {
  return <div data-slot="composer-start" {...props} ref={ref} />;
});

/** The buttons at the end: a model picker, then `Send`. */
export const End = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function End(props, ref) {
  return <div data-slot="composer-end" {...props} ref={ref} />;
});

/**
 * Sends the message, or saves the edit: named Send, or Save while editing (`ComposerLabels`).
 * Disabled while there is nothing to send or a send is pending (`data-pending`). Pressing it leaves
 * focus in the text.
 */
export const Send = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(function Send({ disabled, onMouseDown, onClick, ...props }, ref) {
  const composer = useComposer();
  const labels = useContext(ComposerLabels);
  return (
    <button
      type="button"
      data-slot="composer-send"
      aria-label={composer.isEditing ? labels.save : labels.send}
      data-pending={composer.isPending || undefined}
      {...props}
      ref={ref}
      disabled={disabled || !composer.canSend}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) composer.send();
      }}
    />
  );
});

/** Leaves the edit without saving: `onCancel`, as Escape does. Drawn only while editing. */
export const Cancel = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(function Cancel({ onClick, children, ...props }, ref) {
  const composer = useComposer();
  const labels = useContext(ComposerLabels);
  if (!composer.isEditing) return null;
  return (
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
  );
});
