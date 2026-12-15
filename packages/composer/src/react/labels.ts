import { createContext, useContext, useMemo } from "react";

/** Words the parts say. */
export interface ComposerLabels {
  /** The send button's name. */
  send: string;
  /** The send button's name while editing. */
  save: string;
  /** The stop button's name. */
  stop: string;
  /** The cancel button's name, and its text when it has none of its own. */
  cancel: string;
  /** The attach button's name. */
  attach: string;
  /** The tray's name. */
  attachments: string;
  /** Before a file's name: its remove button's name. */
  remove: string;
  /** Before a file's name: its retry button's name. */
  retry: string;
  /** Before a file's name: its progress bar's name. */
  uploading: string;
  /** A file that didn't upload. */
  failed: string;
  /** The expand button's name. */
  expand: string;
  /** Before pasted text's name: its edit button's name, and its text. */
  edit: string;
  /** How many lines a text file has. */
  lines: (count: number) => string;
}

/** The English words. */
const english: ComposerLabels = {
  send: "Send",
  save: "Save",
  cancel: "Cancel",
  stop: "Stop",
  attach: "Attach files",
  attachments: "Attachments",
  remove: "Remove",
  retry: "Retry",
  uploading: "Uploading",
  failed: "Upload failed",
  expand: "Expand",
  edit: "Edit",
  lines: (count) => (count === 1 ? "1 line" : `${count.toLocaleString("en")} lines`),
};

/** Other words for any of them: `<ComposerLabels.Provider value={{ … }}>`; the rest stay English. */
export const ComposerLabels = createContext<Partial<ComposerLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useComposerLabels(): ComposerLabels {
  const words = useContext(ComposerLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}
