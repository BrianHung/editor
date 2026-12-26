// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { codeBlock } from "@editor-components/code-block";
import { createState } from "@editor-components/core";
import * as highlights from "@pierre/highlights";
import type { EditorState, Transaction } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { codeHighlights } from "../src";

// A wider oracle than incremental-oracle: a guessed language, transactions of several steps,
// captions, language changes and whole-block replaces, against a fresh highlight each step.
const guessLanguage = (code: string) => (code.includes("def") ? "python" : code.includes("const") ? "typescript" : null);
const extension = [basicSetup(), codeHighlights({ highlighter: highlights, guessLanguage })];
const decos = (state: EditorState) =>
  state.plugins
    .flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? [])
    .map((d) => `${d.from}-${d.to}:${JSON.stringify((d as unknown as { type: { attrs: unknown } }).type.attrs)}`)
    .sort();
const content =
  '<pre><code>const a = "x";\nlet b = 2;</code></pre><p>plain</p><pre data-language="python"><code>def f():\n  return "s"</code></pre><pre><code>nothing here</code></pre>';
const pieces = ['"', "/*", "*/", "\n", "x", " ", "//", "def", "const", "#", "'", "\n  ", "`"];

test("random edits with a guessed language match a fresh highlight", () => {
  let seed = 19;
  const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
  for (let run = 0; run < 150; run++) {
    let state = createState(extension, { content });
    for (let step = 0; step < 30; step++) {
      const tr = state.tr;
      const n = 1 + rand(3);
      for (let k = 0; k < n; k++) {
        const size = tr.doc.content.size;
        const pos = 1 + rand(Math.max(1, size - 1));
        const $pos = tr.doc.resolve(pos);
        const kind = rand(12);
        try {
          if (kind < 5 && $pos.parent.isTextblock) tr.insertText(pieces[rand(pieces.length)]!, pos);
          else if (kind < 7) tr.delete(pos, Math.min(size - 1, pos + rand(8)));
          else if (kind < 8 && $pos.parent.isTextblock && $pos.parent.type.spec.code) {
            tr.replaceWith($pos.start(), $pos.end(), state.schema.text(["const z = 1", "def g(): pass", "plain words"][rand(3)]!));
          } else if (kind < 9 && $pos.parent.type.spec.code) tr.setNodeAttribute($pos.before(), "language", ["", "python", "typescript", "bash"][rand(4)]);
          else if (kind < 10 && $pos.parent.type.name === "code_block") {
            const st = state.apply(tr);
            let out: Transaction | undefined;
            codeBlock.setCaption(rand(2) ? "cap" : null, $pos.before())(st, (t) => (out = t));
            if (out) for (const s of out.steps) tr.step(s);
          } else if (kind < 11 && $pos.parent.isTextblock) tr.split(pos);
          else if ($pos.depth === 1 && $pos.parent.isTextblock && $pos.before() > 0) tr.join($pos.before());
        } catch {
          // skip
        }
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
