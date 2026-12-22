import { describe, expect, test } from "vitest";
import { builders, markdown, roundTrips } from "./setup";

const { n, m, text, doc, p } = builders();

describe("what used to be lost", () => {
  test("a heading with a line break writes <br> and reads back", () => {
    // a heading or toggle heading with a line break in it writes <br>, and reads back whole
    expect(roundTrips(doc(n("heading", { level: 2 }, "a", n("hard_break"), "b")))).toBe("## a<br>b\n");
    roundTrips(doc(n("toggle_heading", n("heading", { level: 1 }, "a", n("hard_break"), "b"), p("body"))));
  });

  test("a paragraph that is only a list's marker stays a paragraph", () => {
    for (const s of ["+", "1.", "2.", "10.", "1)"]) roundTrips(doc(p(s)));
  });

  test("a heading's closing #s stay its text", () => {
    for (const s of ["Title #", "C #", "a ##", "#"]) roundTrips(doc(n("heading", { level: 2 }, s)));
    roundTrips(doc(p("Issue #")));
  });

  test("a backslash in an attribute's value comes back", () => {
    roundTrips(doc(n("code_figure", n("code_block", { language: "typescript" }, "x"), n("code_caption", "\\d+\\.\\d+ and \\\\"))));
    roundTrips(doc(n("callout", { icon: "\\!" }, p("x"))));
  });

  test("a URL after an underscore, in any case, stays text", () => {
    for (const s of ["_http://x.com", "a_https://x.com", "_mailto:a@b.co", "x_FTP://x.com"]) roundTrips(doc(p(s)));
    // A link is still a link.
    roundTrips(doc(p(text("x.com", m("link", { href: "http://x.com" })))));
  });

  test("rules and headings alone aren't front matter", () => {
    expect(markdown.parse("---\n# Title\n---\nEnd").toString()).toBe('doc(horizontal_rule, heading("Title"), horizontal_rule, paragraph("End"))');
    expect(markdown.parse("---\n# one\n# two\n---\n").childCount).toBe(4);
    // A comment before a key is still front matter.
    expect(markdown.parse("---\n# note\nfoo: 1\n---\nEnd").toString()).toBe('doc(paragraph("End"))');
  });
});

test("a link address with a space stays one link", () => {
  // a link's address with a space in it stays one link, its spaces read back as %20 as markdown-it encodes them
  const link = (href: string) => doc(p(text("x", m("link", { href, title: null }))));
  expect(markdown.serialize(link("a b.html"))).toBe("[x](<a b.html>)\n");
  expect(markdown.parse(markdown.serialize(link("a b.html"))).toJSON()).toEqual(link("a%20b.html").toJSON());
  expect(markdown.parse(markdown.serialize(link("x y<z>.md"))).toJSON()).toEqual(link("x%20y%3Cz%3E.md").toJSON());
  roundTrips(link("a%20b.html"));
});
