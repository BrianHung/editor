// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { createState } from "@editor-components/core";
import { codeBlock } from "@editor-components/code-block";
import * as highlights from "@pierre/highlights";
import type { EditorState, Transaction } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { codeHighlights } from "../src";

const extension = [basicSetup(), codeHighlights({ highlighter: highlights })];
const decos = (state: EditorState) =>
  state.plugins
    .flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? [])
    .map((d) => `${d.from}-${d.to}:${JSON.stringify((d as unknown as { type: { attrs: unknown } }).type.attrs)}`)
    .sort();
const content =
  '<pre data-language="typescript"><code>const a = "x";\nlet b = 2;\n// c</code></pre><p>plain text</p><pre data-language="python"><code>def f():\n  return "s"</code></pre>';

const ops: [string, (s: EditorState) => Transaction][] = [
  ["split ts block mid-string", (s) => s.tr.split(12)],
  [
    "split then make second paragraph",
    (s) => {
      const tr = s.tr.split(12);
      return tr.setBlockType(tr.doc.child(0).nodeSize + 1, tr.doc.child(0).nodeSize + 1, s.schema.nodes.paragraph!);
    },
  ],
  ["join paragraph into ts block", (s) => s.tr.join(s.doc.child(0).nodeSize)],
  ["join python into paragraph", (s) => s.tr.join(s.doc.child(0).nodeSize + s.doc.child(1).nodeSize)],
  [
    "paragraph to code",
    (s) => s.tr.setBlockType(s.doc.child(0).nodeSize + 1, s.doc.child(0).nodeSize + 1, s.schema.nodes.code_block!, { language: "typescript" }),
  ],
  ["change language", (s) => s.tr.setNodeAttribute(0, "language", "python")],
  ["delete across lines", (s) => s.tr.delete(8, 20)],
  ["open a string", (s) => s.tr.insertText('"', 1)],
  ["replace whole doc", (s) => s.tr.replaceWith(0, s.doc.content.size, s.doc.content)],
  [
    "caption",
    (s) => {
      let tr!: Transaction;
      codeBlock.setCaption("hi", 0)(s, (t) => (tr = t));
      return tr;
    },
  ],
  ["delete ts block", (s) => s.tr.delete(0, s.doc.child(0).nodeSize)],
  [
    "move python block first",
    (s) => {
      const at = s.doc.child(0).nodeSize + s.doc.child(1).nodeSize;
      const node = s.doc.child(2);
      return s.tr.delete(at, at + node.nodeSize).insert(0, node);
    },
  ],
];

test.each(ops)("%s: the incremental decorations are a fresh highlight's", (_name, op) => {
  const state = createState(extension, { content });
  const next = state.apply(op(state));
  const fresh = createState(extension, { content: next.doc.toJSON() });
  expect(decos(next)).toEqual(decos(fresh));
});

// Covers the >64-removal path of `settle` too (see settle-many).
test("random edit sequences match a fresh highlight", () => {
  let seed = 7;
  const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
  const pieces = ['"', "/*", "*/", "\n", "x", " ", "//", "`", "${", "}", "'", "\n  "];
  for (let run = 0; run < 300; run++) {
    let state = createState(extension, { content });
    for (let step = 0; step < 40; step++) {
      const size = state.doc.content.size;
      const tr = state.tr;
      const kind = rand(10);
      const pos = 1 + rand(size - 1);
      const $pos = state.doc.resolve(pos);
      try {
        if (kind < 5 && $pos.parent.isTextblock) tr.insertText(pieces[rand(pieces.length)]!, pos);
        else if (kind < 7) {
          const to = Math.min(size - 1, pos + rand(6));
          tr.delete(pos, to);
        } else if (kind < 8 && $pos.parent.isTextblock) tr.split(pos);
        else if (kind < 9 && $pos.depth > 0) {
          const at = $pos.before(1);
          if (at > 0) tr.join(at);
        } else if ($pos.parent.isTextblock && $pos.depth === 1)
          tr.setBlockType(pos, pos, state.schema.nodes.code_block!, { language: ["typescript", "python", ""][rand(3)] });
      } catch {
        continue;
      }
      if (!tr.docChanged) continue;
      const before = state;
      state = state.apply(tr);
      const fresh = createState(extension, { content: state.doc.toJSON() });
      expect(decos(state), `run ${run} step ${step}: ${before.doc} -> ${state.doc}`).toEqual(decos(fresh));
    }
  }
  // A fixed number of seeded runs, with no time limit to fail it on a loaded machine (vitest.shared.ts).
}, 0);
