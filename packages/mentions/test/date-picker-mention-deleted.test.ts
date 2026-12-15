import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { defineMentions } from "../src";
import { datePickerOf, defineDateMentions } from "../src/dates";
import { openDatePicker } from "../src/dates/picker";

const day = (iso: string) => `<span data-node="mention" data-kind="date" data-id="${iso}" data-date="${iso}">@${iso}</span>`;

test("deleting the date mention whose picker is open closes it, rather than moving it onto the mention after", () => {
  const { view, destroy } = setup(
    union(defineBasicExtension(), defineMentions(), defineDateMentions()),
    `<p>Due ${day("2026-12-09")}${day("2026-12-25")}</p>`,
  );
  expect(view.state.doc.nodeAt(5)?.attrs.date).toBe("2026-12-09");
  openDatePicker(5)(view.state, view.dispatch);
  expect(datePickerOf(view.state)).toMatchObject({ pos: 5, date: "2026-12-09" });
  // Another peer (or a command) deletes the open mention; the selection isn't touched.
  view.dispatch(view.state.tr.delete(5, 6));
  expect(datePickerOf(view.state)).toBeNull();
  destroy();
});
