import type { EditorMode } from "@editor-components/core";
import { ProseMirrorDoc, useEditorEffect, useIsEditorStatic } from "@handlewithcare/react-prosemirror";
import type { ComponentProps } from "react";
import { useMode, usePhrase } from "../hooks";

/** Props for `Editor.Content`: `ProseMirrorDoc`'s, and `unstyled`. */
export type ContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & {
  /** The element the text is rendered as. Default a `div`. */
  as?: ComponentProps<typeof ProseMirrorDoc>["as"] | undefined;
  /**
   * Take none of the library's CSS (base.css, content.css, a package's styles.css, a look), though the
   * page imports it for other editors: for text that a style of yours draws whole, as a message box
   * styled like the app's messages. Renders `data-unstyled`, which every library rule leaves out.
   */
  unstyled?: boolean | undefined;
};

/** What the text says, to assistive technology, about each mode (its `aria-description`); empty says nothing. */
const descriptions: Record<EditorMode, string> = {
  edit: "",
  suggest: "Suggesting: edits are kept as suggestions",
  comment: "Commenting: select text to comment on it",
  view: "Viewing only",
};

/**
 * Keeps the text's element described by the document's view description, which prosemirror-view
 * finds a position by (`posAtCoords`, a click's start). react-prosemirror makes a new view on an
 * element whose document is already drawn by making ProseMirror's own description of it and then
 * destroying it, which takes the element's off with it while the React one goes on drawing: every
 * point then answers -1, and the first click in an empty box (Safari's caret lands after its line
 * break) throws. Runs after the view's document is drawn, for each view.
 */
function useDescribedDoc() {
  useEditorEffect((view) => {
    const described = Reflect.get(view, "docView");
    if (described && Reflect.get(view.dom, "pmViewDesc") !== described) Reflect.set(view.dom, "pmViewDesc", described);
  });
}

/**
 * The editable text, `role="textbox"` with `aria-multiline` and `[data-slot=editor-content]`,
 * read-only in the `"comment"` and `"view"` modes.
 */
export function Content({ unstyled, as, ...given }: ContentProps) {
  const props = as ? { as, ...given } : given;
  const mode = useMode();
  const say = usePhrase();
  const description = descriptions[mode] ? say(descriptions[mode]) : undefined;
  const unstyledAttr = unstyled || undefined;
  useDescribedDoc();
  if (useIsEditorStatic()) return <ProseMirrorDoc data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />;
  return (
    <ProseMirrorDoc role="textbox" aria-multiline="true" aria-description={description} data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />
  );
}
