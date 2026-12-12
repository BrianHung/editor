import type { EditorMode } from "@editor-components/core";
import { ProseMirrorDoc, useIsEditorStatic } from "@handlewithcare/react-prosemirror";
import { type ComponentProps, createContext, useContext } from "react";
import { useMode } from "../hooks";

/** Props for `Editor.Content`: `ProseMirrorDoc`'s, and `unstyled`. */
export type ContentProps = Omit<ComponentProps<typeof ProseMirrorDoc>, "as"> & {
  as?: ComponentProps<typeof ProseMirrorDoc>["as"];
  /**
   * Take none of the library's CSS (base.css, content.css, a package's styles.css, a look), though the
   * page imports it for other editors: for text that a style of yours draws whole, as a message box
   * styled like the app's messages. Renders `data-unstyled`, which every library rule leaves out.
   */
  unstyled?: boolean;
};

/** What the text says, to assistive technology, about each mode (its `aria-description`); empty says nothing. */
export type ModeLabels = Record<EditorMode, string>;

/** The English words. */
const english: ModeLabels = {
  edit: "",
  suggest: "Suggesting: edits are kept as suggestions",
  comment: "Commenting: select text to comment on it",
  view: "Viewing only",
};

/** Other words for any of the modes: `<ModeLabels.Provider value={{ view: "Lecture seule" }}>`; the rest stay English. */
export const ModeLabels = createContext<Partial<ModeLabels>>({});

/**
 * The editable text: `role="textbox"` with `aria-multiline`, which lets a menu point its
 * `aria-activedescendant` at an option while focus stays here. Outside the `"edit"` mode it has
 * `aria-readonly` (in `"comment"` and `"view"`), `data-mode`, and the mode's label as its
 * `aria-description`. Style it with `[data-slot=editor-content]`; it has no classes of its own.
 * Under `Editor.Static` it is the text and no more: no role, as any page's. With `unstyled`, the
 * library's stylesheets leave it alone.
 */
export function Content({ unstyled, ...props }: ContentProps) {
  const mode = useMode();
  const description = (useContext(ModeLabels)[mode] ?? english[mode]) || undefined;
  const unstyledAttr = unstyled || undefined;
  if (useIsEditorStatic()) return <ProseMirrorDoc data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />;
  return (
    <ProseMirrorDoc role="textbox" aria-multiline="true" aria-description={description} data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />
  );
}
