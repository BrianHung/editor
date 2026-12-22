import { Effect } from "@editor-components/core";
import { PluginKey, type SelectionBookmark } from "prosemirror-state";

/** The plugin's state: while a margin drag runs, the selection from before it, kept mapped. */
export const key = new PluginKey<SelectionBookmark | null>("block-selection");

/** Remember the selection from before a marquee drag (a bookmark), or forget it (null). */
export const setBefore = Effect.define<SelectionBookmark | null>({ name: "setBefore", map: (bookmark, mapping) => bookmark?.map(mapping) ?? null });
