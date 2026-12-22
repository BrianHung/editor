import MarkdownIt from "markdown-it";
import { describe, expect, test } from "vitest";
import { closingToken } from "../src/rules";
import { builders, markdown, roundTrips } from "./setup";

const { n, m, text, doc, p } = builders();

describe("text blocks", () => {
  test("paragraphs, headings of every level, quotes and dividers", () => {
    const md = roundTrips(
      doc(
        n("heading", { level: 1 }, "Title"),
        p("One ", text("two", m("strong"))),
        ...[2, 3, 4, 5, 6].map((level) => n("heading", { level }, `Level ${level}`)),
        n("blockquote", p("Quoted"), p("Twice")),
        n("horizontal_rule"),
        p("After"),
      ),
    );
    expect(md).toBe(
      "# Title\n\nOne **two**\n\n## Level 2\n\n### Level 3\n\n#### Level 4\n\n##### Level 5\n\n###### Level 6\n\n> Quoted\n>\n> Twice\n\n---\n\nAfter\n",
    );
  });

  test("text that looks like syntax is escaped", () => {
    roundTrips(doc(p("# not a heading"), p("1. not a list, *not em*, <u>not html</u>, a_b_c and [not](a link)"), p("- not a bullet")));
  });

  test("start-of-line syntax and references are escaped", () => {
    // text that reads as syntax only at a line's start or as a reference is escaped: 1), :::, indents, entities, bare URLs
    for (const s of ["1) x", "    lead", "\ttab", " one space", ":::callout", "&copy; and &amp;", "&nbsp;", "&#32;", "see https://e.com now"])
      roundTrips(doc(p(s)));
    roundTrips(doc(n("heading", { level: 2 }, "  indented")));
  });

  test("a document that opens with a rule is no front matter", () => {
    expect(roundTrips(doc(n("horizontal_rule"), n("heading", { level: 2 }, "Intro"), n("horizontal_rule"), p("after")))).toBe(
      "***\n\n## Intro\n\n---\n\nafter\n",
    );
    roundTrips(doc(n("horizontal_rule"), p("a: b"), n("horizontal_rule")));
    // Written by another tool: a rule and then a blank line, or a list, is no front matter.
    expect(markdown.parse("---\n\n## Notes\n\n---\n\nEnd").toJSON()).toEqual(
      doc(n("horizontal_rule"), n("heading", { level: 2 }, "Notes"), n("horizontal_rule"), p("End")).toJSON(),
    );
    expect(markdown.parse("---\n- a\n- b\n\n---\n\nEnd").toJSON()).toEqual(
      doc(n("horizontal_rule"), n("bullet_list", n("list_item", p("a")), n("list_item", p("b"))), n("horizontal_rule"), p("End")).toJSON(),
    );
    expect(markdown.parse("---\ntitle: x\ntags: [a]\n---\n\nEnd").toJSON()).toEqual(doc(p("End")).toJSON());
    // A first line that looks like a key, then prose no mapping holds: a rule and paragraphs.
    expect(markdown.parse("---\nNote: read this\n\nPara\n\n---\n\nEnd").toJSON()).toEqual(
      doc(n("horizontal_rule"), p("Note: read this"), p("Para"), n("horizontal_rule"), p("End")).toJSON(),
    );
  });

  test("YAML front matter of any shape is front matter", () => {
    // YAML front matter of any shape is front matter: lists, mappings, comments, folded text, dotted keys, closed by --- or ...
    const end = doc(p("Body")).toJSON();
    for (const yaml of [
      "title: Hello\ntags:\n  - a\n  - b",
      "title: Hello\ntags:\n- a\n- b",
      "# A comment first\ntitle: Hello",
      "author:\n  name: A\n  email: a@b.c\nsummary: >\n  Folded\n  text",
      'site.url: https://e.com\n"quoted key": 1',
      "",
    ]) {
      expect(markdown.parse(`---\n${yaml}${yaml ? "\n" : ""}---\n\nBody`).toJSON(), yaml).toEqual(end);
      expect(markdown.parse(`---\n${yaml}${yaml ? "\n" : ""}...\n\nBody`).toJSON(), yaml).toEqual(end);
    }
    // Only at the very start: a block lower down is a rule and text.
    expect(markdown.parse("Body\n\n---\ntitle: x\n---\n").toJSON().content[0]).toEqual(p("Body").toJSON());
  });

  test("block syntax after a hard break stays in the paragraph", () => {
    // a line after a hard break that starts with block syntax stays a line of the paragraph
    const br = () => n("hard_break");
    roundTrips(doc(p("Groceries:", br(), "- milk", br(), "* eggs", br(), "+ tea")));
    roundTrips(doc(p("a", br(), "# not a heading", br(), "1. not a list", br(), "2) nor this", br(), "> not a quote")));
    roundTrips(doc(p("a", br(), "===", br(), "---", br(), "  - indented", br(), ":::note")));
    // Marked text after a break, too.
    roundTrips(doc(p("a", br(), text("- bold", m("strong")))));
    expect(markdown.serialize(doc(p("a", br(), "- b")))).toBe("a\\\n\\- b\n");
  });

  test("a + or - before a tab at a line's start stays text", () => {
    for (const s of ["+\tx", "+ x", "-\tx", "*\tx", "1.\tx", "1)\tx"]) roundTrips(doc(p(s)));
  });

  test("linkifiable text stays text", () => {
    // text that a linkifier would read as a link stays text, in any case: schemes, mailto and bare emails
    for (const s of ["HTTPS://E.COM", "Http://e.com", "FTP://x.org", "mailto:a@b.com", "MAILTO:a@b.com", "write to a@b.com or a.b+c@d.co.uk"])
      roundTrips(doc(p(s)));
    // A link stays a link.
    roundTrips(doc(p(text("a@b.com", m("link", { href: "mailto:a@b.com" })))));
    roundTrips(doc(p(text("HTTPS://E.COM", m("link", { href: "HTTPS://E.COM" })))));
  });

  test("math code blocks and equations stay apart", () => {
    // a code block in the language math stays a code block; an equation stays an equation
    roundTrips(doc(n("code_block", { language: "math" }, "x^2")));
    roundTrips(doc(n("math_block", "x^2")));
    roundTrips(doc(n("math_block", "a $$\nb")));
    expect(markdown.parse("```math\nx^2\n```").firstChild!.type.name).toBe("math_block");
  });

  test("hard breaks", () => {
    expect(roundTrips(doc(p("one", n("hard_break"), "two")))).toBe("one\\\ntwo\n");
    expect(markdown.parse("one<br>two\n\nthree  \nfour").toJSON()).toEqual(doc(p("one", n("hard_break"), "two"), p("three", n("hard_break"), "four")).toJSON());
  });
});

describe("lists", () => {
  test("nested bulleted and numbered lists", () => {
    const md = roundTrips(
      doc(
        n("bullet_list", n("list_item", p("a"), n("bullet_list", n("list_item", p("a.1")))), n("list_item", p("b"))),
        n("ordered_list", { order: 3 }, n("list_item", p("three")), n("list_item", p("four"))),
      ),
    );
    expect(md).toBe("- a\n  - a.1\n- b\n\n3. three\n4. four\n");
  });

  test("a numbered list from 0 keeps its 0", () => {
    expect(roundTrips(doc(n("ordered_list", { order: 0 }, n("list_item", p("a")), n("list_item", p("b")))))).toBe("0. a\n1. b\n");
  });

  test("tight and loose lists keep their spacing", () => {
    // a tight list stays tight with an empty item first, or only empty items; a loose one stays loose
    roundTrips(doc(n("bullet_list", n("list_item", p()), n("list_item", p("b")))));
    roundTrips(doc(n("ordered_list", n("list_item", p()), n("list_item", p()))));
    roundTrips(doc(n("bullet_list", { tight: false }, n("list_item", p()), n("list_item", p("b")))));
    roundTrips(
      doc(n("bullet_list", n("list_item", p(), n("bullet_list", { tight: false }, n("list_item", p("x")), n("list_item", p("y")))), n("list_item", p("b")))),
    );
  });

  test("multi-paragraph items and adjacent lists stay apart", () => {
    // an item of several paragraphs keeps them apart in a loose list, and two lists in a row stay two
    const md = roundTrips(
      doc(
        n("bullet_list", { tight: false }, n("list_item", p("one"), p("more")), n("list_item", p("two"))),
        n("bullet_list", n("list_item", p("other list"))),
        n("ordered_list", n("list_item", p("x"))),
        n("ordered_list", n("list_item", p("y"))),
      ),
    );
    expect(md).toContain("* other list");
    expect(md).toContain("1) y");
  });

  test("to-dos are task list items, checked or not", () => {
    const md = roundTrips(doc(n("checklist_item", { checked: true }, "Write"), n("checklist_item", "Ship ", text("it", m("em"))), p("after")));
    expect(md).toBe("- [x] Write\n- [ ] Ship *it*\n\nafter\n");
  });

  test("an empty to-do is an empty task list item", () => {
    expect(roundTrips(doc(n("checklist_item"), n("checklist_item", { checked: true }), p("after")))).toBe("- [ ] \n- [x] \n\nafter\n");
    expect(markdown.parse("- [ ]\n- [X]").toJSON()).toEqual(doc(n("checklist_item"), n("checklist_item", { checked: true })).toJSON());
  });

  test("mixed and nested task lists become to-dos", () => {
    const read = markdown.parse("- a\n- [ ] task\n  - [x] nested\n- b");
    expect(read.toJSON()).toEqual(
      doc(
        n("bullet_list", n("list_item", p("a"))),
        n("checklist_item", "task"),
        n("checklist_item", { checked: true }, "nested"),
        n("bullet_list", n("list_item", p("b"))),
      ).toJSON(),
    );
  });

  test("to-dos beside a bulleted list switch marker", () => {
    // to-dos next to a bulleted list take the other marker, so a tight list stays tight
    const md = roundTrips(
      doc(
        n("bullet_list", { tight: true }, n("list_item", p("a"))),
        n("checklist_item", "t"),
        n("checklist_item", "u"),
        n("bullet_list", { tight: true }, n("list_item", p("b"))),
      ),
    );
    expect(md).toBe("- a\n\n* [ ] t\n* [ ] u\n\n- b\n");
  });

  test("a to-do in a numbered list keeps later numbering", () => {
    const read = markdown.parse("3. a\n4. [ ] t\n5. b\n6. c");
    expect(read.toJSON()).toEqual(
      doc(
        n("ordered_list", { order: 3, tight: true }, n("list_item", p("a"))),
        n("checklist_item", "t"),
        n("ordered_list", { order: 5, tight: true }, n("list_item", p("b")), n("list_item", p("c"))),
      ).toJSON(),
    );
  });

  test("toggle lists and toggle headings", () => {
    const md = roundTrips(
      doc(
        n("toggle_list", n("list_item", p("Summary"), p("Hidden")), n("list_item", p("Another"))),
        n("toggle_heading", n("heading", { level: 2 }, "Section"), p("Folded")),
      ),
    );
    expect(md).toBe(":::toggle\n- Summary\n\n  Hidden\n- Another\n\n:::\n\n:::toggle\n## Section\n\nFolded\n\n:::\n");
  });
});

describe("blocks with attributes", () => {
  test("callouts keep icon and color; alerts read as callouts", () => {
    const md = roundTrips(doc(n("callout", { icon: "🔥", color: "red" }, p("Hot"), n("bullet_list", n("list_item", p("x"))))));
    expect(md).toBe(':::callout{icon="🔥" color="red"}\nHot\n\n- x\n\n:::\n');
    expect(markdown.parse("> [!WARNING]\n> Careful").toJSON()).toEqual(doc(n("callout", { icon: "⚠️", color: "yellow" }, p("Careful"))).toJSON());
  });

  test("code blocks keep language, wrap and caption", () => {
    // code blocks keep their language, wrap and caption (a figure, written in the fence's attributes), and a fence longer than the code's
    const md = roundTrips(
      doc(
        n("code_block", { language: "typescript" }, "const a = 1;\n\nconst b = 2;"),
        n("code_figure", n("code_block", { language: "", wrap: true }, "```\nnested\n```"), n("code_caption", 'A "caption"')),
        n("code_figure", n("code_block", "plain"), n("code_caption")),
      ),
    );
    expect(md).toContain("```typescript\nconst a = 1;\n\nconst b = 2;\n```");
    expect(md).toContain('````{wrap caption="A &quot;caption&quot;"}\n```\nnested\n```\n````');
    expect(md).toContain('```{caption=""}\nplain\n```');
    expect(markdown.parse("```ts\nx\n```\n\n    indented").toJSON()).toEqual(
      doc(n("code_block", { language: "typescript" }, "x"), n("code_block", "indented")).toJSON(),
    );
    // Code ending in a newline, or holding only one, keeps it; an empty block stays empty.
    roundTrips(doc(n("code_block", { language: "typescript" }, "a\n"), n("code_block", "\n"), n("code_block"), n("blockquote", n("code_block", "b\n"))));
  });

  test("Mermaid is a code block in mermaid, its preview kept", () => {
    expect(roundTrips(doc(n("code_block", { language: "mermaid", preview: "code" }, "graph TD\n  A --> B")))).toBe(
      '```mermaid {preview="code"}\ngraph TD\n  A --> B\n```\n',
    );
  });

  test("math inline and displayed, and dollars in text stay text", () => {
    const md = roundTrips(doc(p("Euler: ", n("math_inline", "e^{i\\pi} = -1"), " costs $5"), n("math_block", "\\int_0^1 x\\,dx")));
    expect(md).toBe("Euler: $e^{i\\pi} = -1$ costs \\$5\n\n$$\n\\int_0^1 x\\,dx\n$$\n");
  });

  test("an equation in a quote or list keeps its lines", () => {
    const md = roundTrips(
      doc(n("blockquote", n("math_block", "a\\\\\nb")), n("bullet_list", { tight: false }, n("list_item", p("item"), n("math_block", "x^2")))),
    );
    expect(md).toBe("> $$\n> a\\\\\n> b\n> $$\n\n- item\n\n  $$\n  x^2\n  $$\n");
  });

  test("an equation is dollars in every context", () => {
    // an equation is dollars wherever it is: against a word or digit, another equation, or with a $, a closing \ or a line break
    expect(roundTrips(doc(p("US", n("math_inline", "x"), "b")))).toBe("US$x$b\n");
    expect(roundTrips(doc(p("a ", n("math_inline", "x_1 *y* [z] <w> & `q`"), "5")))).toBe("a $x_1 *y* [z] <w> & `q`$&#53;\n");
    expect(markdown.serialize(doc(p(n("math_inline", "a\n|---|\n::::b"))))).toBe("$a |---| ::::b$\n");
    roundTrips(doc(p(n("math_inline", "a"), n("math_inline", "b"), " ", n("math_inline", "x\\\\"), " $", n("math_inline", "c"))));
    // A backslash ending one would escape its closing `$`: TeX that can't end so is written with one more.
    expect(markdown.serialize(doc(p(n("math_inline", "x\\"))))).toBe("$x\\\\$\n");
    expect(markdown.serialize(doc(p("a ", n("math_inline", "\\$5"), " b")))).toBe("a $\\$5$ b\n");
  });

  test("an equation line ending in $$ is a math fence", () => {
    expect(roundTrips(doc(n("math_block", "a\n$$\nb"), n("blockquote", n("math_block", "x = \\$\\$\ny"))))).toContain("```math\na\n$$\nb\n```");
  });

  test("an empty equation in a line writes nothing", () => {
    expect(markdown.serialize(doc(p("a", n("math_inline"), "b")))).toBe("ab\n");
  });

  test("columns, with their widths, nest their containers", () => {
    const md = roundTrips(doc(n("column_list", n("column", { width: 0.25 }, p("Left")), n("column", { width: 0.75 }, n("callout", p("Right"))))));
    expect(md).toBe(
      ':::::columns\n:::column{width="0.25"}\nLeft\n\n:::\n\n::::column{width="0.75"}\n:::callout{icon="💡" color="gray"}\nRight\n\n:::\n\n::::\n\n:::::\n',
    );
  });

  test("a container in its own kind gets a longer fence", () => {
    // a container in one of its own kind is written by its own rule, the outer fence longer
    const md = roundTrips(doc(n("callout", n("callout", p("Inner")))));
    expect(md).toBe('::::callout{icon="💡" color="gray"}\n:::callout{icon="💡" color="gray"}\nInner\n\n:::\n\n::::\n');
  });

  test("nested containers get longer fences outward", () => {
    // nested containers holding code with colons, and an empty container, each fence longer than those inside it
    const md = roundTrips(doc(n("column_list", n("column", n("callout", n("code_block", ":::\n::::"))), n("column", n("table_of_contents"), p("After")))));
    expect(md).toBe(
      ':::::::columns\n::::::column\n:::::callout{icon="💡" color="gray"}\n```\n:::\n::::\n```\n\n:::::\n\n::::::\n\n' +
        "::::column\n:::toc\n:::\n\nAfter\n\n::::\n\n:::::::\n",
    );
  });

  test("a table of contents", () => {
    expect(roundTrips(doc(n("table_of_contents"), n("table_of_contents", { color: "blue" })))).toBe(':::toc\n:::\n\n:::toc{color="blue"}\n:::\n');
  });
});

describe("tables", () => {
  test("pipe tables with header cells, marks and breaks", () => {
    // GitHub's tables, the header row from table_header cells, marks and line breaks in cells
    const cell = (type: string, ...children: Parameters<typeof p>) => n(type, null, ...children);
    const md = roundTrips(
      doc(
        n(
          "table",
          n("table_row", cell("table_header", "Name"), cell("table_header", "Note")),
          n("table_row", cell("table_cell", text("a|b", m("strong"))), cell("table_cell", "one", n("hard_break"), "two")),
        ),
      ),
    );
    expect(md).toBe("| Name | Note |\n| --- | --- |\n| **a\\|b** | one<br>two |\n");
  });

  test("a | in any cell content is escaped and read back", () => {
    // a | anywhere in a cell's Markdown is escaped, and reads back as it was: text, code, links, equations, mentions, images
    const row = (...children: Parameters<typeof p>) =>
      doc(n("table", n("table_row", n("table_header", "h"), n("table_header", "z")), n("table_row", n("table_cell", null, ...children), n("table_cell", "z"))));
    for (const d of [
      row("a|b"),
      row("a\\|b"),
      row(text("a|b", m("code"))),
      row(text("x", m("link", { href: "https://a.com/?q=a%7Cb", title: "t|u" }))),
      row(n("math_inline", "|x|")),
      row("a", n("math_inline", "|x|"), "b"),
      row(n("mention", { id: "u|1", label: "A|B" })),
      row(n("image_inline", { src: "x.png", alt: "a|b", title: "t|t" })),
    ]) {
      const written = roundTrips(d);
      // Two cells a row: no | splits one.
      for (const line of written.trim().split("\n")) expect(line.replace(/\\./g, "").split("|").length, written).toBe(4);
    }
    // An address is read back as markdown-it normalizes one anywhere, `|` as `%7C`; the row stays whole.
    for (const d of [row(text("x", m("link", { href: "https://a.com/?q=a|b" }))), row(n("image_inline", { src: "x|y.png" }))]) {
      const back = markdown.parse(markdown.serialize(d)).firstChild!;
      expect(back.lastChild!.childCount).toBe(2);
      expect(back.lastChild!.lastChild!.textContent).toBe("z");
    }
  });

  test("an equation in a cell escapes | once", () => {
    const d = doc(n("table", n("table_row", n("table_header", "h")), n("table_row", n("table_cell", null, "a", n("math_inline", "|x|"), "b"))));
    expect(markdown.serialize(d)).toBe("| h |\n| --- |\n| a$\\|x\\|$b |\n");
  });

  test("a plain first row becomes the table header", () => {
    // what GitHub's tables can't hold is lost: a first row of plain cells becomes the header
    const table = doc(n("table", n("table_row", n("table_cell", "a")), n("table_row", n("table_cell", "b"))));
    expect(markdown.parse(markdown.serialize(table)).firstChild!.firstChild!.firstChild!.type.name).toBe("table_header");
  });

  test("a merged cell is written where it starts", () => {
    // a merged cell is written where it starts, the places it covers across and down left empty
    const table = doc(
      n(
        "table",
        n("table_row", n("table_header", "H1"), n("table_header", "H2"), n("table_header", "H3")),
        n("table_row", n("table_cell", { rowspan: 2 }, "A"), n("table_cell", { colspan: 2 }, "B")),
        n("table_row", n("table_cell", "C"), n("table_cell", "D")),
      ),
    );
    expect(markdown.serialize(table)).toBe("| H1 | H2 | H3 |\n| --- | --- | --- |\n| A | B |  |\n|  | C | D |\n");
  });
});

describe("media, embeds and mentions", () => {
  test("images are ![alt](src) or figures", () => {
    // an image alone is ![alt](src), and one with a caption, width or alignment a figure
    const md = roundTrips(
      doc(
        n("image", { src: "cat.png", alt: "A cat", title: "Cat" }),
        n("image", { src: "dog.png", width: 320, align: "start" }, "A ", text("dog", m("em"))),
        p("Inline ", n("image_inline", { src: "icon.svg", alt: "icon" }), " image"),
      ),
    );
    expect(md).toBe('![A cat](cat.png "Cat")\n\n:::figure{width="320" align="start"}\n![](dog.png)\n\nA *dog*\n\n:::\n\nInline ![icon](icon.svg) image\n');
  });

  test("video and files are containers", () => {
    roundTrips(
      doc(
        n("video", { src: "https://example.com/v.mp4", poster: "https://example.com/p.png", width: "50%" }, "Demo"),
        n("file", { src: "https://example.com/r.pdf", name: "Report.pdf", size: 1024, mimeType: "application/pdf" }),
      ),
    );
  });

  test("embeds and bookmarks keep their link and caption", () => {
    roundTrips(
      doc(
        n("embed", { url: "https://www.youtube.com/watch?v=abc", width: 640, height: 360 }, "Talk"),
        n("bookmark", { url: "https://example.com/", title: "Example", description: "A page" }),
      ),
    );
  });

  test("mentions keep what they point at", () => {
    const md = roundTrips(
      doc(
        p(
          "Ask ",
          n("mention", { id: "u1", label: "Ada" }),
          " about ",
          n("mention", { id: "ENG-1", kind: "issue", label: "Menus", identifier: "ENG-1", url: "https://x.test/1" }),
        ),
      ),
    );
    expect(md).toContain('<span data-node="mention" data-id="u1" data-kind="person" data-label="Ada">@Ada</span>');
  });

  test("a date mention keeps its day", () => {
    const md = roundTrips(doc(p("Due ", n("mention", { id: "2026-12-25", kind: "date", label: "December 25, 2026", date: "2026-12-25" }))));
    expect(md).toContain('data-kind="date"');
    expect(md).toContain('data-date="2026-12-25"');
    expect(md).toContain(">@December 25, 2026</span>");
  });
});

describe("marks", () => {
  test("link titles and parenthesised addresses round-trip", () => {
    // a link's title with backslashes and quotes, and an address with parentheses, read back as they were
    for (const [href, title] of [
      ["https://e.com", "a\\"],
      ["https://e.com", "a\\*b"],
      ["https://e.com", 'say "hi"\\'],
      ["https://e.com/(a)", "t\\"],
      ["a%20b.html", "a\\"],
    ])
      roundTrips(doc(p(text("x", m("link", { href, title })))));
  });

  test("bold, italic, strike, code and links", () => {
    const md = roundTrips(
      doc(
        p(
          text("b", m("strong")),
          " ",
          text("i", m("em")),
          " ",
          text("s", m("strike")),
          " ",
          text("c*", m("code")),
          " ",
          text("link", m("link", { href: "https://example.com", title: "T" })),
          " ",
          text("https://example.com", m("link", { href: "https://example.com" })),
        ),
      ),
    );
    expect(md).toBe('**b** *i* ~~s~~ `c*` [link](https://example.com "T") <https://example.com>\n');
  });

  test("underline, sub and superscript, and colors as HTML", () => {
    const md = roundTrips(
      doc(
        p(
          text("u", m("underline")),
          " H",
          text("2", m("subscript")),
          "O x",
          text("2", m("superscript")),
          " ",
          text("red", m("color", { color: "red" })),
          " ",
          text("lit", m("color", { background: "yellow" })),
          " ",
          text("both", m("color", { color: "blue", background: "#fffbcc" })),
        ),
      ),
    );
    expect(md).toBe(
      '<u>u</u> H<sub>2</sub>O x<sup>2</sup> <span data-color="red">red</span> <mark data-background="yellow">lit</mark> <mark data-color="blue" data-background="#fffbcc">both</mark>\n',
    );
    expect(markdown.parse("<mark>hi</mark>").toJSON()).toEqual(doc(p(text("hi", m("color", { background: "yellow" })))).toJSON());
  });
});

describe("what is lost", () => {
  test("ids, alignment, colors, layout and ratio are dropped", () => {
    // block ids, alignment, block colors, layout and an image's aspect ratio are left out
    const written = markdown.serialize(doc(n("image", { src: "a.png", aspectRatio: 1.5 }), p("x")));
    expect(written).toBe("![](a.png)\n\nx\n");
  });

  test("empty paragraphs have no Markdown", () => {
    expect(markdown.parse(markdown.serialize(doc(p("a"), p(), p("b")))).toJSON()).toEqual(doc(p("a"), p("b")).toJSON());
  });
});

test("closingToken per item is linear", () => {
  // closingToken reads from the token it is asked about on, so asking it of each item in turn is linear
  const md = new MarkdownIt();
  const items = 2000;
  const tokens = md.parse(Array.from({ length: items }, (_, i) => `- [ ] task ${i}`).join("\n"), {});
  let reads = 0;
  const counted = new Proxy(tokens, {
    get(target, key, receiver) {
      if (typeof key === "string" && /^\d+$/.test(key)) reads++;
      return Reflect.get(target, key, receiver);
    },
  });
  for (let i = 1, end = closingToken(tokens, 0); i < end; i = closingToken(counted, i) + 1);
  // Each item: its five tokens read about once. Read from the start each time, it would be millions.
  expect(reads).toBeLessThan(items * 12);
});
