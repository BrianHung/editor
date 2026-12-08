import { createContext } from "react";

/** The words a code block's header and caption say. */
export interface CodeBlockLabels {
  /** The language button's text for a block with no language. */
  plainText: string;
  /** Before the language, for screen readers: "Language: TypeScript". */
  language: string;
  copy: string;
  wrap: string;
  caption: string;
  captionPlaceholder: string;
}

/** The English labels. */
export const defaultCodeBlockLabels: CodeBlockLabels = {
  plainText: "Plain text",
  language: "Language",
  copy: "Copy code",
  wrap: "Wrap code",
  caption: "Caption",
  captionPlaceholder: "Write a caption…",
};

/** Other words for code blocks: wrap the editor in `<CodeBlockLabels.Provider value={…}>`. */
export const CodeBlockLabels = createContext<CodeBlockLabels>(defaultCodeBlockLabels);
