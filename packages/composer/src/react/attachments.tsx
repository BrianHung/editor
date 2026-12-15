import { isDOMElement } from "@editor-components/core";
import {
  type Attachment as AttachmentValue,
  type AttachmentFile,
  attachmentFilesOf,
  attachmentToText,
  attachmentsOf,
  removeAttachment,
  retryAttachment,
  trayFocusRequested,
  uploadProgressOf,
} from "@editor-components/composer";
import { formatFileSize } from "@editor-components/extensions/files";
import { useEditorState, useEditorView, useEffectListener, Part, type PartProps } from "@editor-components/react";
import { type Command, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, forwardRef, type KeyboardEvent, type ReactNode, useCallback, useContext, useMemo, useRef, useSyncExternalStore } from "react";
import { keepFocus } from "./keep-focus";
import { useComposerLabels } from "./labels";

const items = (tray: HTMLElement | null) => [...(tray?.querySelectorAll<HTMLElement>("[data-slot=composer-attachment]") ?? [])];

/** Back to the text, the caret at its start: where the arrows left it for the tray. */
function toText(view: EditorView) {
  view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
  view.focus();
}

/** Props for `Composer.Attachments`. */
export interface AttachmentsProps extends Omit<PartProps<"div">, "children"> {
  /** Each file's item; a `Composer.Attachment` with its preview, name, size, progress, error, retry and remove by default. */
  children?: (attachment: AttachmentValue) => ReactNode;
}

/**
 * The tray: the files that go with the message, as a list, drawn only while there are any. From the
 * start of the text, ← or ↑ goes into it, to the last file (`focusAttachments`); in it the arrows, Home and End move
 * between the files, Backspace or Delete removes one, and → past the last, or Escape, goes back to
 * the text. Each item is a `Composer.Attachment`.
 */
export const Attachments = forwardRef<HTMLDivElement, AttachmentsProps>(function Attachments({ children, onKeyDown, render, ...props }, ref) {
  const view = useEditorView();
  const labels = useComposerLabels();
  const attachments = useEditorState(attachmentsOf);
  const tray = useRef<HTMLDivElement | null>(null);
  const trayRef = useCallback(
    (node: HTMLDivElement | null) => {
      tray.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  // ← or ↑ from the start of the text (`focusAttachments`) asks for the last file. Not inside the
  // view's update: focus leaving the text makes the editor dispatch, which can't flush inside one.
  useEffectListener(trayFocusRequested, () => queueMicrotask(() => items(tray.current).at(-1)?.focus()));

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    const all = items(tray.current);
    const item = isDOMElement(event.target) ? event.target.closest<HTMLElement>("[data-slot=composer-attachment]") : null;
    const at = item ? all.indexOf(item) : -1;
    // Keys on an item, not on its buttons.
    if (event.defaultPrevented || !view || at < 0 || event.target !== item) return;
    const go = (to: number) => (to >= all.length ? toText(view) : all[Math.max(0, to)]?.focus());
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        go(at - 1);
        break;
      case "ArrowRight":
      case "ArrowDown":
        go(at + 1);
        break;
      case "Home":
        go(0);
        break;
      case "End":
        go(all.length - 1);
        break;
      case "Escape":
        toText(view);
        break;
      case "Backspace":
      case "Delete": {
        const id = item.dataset.id;
        if (!id) return;
        // The one before takes focus, else the one after, else the text.
        const next = all[at - 1] ?? all[at + 1];
        removeAttachment(id)(view.state, view.dispatch);
        if (next) next.focus();
        else toText(view);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  if (!attachments.length) return null;
  return (
    <Part render={render}>
      <div role="list" aria-label={labels.attachments} data-slot="composer-attachments" {...props} ref={trayRef} onKeyDown={keyDown}>
        {attachments.map((attachment) =>
          children ? (
            <AttachmentContext.Provider key={attachment.id} value={attachment}>
              {children(attachment)}
            </AttachmentContext.Provider>
          ) : (
            <Attachment key={attachment.id} attachment={attachment} />
          ),
        )}
      </div>
    </Part>
  );
});

const AttachmentContext = createContext<AttachmentValue | null>(null);

/** What `useAttachment` returns. */
export interface UseAttachment {
  attachment: AttachmentValue;
  /** The file's name; pasted text's first line. */
  name: string;
  /** Its size as people read it: `24.5 KB`. */
  size: string;
  /** An object URL of an image, for its thumbnail; null for other files, and until the file is in. */
  preview: string | null;
  /** A text file's text (`AttachmentFile.text`); null for other files, and until it is read. */
  text: string | null;
  /** How many lines its text has; null without text. */
  lines: number | null;
  /** Take it out of the tray. */
  remove(): void;
  /** Upload it again, after a failed upload. */
  retry(): void;
  /** Put its text back in the box, at the caret, and take it out of the tray (`attachmentToText`). */
  edit(): void;
}

/** The file the view holds for `attachment`: its preview and text, which come after it does. */
function useAttachmentFile(attachment: AttachmentValue): AttachmentFile | null {
  const view = useEditorView();
  const files = view && attachmentFilesOf(view);
  return useSyncExternalStore(
    files?.subscribe ?? noSubscribe,
    () => files?.get(attachment.id) ?? null,
    () => null,
  );
}

/** What a chip calls its file: pasted text by its first line, which both chat apps show. */
function nameOf(attachment: AttachmentValue, text: string | null | undefined): string {
  // Capped, as one line pasted can be a whole minified file, and the name is read out.
  return (attachment.pasted && text?.trim().split("\n", 1)[0]?.trim().slice(0, 100)) || attachment.name;
}

/** The file of the `Composer.Attachment` it is in, and what can be done to it: for a part of your own. */
export function useAttachment(): UseAttachment {
  const attachment = useContext(AttachmentContext);
  if (!attachment) throw new Error("useAttachment: call it inside a Composer.Attachment.");
  const view = useEditorView();
  const file = useAttachmentFile(attachment);
  return useMemo(() => {
    const text = file?.text ?? null;
    const run = (command: (id: string) => Command) => view && command(attachment.id)(view.state, view.dispatch, view);
    return {
      attachment,
      name: nameOf(attachment, text),
      size: formatFileSize(attachment.size),
      preview: file?.preview ?? null,
      text,
      lines: text === null ? null : text.replace(/\n$/, "").split("\n").length,
      remove: () => {
        run(removeAttachment);
        view?.focus();
      },
      retry: () => void run(retryAttachment),
      edit: () => {
        run(attachmentToText);
        view?.focus();
      },
    };
  }, [attachment, view, file]);
}

/** Props for `Composer.Attachment`. */
export interface AttachmentProps extends PartProps<"div"> {
  /** Its file. Inside `Composer.Attachments`' children function, the file that call was given. */
  attachment?: AttachmentValue;
}

/**
 * One file in the tray: a list item the arrows focus, named by the file. `data-status` is
 * `uploading`, `failed` or `done`, `data-image` is set on an image, and `data-pasted` on pasted text.
 * Without children, its preview, name, size, lines, progress, error, retry, edit and remove.
 */
export const Attachment = forwardRef<HTMLDivElement, AttachmentProps>(function Attachment({ attachment: given, children, render, ...props }, ref) {
  const inherited = useContext(AttachmentContext);
  const attachment = given ?? inherited;
  if (!attachment) throw new Error("Composer.Attachment: give it an attachment, or put it inside Composer.Attachments.");
  const file = useAttachmentFile(attachment);
  return (
    <AttachmentContext.Provider value={attachment}>
      <Part render={render}>
        <div
          role="listitem"
          tabIndex={-1}
          aria-label={nameOf(attachment, file?.text)}
          aria-busy={attachment.status === "uploading" || undefined}
          data-slot="composer-attachment"
          data-id={attachment.id}
          data-status={attachment.status}
          data-image={attachment.type.startsWith("image/") ? "" : undefined}
          data-pasted={attachment.pasted ? "" : undefined}
          {...props}
          ref={ref}
        >
          {children ?? (
            <>
              <AttachmentPreview />
              <AttachmentName />
              <AttachmentSize />
              <AttachmentLines />
              <AttachmentProgress />
              <AttachmentError />
              <AttachmentRetry />
              <AttachmentEdit />
              <AttachmentRemove />
            </>
          )}
        </div>
      </Part>
    </AttachmentContext.Provider>
  );
});

/** An image's thumbnail, from its preview; nothing for other files, unless given children to show instead (an icon). */
export const AttachmentPreview = forwardRef<HTMLImageElement, PartProps<"img"> & { children?: ReactNode }>(function AttachmentPreview(
  { children, render, ...props },
  ref,
) {
  const { preview } = useAttachment();
  if (!preview) return children ?? null;
  return (
    <Part render={render}>
      <img alt="" data-slot="composer-attachment-preview" src={preview} draggable={false} {...props} ref={ref} />
    </Part>
  );
});

/** The file's name. */
export const AttachmentName = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentName({ render, ...props }, ref) {
  const { name } = useAttachment();
  return (
    <Part render={render}>
      <span data-slot="composer-attachment-name" {...props} ref={ref}>
        {name}
      </span>
    </Part>
  );
});

/** The file's size: `24.5 KB`. */
export const AttachmentSize = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentSize({ render, ...props }, ref) {
  const { size } = useAttachment();
  return (
    <Part render={render}>
      <span data-slot="composer-attachment-size" {...props} ref={ref}>
        {size}
      </span>
    </Part>
  );
});

/** How many lines a text file has, `400 lines`, once it is read; nothing for other files. */
export const AttachmentLines = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentLines({ render, ...props }, ref) {
  const { lines } = useAttachment();
  const labels = useComposerLabels();
  if (lines === null) return null;
  return (
    <Part render={render}>
      <span data-slot="composer-attachment-lines" {...props} ref={ref}>
        {labels.lines(lines)}
      </span>
    </Part>
  );
});

const noSubscribe = () => () => {};

/**
 * How far this file's upload has got, 0 to 1, or null until it says. It reads the composer's
 * progress store beside the view (`uploadProgressOf`), not the editor's state: a tick redraws only what calls this.
 */
function useAttachmentProgress(): number | null {
  const { attachment } = useAttachment();
  const view = useEditorView();
  const store = view ? uploadProgressOf(view) : null;
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.get(attachment.id) ?? null,
    () => null,
  );
}

/** A `<progress>` while it uploads, indeterminate until the upload says how far it has got. */
export const AttachmentProgress = forwardRef<HTMLProgressElement, PartProps<"progress">>(function AttachmentProgress({ render, ...props }, ref) {
  const { attachment, name } = useAttachment();
  const progress = useAttachmentProgress();
  const labels = useComposerLabels();
  if (attachment.status !== "uploading") return null;
  return (
    <Part render={render}>
      <progress
        data-slot="composer-attachment-progress"
        aria-label={`${labels.uploading} ${name}`}
        max={1}
        value={progress ?? undefined}
        {...props}
        ref={ref}
      />
    </Part>
  );
});

/** Says the upload failed, as an alert; drawn only then. */
export const AttachmentError = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentError({ children, render, ...props }, ref) {
  const { attachment } = useAttachment();
  const labels = useComposerLabels();
  if (attachment.status !== "failed") return null;
  return (
    <Part render={render}>
      <span role="alert" data-slot="composer-attachment-error" {...props} ref={ref}>
        {children ?? labels.failed}
      </span>
    </Part>
  );
});

/** Uploads it again; drawn only once its upload failed. Named "Retry" and the file's name. */
export const AttachmentRetry = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentRetry({ onClick, children, render, ...props }, ref) {
  const { attachment, name, retry } = useAttachment();
  const labels = useComposerLabels();
  if (attachment.status !== "failed") return null;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-attachment-retry"
        aria-label={`${labels.retry} ${name}`}
        {...props}
        ref={ref}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) retry();
        }}
      >
        {children ?? labels.retry}
      </button>
    </Part>
  );
});

/** Puts pasted text back in the box as text, taking it out of the tray; drawn only for pasted text. Named "Edit" and its name. */
export const AttachmentEdit = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentEdit(
  { onClick, onMouseDown, children, render, ...props },
  ref,
) {
  const { attachment, name, text, edit } = useAttachment();
  const labels = useComposerLabels();
  if (!attachment.pasted || text === null) return null;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-attachment-edit"
        aria-label={`${labels.edit} ${name}`}
        {...props}
        ref={ref}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) edit();
        }}
      >
        {children ?? labels.edit}
      </button>
    </Part>
  );
});

/** Takes it out of the tray, stopping its upload; focus goes back to the text. Named "Remove" and the file's name. */
export const AttachmentRemove = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentRemove(
  { onClick, onMouseDown, children, render, ...props },
  ref,
) {
  const { name, remove } = useAttachment();
  const labels = useComposerLabels();
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="composer-attachment-remove"
        aria-label={`${labels.remove} ${name}`}
        {...props}
        ref={ref}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) remove();
        }}
      >
        {children ?? labels.remove}
      </button>
    </Part>
  );
});
