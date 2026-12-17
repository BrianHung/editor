import { isSafeURL } from "@editor-components/extensions/link";
import { expect, test } from "vitest";

test("isSafeURL reads schemes like a browser and filters them", () => {
  // isSafeURL reads the scheme as a browser does, and lets through only the schemes, data types and relative URLs asked for
  for (const bad of ["javascript:alert(1)", "java\tscript:alert(1)", " \u0001javascript:alert(1)", "JAVASCRIPT:x", "data:text/html,x", "vbscript:x", ""])
    expect(isSafeURL(bad)).toBe(false);
  for (const good of ["/docs", "#top", "a.png", "https://a.com", "mailto:a@b.co", "tel:123"]) expect(isSafeURL(good)).toBe(true);
  const picture = { schemes: ["http", "https", "blob"], data: ["image/"] };
  expect(isSafeURL("data:image/png;base64,AA", picture)).toBe(true);
  expect(isSafeURL("data:text/html,x", picture)).toBe(false);
  expect(isSafeURL("mailto:a@b.co", picture)).toBe(false);
  expect(isSafeURL("blob:https://a.com/1", picture)).toBe(true);
  expect(isSafeURL("data:application/pdf,x", { data: (type) => type === "application/pdf" })).toBe(true);
  expect(isSafeURL("/frame", { schemes: ["https"], relative: false })).toBe(false);
});
