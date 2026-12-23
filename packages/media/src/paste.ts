import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { insertMedia } from "./commands";
import { isMedia, mediaBlockFacet } from "./schema";

// A link to an image or a video pasted on an empty line, as that media block.

/**
 * Whether the cursor is on an empty line a pasted link may stand in place of: an empty textblock
 * that isn't code or a media block's caption.
 */
function onEmptyLine(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  const line = $from.parent;
  return empty && $from.depth > 0 && line.isTextblock && !line.type.spec.code && line.content.size === 0 && !isMedia(state, line);
}

/**
 * Whether a paste is an image copied from a web page: its HTML has the `<img>`, with the image's own
 * address, so the editor pastes that rather than upload the copy that comes with it or link its URL.
 */
export const isCopiedImage = (data: DataTransfer): boolean => /<img[\s>]/i.test(data.getData("text/html"));

/** The link a paste is, when its text is one link and nothing else: `http(s)` or a `data:` URL. */
export function pastedURL(data: DataTransfer | null): string | null {
  const text = data?.getData("text/plain")?.trim() ?? "";
  return /^(?:https?:\/\/|data:)\S+$/i.test(text) ? text : null;
}

/**
 * Put a link pasted alone on an empty line into the block that takes it, a media block of its file
 * or one that takes links, returning whether one did.
 */
export function pasteMediaURL(view: EditorView, url: string): boolean {
  if (!onEmptyLine(view.state)) return false;
  const specs = mediaBlockFacet.get(view.state);
  const file = specs.find((spec) => spec.fileURL?.(url));
  if (file && insertMedia(file.name, { [file.source ?? "src"]: url })(view.state, view.dispatch)) return true;
  return specs.some((spec) => spec.pasteLink?.(view, url));
}
