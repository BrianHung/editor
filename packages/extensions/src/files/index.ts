import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { defineFacet, definePlugin, type Extension, type Facet, facetValue } from "@editor-components/core";

/** What a `defineFilePasteHandler` handler is given: the files pasted, and the paste. */
export interface FilePasteOptions {
  view: EditorView;
  event: ClipboardEvent;
  /** The files on the clipboard, in order; never empty. */
  files: File[];
}

/** What a `defineFileDropHandler` handler is given: the files dropped, the drop, and where it fell. */
export interface FileDropOptions {
  view: EditorView;
  event: DragEvent;
  /** The files dropped, in order; never empty. */
  files: File[];
  /** The document position under the pointer. */
  pos: number;
}

/** Takes files pasted or dropped and returns true, or returns false to leave them to the next handler and then to the editor. */
export type FileHandler<Options> = (options: Options) => boolean;

/**
 * Whether the clipboard's files are only a picture of the text it holds as HTML: Word, Excel,
 * PowerPoint and Numbers on macOS put a PNG of the copied text beside it, which Chrome lists as a
 * file. HTML with text and no image is what was copied, so it is pasted as text.
 */
function isPictureOfText(view: EditorView, data: DataTransfer | null): boolean {
  const html = data?.getData("text/html");
  const Parser = view.dom.ownerDocument.defaultView?.DOMParser;
  if (!html || !Parser) return false;
  const { body } = new Parser().parseFromString(html, "text/html");
  return !!body.textContent?.trim() && !body.querySelector("img");
}

/** One plugin for both facets: it asks the handlers in priority order, first one to take the files wins. */
const filesPlugin: Extension<never, never> = definePlugin(
  () =>
    new Plugin({
      props: {
        handlePaste(view, event) {
          const files = Array.from(event.clipboardData?.files ?? []);
          if (!files.length || isPictureOfText(view, event.clipboardData)) return false;
          return facetValue(view.state, filePasteHandlers).some((handle) => handle({ view, event, files }));
        },
        handleDrop(view, event, _slice, moved) {
          const files = Array.from(event.dataTransfer?.files ?? []);
          // A drag inside the editor moves its content, never files. ProseMirror asks only for a drop
          // that has a position, and prevents its default when a handler takes it.
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (moved || !files.length || !at) return false;
          return facetValue(view.state, fileDropHandlers).some((handle) => handle({ view, event, files, pos: at.pos }));
        },
      },
    }),
);

/** The handlers of pasted files, highest priority first. */
const filePasteHandlers: Facet<FileHandler<FilePasteOptions>> = defineFacet<FileHandler<FilePasteOptions>>({
  name: "filePasteHandlers",
  enables: filesPlugin,
});

/** The handlers of dropped files, highest priority first. */
const fileDropHandlers: Facet<FileHandler<FileDropOptions>> = defineFacet<FileHandler<FileDropOptions>>({
  name: "fileDropHandlers",
  enables: filesPlugin,
});

/**
 * Files pasted into the editor come to `handler` first, before the clipboard's text or HTML:
 * `defineFilePasteHandler(({ view, files }) => upload(view, files))`. Return true when it took them.
 * Handlers run highest priority first, until one does.
 */
export const defineFilePasteHandler = (handler: FileHandler<FilePasteOptions>): Extension<never, never> => filePasteHandlers.of(handler);

/**
 * Files dropped on the editor from outside it come to `handler`, with the position they fell at:
 * `defineFileDropHandler(({ view, files, pos }) => upload(view, files, pos))`. Return true when it
 * took them; ProseMirror then prevents the drop's default. Handlers run highest priority first, until one does.
 */
export const defineFileDropHandler = (handler: FileHandler<FileDropOptions>): Extension<never, never> => fileDropHandlers.of(handler);

/**
 * A size in bytes as people read it: `8 B`, `24.5 KB`, `3 MB`. Powers of 1024, one decimal under
 * ten units and none above.
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const shown = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${shown} ${units[unit]}`;
}
