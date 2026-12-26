// The document HTML is read with where there is no DOM, on a server: linkedom's, so a
// server parses `defaultContent` by the schema's own `parseDOM` rules, as the browser will, and
// renders the document the editor hydrates to. A browser build takes `server-dom.browser.ts`
// instead (package.json's `#server-dom`), and never loads it.
import { parseHTML } from "linkedom";

let made: Document | undefined;

/** A document to parse HTML with, made once. */
export const serverDocument = (): Document | null => (made ??= parseHTML("<!doctype html><html><body></body></html>").document);
