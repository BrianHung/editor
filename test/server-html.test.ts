import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createState, parseContent } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { expect, test } from "vitest";
import { pageSetup } from "@/components/page-editor";

const fixtures = join(import.meta.dirname, "../packages/extensions/test/fixtures/paste");

/** What `read` returns run as on a server, with no page: HTML is read with linkedom. */
function onServer<T>(read: () => T): T {
  const page = Object.getOwnPropertyDescriptor(globalThis, "document")!;
  Object.defineProperty(globalThis, "document", { value: undefined, configurable: true });
  try {
    return read();
  } finally {
    Object.defineProperty(globalThis, "document", page);
  }
}

// A server renders `defaultContent` from what it parses, and the browser hydrates what it parses:
// the two must agree, or the first paint isn't the editor's document.
test("HTML reads the same on a server as in a browser", () => {
  // every paste fixture's HTML, and the page's own HTML of each, parse to the same document with linkedom as with the browser's DOM
  for (const lists of ["nested", "flat"] as const) {
    const { schema } = createState(pageSetup({ lists }));
    for (const source of readdirSync(fixtures).filter((entry) => !entry.includes("."))) {
      for (const name of readdirSync(join(fixtures, source)).filter((file) => file.endsWith(".html"))) {
        const html = readFileSync(join(fixtures, source, name), "utf8");
        // The fixture, and the page's own HTML of it, as a server's `defaultContent` would be.
        for (const [what, text] of [
          ["", html],
          [" as written", htmlOf(parseContent(schema, html))],
        ] as const)
          expect(onServer(() => parseContent(schema, text)).toJSON(), `${lists} lists, ${source}/${name}${what}`).toEqual(parseContent(schema, text).toJSON());
      }
    }
  }
});
