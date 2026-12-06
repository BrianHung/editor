import type { EditorView } from "prosemirror-view";
import { facetValue } from "@editor-components/core";
import { mediaBlocks } from "./blocks";
import { insertMedia } from "./commands";
import { onEmptyLine } from "./plugin";

/** The link a paste is, when its text is one link and nothing else: `http(s)` or a `data:` URL. */
export function pastedURL(data: DataTransfer | null): string | null {
  const text = data?.getData("text/plain")?.trim() ?? "";
  return /^(?:https?:\/\/|data:)\S+$/i.test(text) ? text : null;
}

/**
 * What a link pasted alone on an empty line becomes, in this order:
 *
 * 1. The address of a file a media block shows (its `fileURL`: an image's, a video's) becomes that
 *    block, with the link as its source.
 * 2. Else a block that takes links (its `pasteLink`: an embed's) has it, to embed it or offer to.
 * 3. Else it is left to the text, as is a link pasted anywhere but an empty line: over selected
 *    text the link mark (`defineLink`) links the text, and elsewhere it is pasted as it is.
 *
 * Returns whether a block took it. The media blocks' plugin runs it for every paste of a lone link.
 */
export function pasteURL(view: EditorView, url: string): boolean {
  if (!onEmptyLine(view.state)) return false;
  const specs = facetValue(view.state, mediaBlocks);
  const file = specs.find((spec) => spec.fileURL?.(url));
  if (file && insertMedia(file.name, { [file.source ?? "src"]: url })(view.state, view.dispatch)) return true;
  return specs.some((spec) => spec.pasteLink?.(view, url));
}
