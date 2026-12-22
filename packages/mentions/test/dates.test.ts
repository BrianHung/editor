import { type Command, Effect, union } from "@editor-components/core";
import { htmlOf, textOf } from "@editor-components/core/serialize";
import { remoteEffect } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { clipboard } from "@editor-components/extensions/clipboard";
import { blockJSON } from "@editor-components/extensions/clipboard/block-json";
import { collabPeers, setup, type Tagged, tagged } from "@editor-components/test-utils";
import { Fragment } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import { dateMentions } from "../src/dates";
import { fromISODateTime, normalizeDate, toISODateTime } from "../src/dates/dates";
import { parseDate } from "../src/dates/parse";

/** A date as one line, its range with an arrow ("Today 3:00 PM → Dec 12 5:00 PM"). */
function formatDate(...args: Parameters<typeof dateMentions.formatRange>): string {
  const { start, end } = dateMentions.formatRange(...args);
  return end === null ? start : `${start} → ${end}`;
}
import { hasDatePicker } from "#internal";
import { openDatePickerAt } from "../src/dates/picker";
import { mentions } from "../src";

const docs = tagged(union(basicSetup(), mentions(), dateMentions()));

// A Wednesday.
const today = "2026-12-09";

describe("dates", () => {
  test("ISO days in and out, local and calendar-checked", () => {
    expect(dateMentions.toISO(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dateMentions.fromISO("2026-12-09")?.getDate()).toBe(9);
    expect(dateMentions.fromISO("2026-02-30")).toBeNull();
    expect(dateMentions.fromISO("Dec 9")).toBeNull();
  });

  test("day words: relative, weekdays, counts, months, ISO", () => {
    const read = (text: string) => parseDate(text, { today });
    expect([read("today"), read("Tomorrow"), read("yesterday")]).toEqual(["2026-12-09", "2026-12-10", "2026-12-08"]);
    // The coming one, never today; the last one before today.
    expect([read("fri"), read("wednesday"), read("last fri")]).toEqual(["2026-12-11", "2026-12-16", "2026-12-04"]);
    expect([read("in 3 days"), read("in 2 weeks"), read("2 days ago")]).toEqual(["2026-12-12", "2026-12-23", "2026-12-07"]);
    expect([read("dec 25"), read("25 December"), read("Jan 20, 2027"), read("2027-03-01")]).toEqual(["2026-12-25", "2026-12-25", "2027-01-20", "2027-03-01"]);
    expect([read("feb 30"), read("someday"), read(""), read("fr")]).toEqual([null, null, null, null]);
  });

  test("next friday is next week by the locale's first day", () => {
    // next friday is in next week, counted from the locale's first day, and never the coming one
    expect([dateMentions.firstDayOfWeek("en-US"), dateMentions.firstDayOfWeek("fr-FR")]).toEqual([0, 1]);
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

  test("counts are one to five digits", () => {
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
    expect(() => dateMentions.suggestions("in 200000000 days", { today })).not.toThrow();
  });

  test("shown relative to today, in the locale", () => {
    expect(["2026-12-09", "2026-12-10", "2026-12-08"].map((d) => formatDate(d, { today, locale: "en-US" }))).toEqual(["Today", "Tomorrow", "Yesterday"]);
    expect(formatDate("2026-12-12", { today, locale: "en-US" })).toBe("Dec 12");
    expect(formatDate("2027-01-20", { today, locale: "en-US" })).toBe("Jan 20, 2027");
    expect(formatDate("2026-12-10", { today, locale: "fr" })).toBe("Demain");
    expect(formatDate("2026-12-12", { today, locale: "de" })).toBe("12. Dez.");
    expect(dateMentions.formatLong("2026-12-25", { locale: "en-US" })).toBe("December 25, 2026");
    expect(dateMentions.formatLong("2026-12-25", { locale: "fr" })).toBe("25 décembre 2026");
    // The label a mention stores is the same whoever writes it.
    expect(dateMentions.label("2026-12-05")).toBe("December 5, 2026");
  });

  test("the @ list offers Today, Tomorrow, then matches", () => {
    const suggest = (query: string) => dateMentions.suggestions(query, { today, locale: "en-US" }).map((s) => `${s.label} ${s.date}`);
    expect(suggest("")).toEqual(["Today 2026-12-09", "Tomorrow 2026-12-10"]);
    expect(suggest("tom")).toEqual(["Tomorrow 2026-12-10"]);
    expect(suggest("next f")).toEqual(["Friday, Dec 18 2026-12-18"]);
    expect(suggest("dec 25")).toEqual(["December 25, 2026 2026-12-25"]);
    expect(suggest("t")).toEqual([]);
    expect(suggest("ada")).toEqual([]);
    // In the locale, from Intl; the words typed stay English.
    expect(dateMentions.suggestions("", { today, locale: "fr" }).map((s) => s.label)).toEqual(["Aujourd’hui", "Demain"]);
    expect(dateMentions.suggestions("next f", { today, locale: "fr" }).map((s) => s.label)).toEqual(["vendredi 18 déc."]);
  });
});

describe("times, ranges and formats", () => {
  const LA = "America/Los_Angeles";

  test("a time is to the minute with its UTC offset", () => {
    expect(toISODateTime("2026-12-10", "15:00", { timeZone: LA })).toBe("2026-12-10T15:00-08:00");
    expect(toISODateTime("2026-07-01", "15:00", { timeZone: LA })).toBe("2026-07-01T15:00-07:00");
    expect(toISODateTime("2026-12-10", "15:00", { timeZone: "Asia/Kolkata" })).toBe("2026-12-10T15:00+05:30");
    expect(toISODateTime("2026-12-10", "15:00", { timeZone: "UTC" })).toBe("2026-12-10T15:00Z");
    // 2:30 doesn't happen in New York as daylight saving starts: the hour before it.
    expect(toISODateTime("2026-03-08", "02:30", { timeZone: "America/New_York" })).toBe("2026-03-08T01:30-05:00");
    expect([
      toISODateTime("2026-12-10", "24:00"),
      toISODateTime("2026-02-30", "10:00"),
      toISODateTime("2026-12-10", "10:00", { timeZone: "Mars/Base" }),
    ]).toEqual([null, null, null]);
    expect(fromISODateTime("2026-12-10T15:00-08:00")?.toISOString()).toBe("2026-12-10T23:00:00.000Z");
    // A time needs its offset, and is to the minute.
    expect([fromISODateTime("2026-12-10T15:00"), fromISODateTime("2026-12-10T15:00:00Z"), fromISODateTime("2026-02-30T15:00Z")]).toEqual([null, null, null]);
    // The day it is on depends on where it is read; a day is the same everywhere.
    expect(dateMentions.dayAndTime("2026-12-10T23:30Z", "Asia/Tokyo")).toEqual({ day: "2026-12-11", time: "08:30" });
    expect(dateMentions.dayAndTime("2026-12-10T23:30Z", LA)).toEqual({ day: "2026-12-10", time: "15:30" });
    expect(dateMentions.dayAndTime("2026-12-10", "Asia/Tokyo")).toEqual({ day: "2026-12-10", time: null });
  });

  test("a value is normalized; a range's end follows its start", () => {
    expect(normalizeDate({ date: "2026-12-12", end: "2026-12-09" })).toEqual({ date: "2026-12-09", end: "2026-12-12", timeZone: null, format: null });
    expect(normalizeDate({ date: "2026-12-09", format: "relative" })?.format).toBeNull();
    // Times compare as moments: 4:00 in New York is 9:00 UTC, before 10:00 UTC.
    expect(normalizeDate({ date: "2026-12-09T10:00Z", end: "2026-12-09T04:00-05:00" })).toMatchObject({
      date: "2026-12-09T04:00-05:00",
      end: "2026-12-09T10:00Z",
    });
    expect([
      normalizeDate({ date: "2026-12-09", end: "2026-12-10T10:00Z" }),
      normalizeDate({ date: "2026-12-09", timeZone: "Mars/Base" }),
      normalizeDate({ date: "2026-12-09T25:00Z" }),
    ]).toEqual([null, null, null]);
  });

  test("times and ranges show relative to today", () => {
    // times and ranges shown relative to today, the zone named when it is the mention's
    const show = (value: Parameters<typeof formatDate>[0], on = today) => formatDate(value, { today: on, locale: "en-US" });
    expect(show({ date: "2026-12-09T15:00-08:00", timeZone: LA })).toBe("Today 3:00 PM PST");
    expect(show({ date: "2026-12-09T15:00-08:00", end: "2026-12-12T17:00-08:00", timeZone: LA })).toBe("Today 3:00 PM → Dec 12 5:00 PM PST");
    // An end on the same day shows its time alone.
    expect(show({ date: "2026-12-09T15:00-08:00", end: "2026-12-09T16:00-08:00", timeZone: LA })).toBe("Today 3:00 PM → 4:00 PM PST");
    expect(show({ date: "2026-12-09", end: "2026-12-12" })).toBe("Today → Dec 12");
    expect(dateMentions.formatRange({ date: "2026-12-09", end: "2026-12-12" }, { today, locale: "en-US" })).toEqual({ start: "Today", end: "Dec 12" });
    // Late on the 9th in Los Angeles is the 10th in Tokyo: which day it is depends on the zone.
    const late = { date: "2026-12-09T23:30-08:00", timeZone: "Asia/Tokyo" };
    expect([show(late, "2026-12-09"), show(late, "2026-12-10"), show(late, "2026-12-11")]).toEqual([
      "Tomorrow 4:30 PM GMT+9",
      "Today 4:30 PM GMT+9",
      "Yesterday 4:30 PM GMT+9",
    ]);
    expect(show({ date: "2026-12-09T23:30-08:00", end: "2026-12-10T00:30-08:00", timeZone: LA })).toBe("Today 11:30 PM → Tomorrow 12:30 AM PST");
    expect(formatDate({ date: "2026-12-10T15:00-08:00", timeZone: LA }, { today, locale: "fr" })).toBe("Demain 15:00 UTC−8");
  });

  test("formats write days in full or as ordered numbers", () => {
    const show = (format: "full" | "month-day-year" | "day-month-year" | "year-month-day") =>
      formatDate({ date: "2026-12-09", end: "2027-01-05", format }, { today, locale: "en-US" });
    expect(show("full")).toBe("December 9, 2026 → January 5, 2027");
    expect(show("month-day-year")).toBe("12/09/2026 → 01/05/2027");
    expect(show("day-month-year")).toBe("09/12/2026 → 05/01/2027");
    expect(show("year-month-day")).toBe("2026/12/09 → 2027/01/05");
  });

  test("the label is fixed English at its written offset", () => {
    // the label, its plain text, is English and the same whoever writes it, at the offset it was written with
    expect(dateMentions.label({ date: "2026-12-09T15:00-08:00", end: "2026-12-12T17:30-08:00" })).toBe(
      "December 9, 2026 3:00 PM UTC-8 → December 12, 2026 5:30 PM UTC-8",
    );
    expect(dateMentions.label("2026-12-09T00:05+05:30")).toBe("December 9, 2026 12:05 AM UTC+5:30");
    expect(dateMentions.label("2026-12-09T12:00Z")).toBe("December 9, 2026 12:00 PM UTC");
    expect(dateMentions.label({ date: "2026-12-09", end: "2026-12-12" })).toBe("December 9, 2026 → December 12, 2026");
  });
});

/** Notion's clipboard with one text block of these runs, and a block of `type` after it, pasted. */
function pasteNotion(view: EditorView, runs: unknown[], type?: { type: string; properties: Record<string, unknown> }) {
  const block = (value: unknown) => ({ value });
  const tree = { a: block({ type: "text", properties: { title: runs } }), ...(type && { b: block(type) }) };
  const json = JSON.stringify({ blocks: Object.keys(tree).map((id) => ({ blockId: id, blockSubtree: { block: tree } })) });
  const clipboardData = { getData: (kind: string) => (kind === "text/_notion-blocks-v3-production" ? json : "") };
  view.dom.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData }));
}

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content: string | Tagged = docs.doc(docs.p("Due"))) =>
  (current = setup(union(basicSetup(), clipboard.sourceReaders.of(blockJSON), mentions(), dateMentions()), content));

test("exported dates paste as date mentions with ranges", () => {
  const { view } = page(docs.doc(docs.p()));
  pasteNotion(view, [
    ["Due "],
    ["‣", [["d", { type: "date", start_date: "2026-12-16" }]]],
    [", "],
    ["‣", [["d", { type: "daterange", start_date: "2026-12-16", end_date: "2026-12-18" }]]],
  ]);
  const dates: unknown[] = [];
  view.state.doc.descendants((node) => {
    if (node.type.name === "mention") dates.push([node.attrs.kind, node.attrs.date, node.attrs.end]);
  });
  expect(dates).toEqual([
    ["date", "2026-12-16", null],
    ["date", "2026-12-16", "2026-12-18"],
  ]);
});

describe("date mentions", () => {
  test("without dateMentions a date goes in as text", () => {
    const { view, run, select } = (current = setup(union(basicSetup(), mentions()), docs.doc(docs.p("Due"))));
    expect(hasDatePicker(view.state)).toBe(false);
    select(4);
    run(dateMentions.insert("2026-12-25", { open: true }));
    expect(textOf(view.state.doc)).toBe("Due@December 25, 2026 ");
    expect(dateMentions.pickerOf(view.state)).toBeNull();
  });

  test("keep their day through HTML and read as the day written out", () => {
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert("2026-12-25"));
    const html = htmlOf(view.state.doc);
    expect(html).toContain('data-kind="date"');
    expect(html).toContain('data-date="2026-12-25"');
    expect(textOf(view.state.doc)).toBe("Due@December 25, 2026 ");
    const back = page(html);
    expect(back.view.state.doc.child(0).child(1).attrs).toEqual(view.state.doc.child(0).child(1).attrs);
    expect(dateMentions.attrsFor("2026-12-25")).toEqual({
      id: "2026-12-25",
      kind: "date",
      label: "December 25, 2026",
      date: "2026-12-25",
      end: null,
      timeZone: null,
      format: null,
    });
    expect(dateMentions.attrsFor("2026-02-30")).toBeNull();
  });

  test("insertToday inserts today and opens the picker", () => {
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insertToday);
    const day = dateMentions.toISO(new Date());
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({ kind: "date", date: day });
    expect(dateMentions.pickerOf(view.state)).toMatchObject({ pos: 4, date: day });
  });

  test("insertDateMention opens a picker that a new day closes", () => {
    // insertDateMention can open the picker, which a new day closes, the label following
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert("2026-12-09", { open: true }));
    expect(dateMentions.pickerOf(view.state)).toMatchObject({ pos: 4, date: "2026-12-09", end: null });
    // Not a day: nothing changes.
    expect(run(dateMentions.setDate("+010240-09-01", 4))).toBe(false);
    expect(run(dateMentions.insert("2026-13-01"))).toBe(false);
    expect(run(dateMentions.setDate("2026-12-18", 4))).toBe(true);
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({ id: "2026-12-18", date: "2026-12-18", label: "December 18, 2026" });
    // The date it has: nothing to do.
    expect(dateMentions.setDate("2026-12-18", 4)(view.state, () => expect.unreachable())).toBe(false);
    expect(dateMentions.pickerOf(view.state)).toMatchObject({ pos: 4, date: "2026-12-18" });
    // Without a position, the mention the picker is open on.
    expect(run(dateMentions.setDate("2026-12-19"))).toBe(true);
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({ date: "2026-12-19" });
    run(dateMentions.closePicker);
    expect(dateMentions.pickerOf(view.state)).toBeNull();
    // Nor a picker nor a selected mention: nothing to change.
    expect(run(dateMentions.setDate("2026-12-20"))).toBe(false);
  });

  test("the picker follows its mention and closes when it leaves", () => {
    // the picker follows its mention through edits, and closes when the selection moves or it goes
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert("2026-12-09"));
    run(openDatePickerAt(4));
    run((state, dispatch) => {
      dispatch?.(state.tr.insertText("Now ", 1));
      return true;
    });
    expect(dateMentions.pickerOf(view.state)?.pos).toBe(8);
    select(2);
    expect(dateMentions.pickerOf(view.state)).toBeNull();
    run(openDatePickerAt(8));
    run((state, dispatch) => {
      dispatch?.(state.tr.delete(8, 9));
      return true;
    });
    expect(dateMentions.pickerOf(view.state)).toBeNull();
  });

  test("the picker opens only on a date mention", () => {
    const { view, run, select } = page('<p><span data-node="mention" data-kind="person" data-id="u1">@Ada</span> due</p>');
    expect(view.state.doc.nodeAt(1)?.type.name).toBe("mention");
    expect(openDatePickerAt(1)(view.state)).toBe(false);
    expect(openDatePickerAt(3)(view.state)).toBe(false);
    select(1);
    expect(run(dateMentions.insert("2026-12-09"))).toBe(true);
    expect(openDatePickerAt(1)(view.state)).toBe(true);
  });

  test("the picker survives a peer's whole-document edit", () => {
    // the picker stays on its mention through another peer's edit written over the whole document, and closes when the edit spans it
    const { view, run, select } = page(docs.doc(docs.p("Due"), docs.p("Later")));
    select(4);
    run(dateMentions.insert("2026-12-09"));
    run(openDatePickerAt(4));
    // As y-prosemirror writes a remote edit: the whole document replaced by a new one, with text
    // put in before the mention and after it.
    const { schema } = view.state;
    const [first, second] = [view.state.doc.child(0), view.state.doc.child(1)];
    const replaceAll = (content: Fragment) =>
      view.dispatch(Effect.add(view.state.tr.replaceWith(0, view.state.doc.content.size, content), remoteEffect.of(true)));
    // "Now " before it.
    replaceAll(Fragment.from([first.copy(Fragment.from(schema.text("Now ")).append(first.content)), second]));
    expect(dateMentions.pickerOf(view.state)).toMatchObject({ pos: 8, date: "2026-12-09" });
    // Edits on both sides of it, in one go: the documents differ across it, so nothing maps it, and the picker closes.
    const [now, later] = [view.state.doc.child(0), view.state.doc.child(1)];
    replaceAll(
      Fragment.from([now.copy(Fragment.from(schema.text("So ")).append(now.content)), later.copy(later.content.append(Fragment.from(schema.text("!"))))]),
    );
    expect(dateMentions.pickerOf(view.state)).toBeNull();
  });

  test("the picker follows its mention through a replace", () => {
    // the picker follows its mention through a peer's edit delivered as a whole-document replace, as y-prosemirror does
    const extension = union(basicSetup(), mentions(), dateMentions());
    const { peers, sync } = collabPeers("<p>Due</p><p>Later</p>", { ada: extension, bob: extension }, { wholeDocument: true });
    const [ada, bob] = peers;
    if (!ada || !bob) throw new Error("No peers.");
    const run = (command: Command) => command(ada.state, (tr) => ada.edit(() => tr));
    run((state, dispatch) => {
      dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, 4)));
      return true;
    });
    run(dateMentions.insert("2026-12-09", { open: true }));
    sync();
    // Bob types before the mention.
    bob.edit((state) => state.tr.insertText("Now ", 1));
    sync();
    expect(dateMentions.pickerOf(ada.state)).toMatchObject({ pos: 8, date: "2026-12-09" });
    expect(ada.state.doc.nodeAt(8)?.attrs.date).toBe("2026-12-09");
  });

  test("Alt+ArrowDown beside a date opens its picker", () => {
    for (const selectable of [true, false]) {
      current?.destroy();
      const { view, run, select, press } = (current = setup(union(basicSetup(), mentions({ selectable }), dateMentions()), docs.doc(docs.p("Due"))));
      select(4);
      run(dateMentions.insert("2026-12-09"));
      // The cursor is after it, past its space.
      select(5);
      expect(press("Alt-ArrowDown")).toBe(true);
      expect(dateMentions.pickerOf(view.state)?.pos).toBe(4);
      run(dateMentions.closePicker);
      select(2);
      expect(press("Alt-ArrowDown")).toBe(false);
    }
  });

  test("a click on a date mention opens its picker", () => {
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert("2026-12-09"));
    const chip = view.dom.querySelector('[data-kind="date"]');
    expect(chip).not.toBeNull();
    const node = view.state.doc.nodeAt(4);
    if (!node) throw new Error("No mention at 4.");
    view.someProp("handleClickOn", (f) => f(view, 5, node, 4, new MouseEvent("click"), true));
    expect(dateMentions.pickerOf(view.state)?.pos).toBe(4);
    expect(view.state.selection.from).toBe(5);
  });

  test("picker changes round-trip in one form and HTML", () => {
    // a range, a time, a format and a time zone, as the picker changes them, in one form and through HTML
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert("2026-12-09"));
    const value = () => dateMentions.dateOf(view.state.doc.nodeAt(4));
    // A time on a mention of days isn't one.
    expect(run(dateMentions.setDate({ time: "15:00" }, 4))).toBe(false);
    run(dateMentions.setDate({ includeEnd: true }, 4));
    expect(value()).toMatchObject({ date: "2026-12-09", end: "2026-12-09" });
    run(dateMentions.setDate({ days: { from: "2026-12-12", to: "2026-12-10" } }, 4));
    expect(value()).toMatchObject({ date: "2026-12-10", end: "2026-12-12" });
    run(dateMentions.setDate({ timeZone: "America/New_York" }, 4));
    run(dateMentions.setDate({ includeTime: true }, 4));
    expect(value()).toEqual({ date: "2026-12-10T09:00-05:00", end: "2026-12-12T10:00-05:00", timeZone: "America/New_York", format: null });
    // A new start takes the end with it.
    run(dateMentions.setDate({ time: "15:30" }, 4));
    expect(value()).toMatchObject({ date: "2026-12-10T15:30-05:00", end: "2026-12-12T16:30-05:00" });
    run(dateMentions.setDate({ time: "18:00", of: "end" }, 4));
    expect(view.state.doc.nodeAt(4)?.attrs).toMatchObject({
      id: "2026-12-10T15:30-05:00/2026-12-12T18:00-05:00",
      label: "December 10, 2026 3:30 PM UTC-5 → December 12, 2026 6:00 PM UTC-5",
    });
    // Another zone keeps what the clock reads, at that zone's offset.
    run(dateMentions.setDate({ timeZone: "Asia/Tokyo" }, 4));
    expect(value()).toMatchObject({ date: "2026-12-10T15:30+09:00", end: "2026-12-12T18:00+09:00" });
    run(dateMentions.setDate({ format: "full" }, 4));
    const html = htmlOf(view.state.doc);
    expect(html).toContain('data-time-zone="Asia/Tokyo"');
    expect(html).toContain('data-format="full"');
    const back = page(html);
    expect(dateMentions.dateOf(back.view.state.doc.nodeAt(4))).toEqual(value());
    // Days alone again, each on the day it is on in its zone; then no end.
    run(dateMentions.setDate({ includeTime: false }, 4));
    expect(value()).toMatchObject({ date: "2026-12-10", end: "2026-12-12" });
    run(dateMentions.setDate({ includeEnd: false }, 4));
    expect(value()).toMatchObject({ date: "2026-12-10", end: null });
  });

  test("an hour past midnight rolls; setMentionDate keeps the rest", () => {
    // an end an hour on runs past midnight, and setMentionDate keeps what it isn't given
    const { view, run, select } = page();
    select(4);
    run(dateMentions.insert({ date: "2026-12-09T23:30-08:00", timeZone: "America/Los_Angeles" }));
    run(dateMentions.setDate({ includeEnd: true }, 4));
    expect(dateMentions.dateOf(view.state.doc.nodeAt(4))).toMatchObject({ date: "2026-12-09T23:30-08:00", end: "2026-12-10T00:30-08:00" });
    run(dateMentions.setDate("2026-12-09T22:00-08:00", 4));
    expect(dateMentions.dateOf(view.state.doc.nodeAt(4))).toMatchObject({
      date: "2026-12-09T22:00-08:00",
      end: "2026-12-10T00:30-08:00",
      timeZone: "America/Los_Angeles",
    });
    // A day can't start a range of times.
    expect(run(dateMentions.setDate("2026-12-09", 4))).toBe(false);
  });
});
