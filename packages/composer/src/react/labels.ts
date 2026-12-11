import { createContext } from "react";

/** Words the parts say: `<ComposerLabels.Provider value={{ ...defaultComposerLabels, send: "Envoyer" }}>`. */
export interface ComposerLabels {
  /** The send button's name. */
  send: string;
  /** The send button's name while editing. */
  save: string;
  /** The cancel button's name, and its text when it has none of its own. */
  cancel: string;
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
}

export const defaultComposerLabels: ComposerLabels = {
  send: "Send",
  save: "Save",
  cancel: "Cancel",
  attachments: "Attachments",
  remove: "Remove",
  retry: "Retry",
  uploading: "Uploading",
  failed: "Upload failed",
};

export const ComposerLabels = createContext<ComposerLabels>(defaultComposerLabels);
