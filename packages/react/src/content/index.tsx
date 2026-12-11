import type { EditorMode } from "@editor-components/core";
import { ProseMirrorDoc, useIsEditorStatic } from "@handlewithcare/react-prosemirror";
import { type ComponentProps, createContext, useContext } from "react";
import { useMode } from "../hooks";

/** Props for `Editor.Content`: `ProseMirrorDoc`'s. */
export type ContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & { as?: ComponentProps<typeof ProseMirrorDoc>["as"] };

/** What the text says, to assistive technology, about each mode (its `aria-description`); empty says nothing. */
export type ModeLabels = Record<EditorMode, string>;

export const defaultModeLabels: ModeLabels = {
  edit: "",
  suggest: "Suggesting: edits are kept as suggestions",
  comment: "Commenting: select text to comment on it",
  view: "Viewing only",
};

/** The words for each mode: `<ModeLabels.Provider value={{ ...defaultModeLabels, view: "Lecture seule" }}>`. */
export const ModeLabels = createContext<ModeLabels>(defaultModeLabels);

/**
 * The editable text: `role="textbox"` with `aria-multiline`, which lets a menu point its
 * `aria-activedescendant` at an option while focus stays here. Outside the `"edit"` mode it has
 * `aria-readonly` (in `"comment"` and `"view"`), `data-mode`, and the mode's label as its
 * `aria-description`. Style it with `[data-slot=editor-content]`; it has no classes of its own.
 * Under `Editor.Static` it is the text and no more: no role, as any page's.
 */
export function Content(props: ContentProps) {
  const description = useContext(ModeLabels)[useMode()] || undefined;
  if (useIsEditorStatic()) return <ProseMirrorDoc data-slot="editor-content" {...props} />;
  return <ProseMirrorDoc role="textbox" aria-multiline="true" aria-description={description} data-slot="editor-content" {...props} />;
}
