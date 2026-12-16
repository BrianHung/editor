import type { EditorMode } from "@editor-components/core";
import { ProseMirrorDoc, useIsEditorStatic } from "@handlewithcare/react-prosemirror";
import { type ComponentProps, createContext, useContext } from "react";
import { useMode } from "../hooks";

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
 * The editable text, `role="textbox"` with `aria-multiline` and `[data-slot=editor-content]`,
 * read-only in the `"comment"` and `"view"` modes.
 */
export function Content({ unstyled, as, ...given }: ContentProps) {
  const props = as ? { as, ...given } : given;
  const mode = useMode();
  const description = (useContext(ModeLabels)[mode] ?? english[mode]) || undefined;
  const unstyledAttr = unstyled || undefined;
  if (useIsEditorStatic()) return <ProseMirrorDoc data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />;
  return (
    <ProseMirrorDoc role="textbox" aria-multiline="true" aria-description={description} data-slot="editor-content" data-unstyled={unstyledAttr} {...props} />
  );
}
