import { createState, defineNodes, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { captionedBlockAt, captionedBlockKeys } from "../src/caption";

describe("captioned blocks", () => {
  const isFigure = (node: { type: { name: string } }) => node.type.name === "figure";
  const figure = () =>
    defineNodes({
      figure: {
        content: "inline*",
        group: "block",
        isolating: true,
        selectable: true,
        parseDOM: [{ tag: "figure" }],
        toDOM: () => ["figure", 0],
      },
    });
  const keys = captionedBlockKeys(isFigure);
  const at = (content: string, pos: number) => {
    const state = createState(union(defineBasicExtension(), figure()), { content });
    return state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
  };
  const applied = (state: EditorState, command: Command) => {
    let next = state;
    command(state, (tr) => {
      next = state.apply(tr);
    });
    return next;
  };

  test("the arrows select the block from the line beside it, then go into its caption", () => {
    const selected = applied(at("<p>ab</p><figure>cap</figure>", 3), keys.ArrowDown);
    expect(captionedBlockAt(selected, isFigure)).toMatchObject({ pos: 4, inCaption: false });
    expect(captionedBlockAt(applied(selected, keys.ArrowDown), isFigure)).toMatchObject({ pos: 4, inCaption: true });
  });

  test("past the page's first or last block the arrows are left to the next handler, such as the gap cursor's", () => {
    const last = applied(at("<p>ab</p><figure></figure>", 3), keys.ArrowDown);
    expect(captionedBlockAt(last, isFigure)).toMatchObject({ pos: 4, inCaption: false });
    expect(keys.ArrowDown(last)).toBe(false);
    const first = applied(at("<figure>cap</figure><p>ab</p>", 6), keys.ArrowUp);
    expect(captionedBlockAt(first, isFigure)).toMatchObject({ pos: 0, inCaption: false });
    expect(keys.ArrowUp(first)).toBe(false);
  });

  test("Enter in a caption starts a line below, taking the words after the cursor", () => {
    const state = applied(at("<figure>capt</figure>", 4), keys.Enter);
    expect(state.doc.toString()).toBe('doc(figure("cap"), paragraph("t"))');
  });

  test("Backspace on an empty line after a block selects the block and removes the line", () => {
    const state = applied(at("<figure>cap</figure><p></p>", 6), keys.Backspace);
    expect(state.doc.toString()).toBe('doc(figure("cap"))');
    expect(captionedBlockAt(state, isFigure)).toMatchObject({ pos: 0, inCaption: false });
  });
});
