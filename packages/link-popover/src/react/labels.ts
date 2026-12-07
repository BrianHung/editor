import { createContext } from "react";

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

/** The English labels. */
export const defaultLinkPopoverLabels: LinkPopoverLabels = {
  field: "Link",
  placeholder: "Paste or type a link",
  edit: "Edit link",
  remove: "Remove link",
  copy: "Copy link",
};

/** Other words for the link popover: `<LinkPopoverLabels.Provider value={{ ...defaultLinkPopoverLabels, … }}>`. */
export const LinkPopoverLabels = createContext<LinkPopoverLabels>(defaultLinkPopoverLabels);
