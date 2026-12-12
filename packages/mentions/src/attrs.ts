/** A mention's optional attributes, each written to HTML as `data-<name>` when set. */
export const OPTIONAL = ["icon", "identifier", "status", "url", "date", "end", "timeZone", "format"] as const;

/** The `data-*` attribute an optional attribute is written as: `timeZone` is `data-time-zone`. */
export const dataAttr = (name: string): string => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
