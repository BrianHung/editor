import { createState } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import type { Mark, Node, Schema } from "prosemirror-model";
import { type Action, fuzz, numbers, pick, random } from "./kit";
import { asMarkdownKeeps, lineDifference, pageExtension } from "./page";

/*
 * The Markdown writer, alone: random runs of text, marks, equations and breaks, in each kind of
 * line (a paragraph, a heading, a table's cell, a toggle's first line, a column's), must write
 * Markdown that reads back to what writes it again. Each piece is chosen for the syntax it could
 * start or end: delimiters, fences, dollars, escapes, references.
 */

const markdown = markdownOf(createState(pageExtension));
const { schema } = markdown;

const PIECES = [
  "a",
  "bc",
  " ",
  "it ",
  " and ",
  "  ",
  "*",
  "**",
  "_",
  "~~",
  ":::",
  "::::x",
  "$",
  "5",
  "1.",
  "- ",
  "# ",
  ">",
  "\\",
  "`",
  "[x]",
  "<u>",
  "&amp;",
  "|",
  "http://a.b",
  "é",
];
const MARKS = ["strong", "em", "strike", "code", "underline", "link", "subscript", "superscript"].filter((name) => schema.marks[name]);
const KINDS = ["text", "text", "text", "text", "run", "run", "math", "break"];

function generate(seed: number): Action[] {
  const next = random(seed);
  return Array.from({ length: 1 + Math.floor(next() * 8) }, () => ({ kind: pick(KINDS, next()) ?? "text", at: numbers(next, 5) }));
}

/** Up to three marks, picked by `at`, as a set the schema allows (code excludes the rest). */
function marksOf(at: number): readonly Mark[] {
  let set: readonly Mark[] = [];
  for (let n = Math.floor(at * 4), i = 0; i < n; i++) {
    const name = pick(MARKS, (at * 7.31 * (i + 1)) % 1)!;
    const mark = schema.marks[name]!.create(name === "link" ? { href: "https://example.com" } : null);
    set = mark.addToSet(set);
  }
  return set;
}

function inline(schema: Schema, actions: Action[]): Node[] {
  return actions.flatMap(({ kind, at: [a = 0, b = 0, c = 0, d = 0] }) => {
    const text = [pick(PIECES, a), pick(PIECES, b), pick(PIECES, c)].slice(0, 1 + Math.floor(d * 3)).join("");
    if (kind === "break") return [schema.nodes.hard_break!.create()];
    if (kind === "math") return [schema.nodes.math_inline!.create(null, schema.text(text))];
    // One mark over three pieces, each with marks of its own that end inside it: emphasis ending
    // inside a strike, before whitespace and a link.
    if (kind === "run") {
      const outer = marksOf(d);
      return [a, b, c].map((at) =>
        schema.text(
          pick(PIECES, at)!,
          marksOf((at * 3.7) % 1).reduce((set, mark) => mark.addToSet(set), outer),
        ),
      );
    }
    return [schema.text(text, marksOf(d))];
  });
}

/** The runs in each kind of line the page has. */
function lines(content: Node[]): Node[] {
  const { nodes } = schema;
  const p = (...children: Node[]) => nodes.paragraph!.create(null, children);
  const cell = (type: "table_header" | "table_cell", children: Node[]) =>
    nodes[type]!.createAndFill(null, children) ?? nodes[type]!.create(null, p(...children));
  return [
    p(...content),
    nodes.heading!.create(
      { level: 2 },
      content.filter((node) => node.type.name !== "hard_break"),
    ),
    nodes.table!.create(null, [nodes.table_row!.create(null, cell("table_header", content)), nodes.table_row!.create(null, cell("table_cell", content))]),
    nodes.list!.create({ kind: "toggle" }, [p(...content), p(...content)]),
    nodes.column_list!.create(null, [nodes.column!.create(null, p(...content)), nodes.column!.create(null, p(...content))]),
  ];
}

function execute(actions: Action[]) {
  const content = inline(schema, actions);
  for (const block of lines(content)) {
    const doc = schema.topNodeType.createAndFill(null, [schema.nodes.title!.create(), block])!;
    doc.check();
    const written = markdown.serialize(asMarkdownKeeps(doc));
    const again = markdown.serialize(markdown.parse(written));
    if (again !== written) throw new Error(`Markdown doesn't read back as written, in a ${block.type.name}:\n${lineDifference(written, again)}`);
  }
}

fuzz("inline Markdown reads back as written: marks, equations and breaks against every kind of syntax", { runs: 500, generate, execute });
