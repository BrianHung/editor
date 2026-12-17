import { expect, test, vi } from "vitest";
import { createState, defineNodes, isEditorError } from "../src";
import { editorError, logWarning } from "../src/internal";

// Another package's codes, added as a third party adds its own.
declare module "../src/diagnostic-codes" {
  interface DiagnosticCodes {
    "example/past-the-end": "example";
  }
}

test("an error the packages throw carries its code, and keeps its standard class", () => {
  const thrown = (() => {
    try {
      createState(defineNodes({ text: {} }));
    } catch (error) {
      return error;
    }
  })();
  expect(isEditorError(thrown, "core/no-doc-node")).toBe(true);
  expect(isEditorError(thrown, "core/no-text-node")).toBe(false);
  // @ts-expect-error A code no package raises doesn't compile.
  expect(isEditorError(thrown, "core/no-doc")).toBe(false);

  const range = editorError("example/past-the-end", "past the end", { kind: RangeError, cause: thrown });
  expect(range).toBeInstanceOf(RangeError);
  expect(range.cause).toBe(thrown);
  // Node's own errors carry codes of another shape, which aren't ours.
  expect(isEditorError(Object.assign(new Error("x"), { code: "ERR_X" }))).toBe(false);
});

test("a warning ends with its code", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  logWarning("example/past-the-end", "Something to fix.");
  expect(warn).toHaveBeenCalledWith("Something to fix. [example/past-the-end]");
  warn.mockRestore();
});
