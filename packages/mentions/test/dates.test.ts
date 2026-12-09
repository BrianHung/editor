import { getHTML, getText, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import {
  closeDatePicker,
  dateMention,
  datePickerOf,
  dateSuggestions,
  defineMentions,
  formatDate,
  formatLongDate,
  fromISODate,
  insertDateMention,
  openDatePicker,
  parseDate,
  setMentionDate,
  toISODate,
} from "../src";

// A Wednesday.
const today = "2026-12-09";

describe("dates", () => {
  test("ISO days in and out, local and calendar-checked", () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(fromISODate("2026-12-09")?.getDate()).toBe(9);
    expect(fromISODate("2026-02-30")).toBeNull();
    expect(fromISODate("Dec 9")).toBeNull();
  });

  test("words for days: relative, weekdays, next and last, counts, months and ISO", () => {
    const read = (text: string) => parseDate(text, { today });
    expect([read("today"), read("Tomorrow"), read("yesterday")]).toEqual(["2026-12-09", "2026-12-10", "2026-12-08"]);
    // The coming one, never today; next week's; the last one before today.
    expect([read("fri"), read("wednesday"), read("next friday"), read("next mon"), read("last fri")]).toEqual([
      "2026-12-11",
      "2026-12-16",
      "2026-12-18",
      "2026-12-14",
      "2026-12-04",
    ]);
    expect([read("in 3 days"), read("in 2 weeks"), read("2 days ago")]).toEqual(["2026-12-12", "2026-12-23", "2026-12-07"]);
    expect([read("dec 25"), read("25 December"), read("Jan 20, 2027"), read("2027-03-01")]).toEqual(["2026-12-25", "2026-12-25", "2027-01-20", "2027-03-01"]);
    expect([read("feb 30"), read("someday"), read(""), read("fr")]).toEqual([null, null, null, null]);
  });

  test("shown relative to today, in the locale", () => {
    expect(["2026-12-09", "2026-12-10", "2026-12-08"].map((d) => formatDate(d, { today, locale: "en-US" }))).toEqual(["Today", "Tomorrow", "Yesterday"]);
    expect(formatDate("2026-12-12", { today, locale: "en-US" })).toBe("Dec 12");
    expect(formatDate("2027-01-20", { today, locale: "en-US" })).toBe("Jan 20, 2027");
    expect(formatDate("2026-12-10", { today, locale: "fr" })).toBe("Demain");
    expect(formatDate("2026-12-12", { today, locale: "de" })).toBe("12. Dez.");
    expect(formatLongDate("2026-12-25", { locale: "en-US" })).toBe("December 25, 2026");
  });

  test("the @ list's days: Today and Tomorrow, then what the query starts or names", () => {
    const suggest = (query: string) => dateSuggestions(query, { today, locale: "en-US" }).map((s) => `${s.label} ${s.date}`);
    expect(suggest("")).toEqual(["Today 2026-12-09", "Tomorrow 2026-12-10"]);
    expect(suggest("tom")).toEqual(["Tomorrow 2026-12-10"]);
    expect(suggest("next f")).toEqual(["Next Friday 2026-12-18"]);
    expect(suggest("dec 25")).toEqual(["December 25, 2026 2026-12-25"]);
    expect(suggest("t")).toEqual([]);
    expect(suggest("ada")).toEqual([]);
  });
});

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content = "<p>Due</p>") => (current = setup(union(defineBasicExtension(), defineMentions()), content));

describe("date mentions", () => {
  test("keep their day through HTML and read as the day written out", () => {
    const { view, run, select } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-25", locale: "en-US" }));
    const html = getHTML(view.state.doc);
    expect(html).toContain('data-kind="date"');
    expect(html).toContain('data-date="2026-12-25"');
    expect(getText(view.state.doc)).toBe("Due@December 25, 2026 ");
    const back = page(html);
    expect(back.view.state.doc.child(0).child(1).attrs).toEqual(view.state.doc.child(0).child(1).attrs);
    expect(dateMention("2026-12-25", { locale: "en-US" })).toEqual({ id: "2026-12-25", kind: "date", label: "December 25, 2026", date: "2026-12-25" });
  });

  test("insertDateMention can open the picker, which a new day closes, the label following", () => {
    const { view, run, select } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-09", open: true, locale: "en-US" }));
    expect(datePickerOf(view.state)).toEqual({ pos: 4, date: "2026-12-09" });
    run(setMentionDate(4, "2026-12-18", { locale: "en-US" }));
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({ id: "2026-12-18", date: "2026-12-18", label: "December 18, 2026" });
    expect(datePickerOf(view.state)).toEqual({ pos: 4, date: "2026-12-18" });
    run(closeDatePicker());
    expect(datePickerOf(view.state)).toBeNull();
  });

  test("the picker follows its mention through edits, and closes when the selection moves or it goes", () => {
    const { view, run, select, type } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-09" }));
    run(openDatePicker(4));
    run((state, dispatch) => {
      dispatch?.(state.tr.insertText("Now ", 1));
      return true;
    });
    expect(datePickerOf(view.state)?.pos).toBe(8);
    select(2);
    expect(datePickerOf(view.state)).toBeNull();
    run(openDatePicker(8));
    run((state, dispatch) => {
      dispatch?.(state.tr.delete(8, 9));
      return true;
    });
    expect(datePickerOf(view.state)).toBeNull();
    // Not on another kind of mention.
    type(" ");
    expect(openDatePicker(1)(view.state)).toBe(false);
  });

  test("a click on a date mention opens its picker, the cursor after it", () => {
    const { view, run, select } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-09" }));
    const chip = view.dom.querySelector('[data-kind="date"]');
    expect(chip).not.toBeNull();
    const node = view.state.doc.nodeAt(4);
    if (!node) throw new Error("No mention at 4.");
    view.someProp("handleClickOn", (f) => f(view, 5, node, 4, new MouseEvent("click"), true));
    expect(datePickerOf(view.state)?.pos).toBe(4);
    expect(view.state.selection.from).toBe(5);
  });
});
