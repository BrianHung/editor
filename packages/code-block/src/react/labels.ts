import { createContext, useContext, useMemo } from "react";

/** The words a code block's header and caption say. */
export interface CodeBlockLabels {
  /** The language button's text for a block with no language. */
  plainText: string;
  /** Before the language, for screen readers: "Language: TypeScript". */
  language: string;
  copy: string;
  wrap: string;
  /** What an empty caption shows. */
  captionPlaceholder: string;
}

/** The English words. */
const english: CodeBlockLabels = {
  plainText: "Plain text",
  language: "Language",
  copy: "Copy code",
  wrap: "Wrap code",
  captionPlaceholder: "Write a caption…",
};

/** Other words for any of them: `<CodeBlockLabels.Provider value={{ … }}>`; the rest stay English. */
export const CodeBlockLabels = createContext<Partial<CodeBlockLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useCodeBlockLabels(): CodeBlockLabels {
  const words = useContext(CodeBlockLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}
