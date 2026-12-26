import { formatFileSize } from "@editor-components/core";
import type { Command } from "@editor-components/core";

import { type Attachment as AttachmentValue, composer } from "@editor-components/composer";
import {
  keepFocus,
  type PartDataAttributes,
  type PartProps,
  type PartState,
  useEditorState,
  useEditorView,
  useEffectListener,
  usePhrase,
} from "@editor-components/react";
import { defaultAction, preventable, skipsEditorHandler, slotAttribute, usePart } from "@editor-components/react/utils";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, forwardRef, type KeyboardEvent, type ReactNode, useContext, useMemo, useRef } from "react";
import { nameOf, useAttachmentFile, useAttachmentProgress } from "./attachment-stores";
import { directionOf, editorError, isDOMElement } from "@editor-components/core";

const items = (tray: HTMLElement | null) => [...(tray?.querySelectorAll<HTMLElement>("[data-slot=composer-attachment]") ?? [])];

/** Back to the text, the caret at its start: where the arrows left it for the tray. */
function toText(view: EditorView) {
  view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
  view.focus();
}

/** Props for `Composer.Attachments`. */
export interface AttachmentsProps extends Omit<PartProps<"div">, "children"> {
  /** Each file's item; a `Composer.Attachment` with its preview, name, size, progress, error, retry and remove by default. */
  children?: ((attachment: AttachmentValue) => ReactNode) | undefined;
}

/**
 * The tray: the files that go with the message, as a list, drawn only while there are any. From the
 * start of the text, ↑ or the arrow pointing back (← or, in right-to-left text, →) goes into it, to the last file (`composer.focusAttachments`); in it the arrows, Home and End move
 * between the files, Backspace or Delete removes one, and → past the last, or Escape, goes back to
 * the text. Each item is a `Composer.Attachment`.
 */
export const Attachments = forwardRef<HTMLDivElement, AttachmentsProps>(function Attachments({ children, onKeyDown, render, ...props }, ref) {
  const view = useEditorView();
  const say = usePhrase();
  const attachments = useEditorState(composer.attachmentsOf);
  const tray = useRef<HTMLDivElement | null>(null);
  // ← or ↑ from the start of the text (`composer.focusAttachments`) asks for the last file. Not inside the
  // view's update: focus leaving the text makes the editor dispatch, which can't flush inside one.
  useEffectListener(composer.attachmentsFocusRequested, () => queueMicrotask(() => items(tray.current).at(-1)?.focus()));

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(preventable(event));
    const all = items(tray.current);
    const item = isDOMElement(event.target) ? event.target.closest<HTMLElement>("[data-slot=composer-attachment]") : null;
    const at = item ? all.indexOf(item) : -1;
    // Keys on an item, not on its buttons.
    if (skipsEditorHandler(event) || !view || at < 0 || event.target !== item) return;
    const go = (to: number) => (to >= all.length ? toText(view) : all[Math.max(0, to)]?.focus());
    // The files run along the line, so in right-to-left text → goes back and ← on.
    const back = directionOf(item) === "rtl" ? "ArrowRight" : "ArrowLeft";
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        go(event.key === back ? at - 1 : at + 1);
        break;
      case "ArrowUp":
        go(at - 1);
        break;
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
        composer.removeAttachment(id)(view.state, view.dispatch);
        if (next) next.focus();
        else toText(view);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  return usePart({
    render,
    ref: [tray, ref],
    enabled: attachments.length > 0,
    props: {
      role: "list",
      "aria-label": say("Attachments"),
      "data-slot": "composer-attachments",
      ...props,
      onKeyDown: keyDown,
      children: attachments.map((attachment) =>
        children ? (
          <AttachmentContext.Provider key={attachment.id} value={attachment}>
            {children(attachment)}
          </AttachmentContext.Provider>
        ) : (
          <Attachment key={attachment.id} attachment={attachment} />
        ),
      ),
    },
  });
});

export const AttachmentsDataAttributes = slotAttribute satisfies PartDataAttributes;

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
  /** Put its text back in the box, at the caret, and take it out of the tray (`composer.convertAttachmentToText`). */
  edit(): void;
}

/** The file of the `Composer.Attachment` it is in, and what can be done to it: for a part of your own. */
export function useAttachment(): UseAttachment {
  const attachment = useContext(AttachmentContext);
  if (!attachment) throw editorError("composer/outside-attachment", "useAttachment: call it inside a Composer.Attachment.");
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
        run(composer.removeAttachment);
        view?.focus();
      },
      retry: () => void run(composer.retryAttachment),
      edit: () => {
        run(composer.convertAttachmentToText);
        view?.focus();
      },
    };
  }, [attachment, view, file]);
}

/** A file's state in the tray: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface AttachmentState extends PartState {
  /** Where its upload is. */
  status: "uploading" | "failed" | "done";
  /** It is an image. */
  image: boolean;
  /** It is text that was pasted. */
  pasted: boolean;
}

/** Props for `Composer.Attachment`. */
export interface AttachmentProps extends PartProps<"div", AttachmentState> {
  /** Its file. Inside `Composer.Attachments`' children function, the file that call was given. */
  attachment?: AttachmentValue | undefined;
}

/**
 * One file in the tray: a list item the arrows focus, named by the file. `data-status` is
 * `uploading`, `failed` or `done`, `data-image` is set on an image, and `data-pasted` on pasted text.
 * Without children, its preview, name, size, lines, progress, error, retry, edit and remove.
 */
export const Attachment = forwardRef<HTMLDivElement, AttachmentProps>(function Attachment({ attachment: given, children, render, ...props }, ref) {
  const inherited = useContext(AttachmentContext);
  const attachment = given ?? inherited;
  if (!attachment) throw editorError("composer/no-attachment", "Composer.Attachment: give it an attachment, or put it inside Composer.Attachments.");
  const file = useAttachmentFile(attachment);
  const element = usePart({
    render,
    ref,
    state: { status: attachment.status, image: attachment.type.startsWith("image/"), pasted: !!attachment.pasted } satisfies AttachmentState,
    props: {
      role: "listitem",
      tabIndex: -1,
      "aria-label": nameOf(attachment, file?.text),
      "aria-busy": attachment.status === "uploading" || undefined,
      "data-slot": "composer-attachment",
      "data-id": attachment.id,
      children: children ?? (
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
      ),
      ...props,
    },
  });
  return <AttachmentContext.Provider value={attachment}>{element}</AttachmentContext.Provider>;
});

export const AttachmentDataAttributes = {
  ...slotAttribute,
  /** Where its upload is. */
  status: "data-status",
  /** Present when the file is an image. */
  image: "data-image",
  /** Present when the file is text that was pasted. */
  pasted: "data-pasted",
  /** The file's id. */
  id: "data-id",
} as const satisfies PartDataAttributes<AttachmentState>;

/** An image's thumbnail, from its preview; nothing for other files, unless given children to show instead (an icon). */
export const AttachmentPreview = forwardRef<HTMLImageElement, PartProps<"img"> & { children?: ReactNode | undefined }>(function AttachmentPreview(
  { children, render, ...props },
  ref,
) {
  const { preview } = useAttachment();
  const element = usePart({
    render,
    ref,
    enabled: !!preview,
    defaultTagName: "img",
    props: { alt: "", "data-slot": "composer-attachment-preview", src: preview ?? undefined, draggable: false, ...props },
  });
  return element ?? children ?? null;
});

export const AttachmentPreviewDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The file's name. */
export const AttachmentName = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentName({ render, ...props }, ref) {
  const { name } = useAttachment();
  return usePart({ render, ref, defaultTagName: "span", props: { "data-slot": "composer-attachment-name", ...props, children: name } });
});

export const AttachmentNameDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The file's size: `24.5 KB`. */
export const AttachmentSize = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentSize({ render, ...props }, ref) {
  const { size } = useAttachment();
  return usePart({ render, ref, defaultTagName: "span", props: { "data-slot": "composer-attachment-size", ...props, children: size } });
});

export const AttachmentSizeDataAttributes = slotAttribute satisfies PartDataAttributes;

/** How many lines a text file has, `400 lines`, once it is read; nothing for other files. */
export const AttachmentLines = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentLines({ render, ...props }, ref) {
  const { lines } = useAttachment();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: lines !== null,
    defaultTagName: "span",
    props: {
      "data-slot": "composer-attachment-lines",
      ...props,
      children: lines !== null && (lines === 1 ? say("1 line") : say("$1 lines", lines.toLocaleString())),
    },
  });
});

export const AttachmentLinesDataAttributes = slotAttribute satisfies PartDataAttributes;

/** A `<progress>` while it uploads, indeterminate until the upload says how far it has got. */
export const AttachmentProgress = forwardRef<HTMLProgressElement, PartProps<"progress">>(function AttachmentProgress({ render, ...props }, ref) {
  const { attachment, name } = useAttachment();
  const progress = useAttachmentProgress(attachment);
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: attachment.status === "uploading",
    defaultTagName: "progress",
    props: { "data-slot": "composer-attachment-progress", "aria-label": say("Uploading $1", name), max: 1, value: progress ?? undefined, ...props },
  });
});

export const AttachmentProgressDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Says the upload failed, as an alert; drawn only then. */
export const AttachmentError = forwardRef<HTMLSpanElement, PartProps<"span">>(function AttachmentError({ children, render, ...props }, ref) {
  const { attachment } = useAttachment();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: attachment.status === "failed",
    defaultTagName: "span",
    props: { role: "alert", "data-slot": "composer-attachment-error", ...props, children: children ?? say("Upload failed") },
  });
});

export const AttachmentErrorDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Uploads it again; drawn only once its upload failed. Named "Retry" and the file's name. */
export const AttachmentRetry = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentRetry({ onClick, children, render, ...props }, ref) {
  const { attachment, name, retry } = useAttachment();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: attachment.status === "failed",
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-attachment-retry",
      "aria-label": say("Retry $1", name),
      ...props,
      onClick: defaultAction(onClick, retry),
      children: children ?? say("Retry"),
    },
  });
});

export const AttachmentRetryDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Puts pasted text back in the box as text, taking it out of the tray; drawn only for pasted text. Named "Edit" and its name. */
export const AttachmentEdit = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentEdit(
  { onClick, onMouseDown, children, render, ...props },
  ref,
) {
  const { attachment, name, text, edit } = useAttachment();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    enabled: !!attachment.pasted && text !== null,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-attachment-edit",
      "aria-label": say("Edit $1", name),
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, edit),
      children: children ?? say("Edit"),
    },
  });
});

export const AttachmentEditDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Takes it out of the tray, stopping its upload; focus goes back to the text. Named "Remove" and the file's name. */
export const AttachmentRemove = forwardRef<HTMLButtonElement, PartProps<"button">>(function AttachmentRemove(
  { onClick, onMouseDown, children, render, ...props },
  ref,
) {
  const { name, remove } = useAttachment();
  const say = usePhrase();
  return usePart({
    render,
    ref,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "composer-attachment-remove",
      "aria-label": say("Remove $1", name),
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, remove),
      children: children ?? say("Remove"),
    },
  });
});

export const AttachmentRemoveDataAttributes = slotAttribute satisfies PartDataAttributes;
