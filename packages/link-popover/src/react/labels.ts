import { createContext, useContext, useMemo } from "react";

/** The words the link popover's parts say. */
export interface LinkPopoverLabels {
  /** The href field's name, for screen readers. */
  field: string;
  /** The href field while it is empty. */
  placeholder: string;
  edit: string;
  remove: string;
  copy: string;
}

/** The English words. */
const english: LinkPopoverLabels = {
  field: "Link",
  placeholder: "Paste or type a link",
  edit: "Edit link",
  remove: "Remove link",
  copy: "Copy link",
};

/** Other words for any of them: `<LinkPopoverLabels.Provider value={{ … }}>`; the rest stay English. */
export const LinkPopoverLabels = createContext<Partial<LinkPopoverLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useLinkPopoverLabels(): LinkPopoverLabels {
  const words = useContext(LinkPopoverLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}
