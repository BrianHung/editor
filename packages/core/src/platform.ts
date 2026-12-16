// The platform as prosemirror-keymap and prosemirror-view test for it; neither exports its test.

const nav = typeof navigator !== "undefined" ? navigator : null;

/** Whether `Mod` is ⌘ (prosemirror-keymap's test). */
export const mac = !!nav && /Mac|iP(hone|[oa]d)/.test(nav.platform);

/** Whether this is Safari's engine (prosemirror-view's test). */
export const safari = !!nav && /Apple Computer/.test(nav.vendor);
