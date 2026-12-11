import { definePlugin, Priority, union, withPriority } from "@editor-components/core";
import type { Schema } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ColorResolver, Palette } from "../color";
import { clipboardSerializer, clipboardText } from "./copy";
import { NOTION_BLOCKS, notionBlocksToHTML } from "./notion";
import { normalizePastedHTML } from "./paste";

/** Whether Shift is held in a view, for ⌘⇧V, which pastes plain text: per view, as the view's own input state is. */
const shiftHeld = new WeakMap<EditorView, boolean>();
/** Notion's blocks handed back to the view as HTML, which comes back through `handlePaste` with the same event. */
const pasting = new WeakSet<Event>();

/** Which lists a schema has: flat ones when it has a node of prosemirror-flat-list's group. */
const listsOf = (schema: Schema) => (Object.values(schema.nodes).some((type) => type.isInGroup("flatList")) ? "flat" : "nested");

/** Options for `defineClipboard`. */
export interface ClipboardOptions {
  /**
   * How copied HTML writes colors, for apps that don't have your palette's CSS: a resolver, or a
   * palette and the scheme to write (`{ palette, scheme: "light" }`), as `colorSerializer` takes them.
   * Default: as the editor draws them, which is `var(--editor-color-…)` for a palette's names.
   */
  colors?: ColorResolver | { palette: Palette; scheme: "light" | "dark" };
}

/**
 * Copy and paste with other apps.
 *
 * - Pasted from Word (desktop and web), Google Docs and Notion, content comes in as those apps show
 *   it: Word's list paragraphs as nested lists, Google Docs' styled runs as marks with its wrapper
 *   gone, and Notion's blocks (read from its own clipboard data when it is there) as to-dos, toggles,
 *   callouts, colors, code with its language and tables. `<details>` is a toggle list.
 * - Copied, HTML has to-dos as checkbox lists, code with a `language-*` class and tables with borders,
 *   and plain text is the words, unless another extension writes it (Markdown's `defineMarkdownCopy`).
 *
 * Pasted colors are kept as `defineColor({ paste })` says; by default they are dropped.
 */
export function defineClipboard({ colors }: ClipboardOptions = {}) {
  // Plain text at the lowest priority, so any other extension's (Markdown's `defineMarkdownCopy`, math's) is used instead.
  const text = withPriority(
    definePlugin(() => new Plugin({ props: { clipboardTextSerializer: (slice) => clipboardText(slice) } })),
    Priority.lowest,
  );
  const html = definePlugin(
    ({ schema }) =>
      new Plugin({
        props: {
          transformPastedHTML: (html, view) => normalizePastedHTML(html, view.dom.ownerDocument, { lists: listsOf(view.state.schema) }),
          clipboardSerializer: clipboardSerializer(schema, colors),
          handleDOMEvents: {
            keydown: (view, event) => {
              shiftHeld.set(view, event.shiftKey);
              return false;
            },
            keyup: (view, event) => {
              shiftHeld.set(view, event.shiftKey);
              return false;
            },
          },
          handlePaste(view, event) {
            const json = event.clipboardData?.getData(NOTION_BLOCKS);
            if (!json || shiftHeld.get(view) || pasting.has(event) || view.state.selection.$from.parent.type.spec.code) return false;
            const html = notionBlocksToHTML(json, view.dom.ownerDocument, { lists: listsOf(view.state.schema) });
            if (!html) return false;
            pasting.add(event);
            return view.pasteHTML(html, event);
          },
        },
      }),
  );
  return union(html, text);
}
