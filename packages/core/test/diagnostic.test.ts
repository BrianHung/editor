import { expect, test, vi } from "vitest";
import { createState, defineNodes, isEditorError } from "../src";
import { editorError, logWarning } from "../src/internal";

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

  const range = editorError("core/example", "past the end", { kind: RangeError, cause: thrown });
  expect(range).toBeInstanceOf(RangeError);
  expect(range.cause).toBe(thrown);
  // Node's own errors carry codes of another shape, which aren't ours.
  expect(isEditorError(Object.assign(new Error("x"), { code: "ERR_X" }))).toBe(false);
});

test("a warning ends with its code", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  logWarning("core/example", "Something to fix.");
  expect(warn).toHaveBeenCalledWith("Something to fix. [core/example]");
  warn.mockRestore();
});
