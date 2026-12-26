// In a browser the page's own document parses HTML (see server-dom.ts).

/** None: a browser has its own. */
export const serverDocument = (): Document | null => null;
