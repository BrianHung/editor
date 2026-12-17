import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { type UseCompletionPreviewOptions, useCompletionPreview } from "../src/react";

afterEach(cleanup);

/** A popup at y 100 with a list of rows 30px tall from its top, `highlighted` marked as the parts mark it. */
function popupWith(highlighted: number) {
  const popup = document.createElement("div");
  const list = document.createElement("div");
  list.dataset.slot = "autocomplete-list";
  popup.append(list);
  popup.getBoundingClientRect = () => new DOMRect(0, 100, 200, 90);
  for (let i = 0; i < 3; i++) {
    const row = document.createElement("div");
    row.dataset.slot = "autocomplete-item";
    if (i === highlighted) row.dataset.highlighted = "";
    row.getBoundingClientRect = () => new DOMRect(0, 100 + i * 30, 200, 30);
    list.append(row);
  }
  document.body.append(popup);
  return popup;
}

test("the preview waits for the highlight to move, then centers on the highlighted row", () => {
  const popup = popupWith(0);
  const initialProps: UseCompletionPreviewOptions<string> = { open: true, highlighted: 0, preview: "first" };
  const { result, rerender } = renderHook((props) => useCompletionPreview(popup, props), { initialProps });
  // A list just opened shows only its rows.
  expect(result.current.preview).toBeUndefined();

  popup.querySelector("[data-highlighted]")?.removeAttribute("data-highlighted");
  popup.querySelectorAll<HTMLElement>("[data-slot=autocomplete-item]")[1]!.dataset.highlighted = "";
  rerender({ open: true, highlighted: 1, preview: "second" });
  expect(result.current).toEqual({ preview: "second", top: 45 });

  // A list opened again waits again, until the pointer moves over the popup.
  rerender({ open: false, highlighted: -1, preview: undefined });
  rerender({ open: true, highlighted: 1, preview: "second" });
  expect(result.current.preview).toBeUndefined();
  act(() => void fireEvent.pointerMove(popup));
  expect(result.current.preview).toBe("second");
  popup.remove();
});
