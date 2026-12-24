import type { EditorMode } from "@editor-components/core";
import { ProseMirrorDoc, useEditorEffect, useIsEditorStatic } from "@handlewithcare/react-prosemirror";
import type { ComponentProps, CSSProperties } from "react";
import { useMode, usePhrase } from "../hooks";
import { type PartDataAttributes, slotAttribute } from "../part";

/** Props for `Editor.Content`: `ProseMirrorDoc`'s. */
export type ContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & {
  /** The element the text is rendered as. Default a `div`. */
  as?: ComponentProps<typeof ProseMirrorDoc>["as"] | undefined;
};

/**
 * What ProseMirror needs of the text's element to edit it, as prosemirror-view's own stylesheet
 * has it: spaces and line breaks kept, and long words broken. A style you pass goes over these.
 */
const EDITABLE: CSSProperties = { whiteSpace: "pre-wrap", overflowWrap: "break-word" };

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
 * read-only in the `"comment"` and `"view"` modes. It draws nothing of its own: its look, and the
 * text's, are the classes you give it and the ones `nodeAttributes` gives each node.
 */
export function Content({ as, style, ...given }: ContentProps) {
  const props = { ...(as ? { as } : {}), ...given, style: { ...EDITABLE, ...style } };
  const mode = useMode();
  const say = usePhrase();
  const description = descriptions[mode] ? say(descriptions[mode]) : undefined;
  useDescribedDoc();
  if (useIsEditorStatic()) return <ProseMirrorDoc data-slot="editor-content" {...props} />;
  return <ProseMirrorDoc role="textbox" aria-multiline="true" aria-description={description} data-slot="editor-content" {...props} />;
}

export const ContentDataAttributes = slotAttribute satisfies PartDataAttributes;
