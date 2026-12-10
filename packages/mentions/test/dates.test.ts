import { addEffects, getHTML, getText, remote, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { setup } from "@editor-components/test-utils";
import { Fragment } from "prosemirror-model";
import { afterEach, describe, expect, test } from "vitest";
import {
  closeDatePicker,
  dateLabel,
  dateMention,
  datePickerOf,
  dateSuggestions,
  defineMentions,
  firstDayOfWeek,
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
    // The coming one, never today; the last one before today.
    expect([read("fri"), read("wednesday"), read("last fri")]).toEqual(["2026-12-11", "2026-12-16", "2026-12-04"]);
    expect([read("in 3 days"), read("in 2 weeks"), read("2 days ago")]).toEqual(["2026-12-12", "2026-12-23", "2026-12-07"]);
    expect([read("dec 25"), read("25 December"), read("Jan 20, 2027"), read("2027-03-01")]).toEqual(["2026-12-25", "2026-12-25", "2027-01-20", "2027-03-01"]);
    expect([read("feb 30"), read("someday"), read(""), read("fr")]).toEqual([null, null, null, null]);
  });

  test("next friday is in next week, counted from the locale's first day, and never the coming one", () => {
    expect([firstDayOfWeek("en-US"), firstDayOfWeek("fr-FR")]).toEqual([0, 1]);
    const next = (text: string, on: string, locale: string) => parseDate(text, { today: on, locale });
    // On Wednesday the 9th: next week's Friday, the 18th, in either week.
    expect([next("next friday", today, "en-US"), next("next friday", today, "fr-FR")]).toEqual(["2026-12-18", "2026-12-18"]);
    // Monday: in a week from Monday, next week's is the 14th, after the coming one; from Sunday,
    // next week's would be the coming one, so it is the one after.
    expect([next("next mon", today, "fr-FR"), next("next mon", today, "en-US"), next("mon", today, "en-US")]).toEqual([
      "2026-12-21",
      "2026-12-21",
      "2026-12-14",
    ]);
    // On a Saturday, "sunday" is tomorrow and "next sunday" a week on.
    const saturday = "2026-12-12";
    expect([next("sunday", saturday, "en-US"), next("next sunday", saturday, "en-US"), next("next sunday", saturday, "fr-FR")]).toEqual([
      "2026-12-13",
      "2026-12-20",
      "2026-12-20",
    ]);
  });

  test("a day without a year is its next one, today included", () => {
    const read = (text: string, on: string) => parseDate(text, { today: on });
    expect([read("jan 5", "2026-12-26"), read("dec 26", "2026-12-26"), read("dec 25", "2026-12-26")]).toEqual(["2027-01-05", "2026-12-26", "2027-12-25"]);
    expect(read("feb 29", "2026-03-01")).toBe("2028-02-29");
  });

  test("counts are one to five digits: nothing that throws, overflows or reads a sign", () => {
    const read = (text: string) => parseDate(text, { today });
    expect(() => read("in 200000000 days")).not.toThrow();
    expect([read("in 200000000 days"), read("in 3000000 days"), read("in -3 days"), read("in 1e2 days"), read("-3 days ago")]).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect([read("in 99999 days"), read("in 99999 weeks")]).toEqual(["2300-09-23", "3943-06-16"]);
    expect([read("1e1 dec"), read("dec 5 99999")]).toEqual([null, null]);
    expect(() => dateSuggestions("in 200000000 days", { today })).not.toThrow();
  });

  test("shown relative to today, in the locale", () => {
    expect(["2026-12-09", "2026-12-10", "2026-12-08"].map((d) => formatDate(d, { today, locale: "en-US" }))).toEqual(["Today", "Tomorrow", "Yesterday"]);
    expect(formatDate("2026-12-12", { today, locale: "en-US" })).toBe("Dec 12");
    expect(formatDate("2027-01-20", { today, locale: "en-US" })).toBe("Jan 20, 2027");
    expect(formatDate("2026-12-10", { today, locale: "fr" })).toBe("Demain");
    expect(formatDate("2026-12-12", { today, locale: "de" })).toBe("12. Dez.");
    expect(formatLongDate("2026-12-25", { locale: "en-US" })).toBe("December 25, 2026");
    expect(formatLongDate("2026-12-25", { locale: "fr" })).toBe("25 décembre 2026");
    // The label a mention stores is the same whoever writes it.
    expect(dateLabel("2026-12-05")).toBe("December 5, 2026");
  });

  test("the @ list's days: Today and Tomorrow, then what the query starts or names", () => {
    const suggest = (query: string) => dateSuggestions(query, { today, locale: "en-US" }).map((s) => `${s.label} ${s.date}`);
    expect(suggest("")).toEqual(["Today 2026-12-09", "Tomorrow 2026-12-10"]);
    expect(suggest("tom")).toEqual(["Tomorrow 2026-12-10"]);
    expect(suggest("next f")).toEqual(["Friday, Dec 18 2026-12-18"]);
    expect(suggest("dec 25")).toEqual(["December 25, 2026 2026-12-25"]);
    expect(suggest("t")).toEqual([]);
    expect(suggest("ada")).toEqual([]);
    // In the locale, from Intl; the words typed stay English.
    expect(dateSuggestions("", { today, locale: "fr" }).map((s) => s.label)).toEqual(["Aujourd’hui", "Demain"]);
    expect(dateSuggestions("next f", { today, locale: "fr" }).map((s) => s.label)).toEqual(["vendredi 18 déc."]);
  });
});

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content = "<p>Due</p>") => (current = setup(union(defineBasicExtension(), defineMentions()), content));

describe("date mentions", () => {
  test("keep their day through HTML and read as the day written out", () => {
    const { view, run, select } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-25" }));
    const html = getHTML(view.state.doc);
    expect(html).toContain('data-kind="date"');
    expect(html).toContain('data-date="2026-12-25"');
    expect(getText(view.state.doc)).toBe("Due@December 25, 2026 ");
    const back = page(html);
    expect(back.view.state.doc.child(0).child(1).attrs).toEqual(view.state.doc.child(0).child(1).attrs);
    expect(dateMention("2026-12-25")).toEqual({ id: "2026-12-25", kind: "date", label: "December 25, 2026", date: "2026-12-25" });
    expect(dateMention("2026-02-30")).toBeNull();
  });

  test("insertDateMention can open the picker, which a new day closes, the label following", () => {
    const { view, run, select } = page();
    select(4);
    run(insertDateMention({ date: "2026-12-09", open: true }));
    expect(datePickerOf(view.state)).toEqual({ pos: 4, date: "2026-12-09" });
    // Not a day: nothing changes.
    expect(run(setMentionDate(4, "+010240-09-01"))).toBe(false);
    expect(run(insertDateMention({ date: "2026-13-01" }))).toBe(false);
    run(setMentionDate(4, "2026-12-18"));
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({ id: "2026-12-18", date: "2026-12-18", label: "December 18, 2026" });
    expect(datePickerOf(view.state)).toEqual({ pos: 4, date: "2026-12-18" });
    run(closeDatePicker());
    expect(datePickerOf(view.state)).toBeNull();
  });

  test("the picker follows its mention through edits, and closes when the selection moves or it goes", () => {
    const { view, run, select } = page();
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
  });

  test("the picker opens only on a date mention", () => {
    const { view, run, select } = page('<p><span data-mention data-kind="person" data-id="u1">@Ada</span> due</p>');
    expect(view.state.doc.nodeAt(1)?.type.name).toBe("mention");
    expect(openDatePicker(1)(view.state)).toBe(false);
    expect(openDatePicker(3)(view.state)).toBe(false);
    select(1);
    expect(run(insertDateMention({ date: "2026-12-09" }))).toBe(true);
    expect(openDatePicker(1)(view.state)).toBe(true);
  });

  test("the picker stays on its mention through another peer's edit written over the whole document", () => {
    const { view, run, select } = page("<p>Due</p><p>Later</p>");
    select(4);
    run(insertDateMention({ date: "2026-12-09" }));
    run(openDatePicker(4));
    // As y-prosemirror writes a remote edit: the whole document replaced by a new one, with text
    // put in before the mention and after it.
    const { schema } = view.state;
    const [first, second] = [view.state.doc.child(0), view.state.doc.child(1)];
    const replaceAll = (content: Fragment) => view.dispatch(addEffects(view.state.tr.replaceWith(0, view.state.doc.content.size, content), remote.of(true)));
    // "Now " before it.
    replaceAll(Fragment.from([first.copy(Fragment.from(schema.text("Now ")).append(first.content)), second]));
    expect(datePickerOf(view.state)).toEqual({ pos: 8, date: "2026-12-09" });
    // Edits on both sides of it, in one go: the documents differ across it, and it is found as the day's one mention.
    const [now, later] = [view.state.doc.child(0), view.state.doc.child(1)];
    replaceAll(
      Fragment.from([now.copy(Fragment.from(schema.text("So ")).append(now.content)), later.copy(later.content.append(Fragment.from(schema.text("!"))))]),
    );
    expect(datePickerOf(view.state)).toEqual({ pos: 11, date: "2026-12-09" });
  });

  test("Alt+ArrowDown beside a date opens its picker, mentions selectable or not", () => {
    for (const selectable of [true, false]) {
      current?.destroy();
      const { view, run, select, press } = (current = setup(union(defineBasicExtension(), defineMentions({ selectable })), "<p>Due</p>"));
      select(4);
      run(insertDateMention({ date: "2026-12-09" }));
      // The cursor is after it, past its space.
      select(5);
      expect(press("Alt-ArrowDown")).toBe(true);
      expect(datePickerOf(view.state)?.pos).toBe(4);
      run(closeDatePicker());
      select(2);
      expect(press("Alt-ArrowDown")).toBe(false);
    }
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
