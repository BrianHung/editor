import { createContext } from "react";

/** Words the parts say: `<ComposerLabels.Provider value={{ ...defaultComposerLabels, send: "Envoyer" }}>`. */
export interface ComposerLabels {
  /** The send button's name. */
  send: string;
  /** The send button's name while editing. */
  save: string;
  /** The cancel button's name, and its text when it has none of its own. */
  cancel: string;
}

export const defaultComposerLabels: ComposerLabels = { send: "Send", save: "Save", cancel: "Cancel" };

export const ComposerLabels = createContext<ComposerLabels>(defaultComposerLabels);
