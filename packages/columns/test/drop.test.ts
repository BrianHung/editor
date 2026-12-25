import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { columns } from "../src";
import { findColumnDrop } from "../src/commands";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const row = (...columns: string[]) => `<div data-node="column-list">${columns.map((c) => `<div data-node="column">${c}</div>`).join("")}</div>`;

/**
 * An editor laid out by hand, 600 wide from x 100: each top-level block 40 tall, one under another,
 * and a row's columns 192 wide with gaps of 12. `posAtCoords` finds the text nearest a point, as
 * ProseMirror's does. `measured` counts the blocks whose box was read.
 */
function laidOut(content: Parameters<typeof setup>[1]) {
  current = setup(union(basicSetup(), columns()), content);
  const { view } = current;
  const boxes: { pos: number; rect: DOMRect; row?: boolean }[] = [];
  let measured = 0;
  const box = (el: Element, rect: DOMRect) => {
    el.getBoundingClientRect = () => {
      measured++;
      return rect;
    };
    return rect;
  };
  view.dom.getBoundingClientRect = () => new DOMRect(100, 0, 600, view.state.doc.childCount * 40);
  view.state.doc.forEach((node, offset, i) => {
    const top = i * 40;
    const dom = view.nodeDOM(offset) as Element;
    boxes.push({ pos: offset, rect: box(dom, new DOMRect(100, top, 600, 40)), row: node.type.name === "column_list" });
    if (node.type.name !== "column_list") return;
    node.forEach((_column, at, k) => {
      const pos = offset + 1 + at;
      boxes.push({ pos, rect: box(view.nodeDOM(pos) as Element, new DOMRect(100 + k * 204, top, 192, 40)) });
    });
  });
  view.posAtCoords = ({ left, top }) => {
    // The innermost box at the point, and the text in the nearest block or column at its height.
    const hits = boxes.filter(({ rect }) => left >= rect.left && left <= rect.right && top >= rect.top && top <= rect.bottom);
    const inside = hits[hits.length - 1]?.pos ?? -1;
    const near = boxes.filter(({ rect, row }) => !row && top >= rect.top && top <= rect.bottom).sort((a, b) => dist(a.rect, left) - dist(b.rect, left))[0];
    const at = near ? near.pos : 0;
    let pos = at;
    view.state.doc.nodesBetween(at, at + (view.state.doc.nodeAt(at)?.nodeSize ?? 1), (node, p) => {
      if (node.isTextblock && pos === at) pos = p + 1;
    });
    return { pos, inside, affinity: 0 };
  };
  return {
    view,
    drop: (x: number, y: number) => {
      measured = 0;
      return { drop: findColumnDrop(view, x, y), measured };
    },
  };
}

const dist = (rect: DOMRect, x: number) => (x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0);

test("drop targets beside a block on the page", () => {
  // beside a block on the page: past its right edge, or well past its left; over it, none
  const { drop } = laidOut(({ doc, p }) => doc(p("A"), p("B")));
  expect(drop(720, 50)).toEqual({ drop: { pos: 3, side: "right" }, measured: 1 });
  expect(drop(40, 10)).toEqual({ drop: { pos: 0, side: "left" }, measured: 1 });
  expect(drop(80, 10).drop).toBeNull();
  expect(drop(400, 10).drop).toBeNull();
  // Too far out, or above the editor.
  expect(drop(900, 10)).toEqual({ drop: null, measured: 0 });
  expect(drop(400, -5)).toEqual({ drop: null, measured: 0 });
});

test("drop targets in a row read at most two boxes", () => {
  // in a row: into a gap beside the column before it, past either end; never more than two boxes read
  const { drop } = laidOut(`<p>Intro</p>${row("<p>A</p>", "<p>B</p>", "<p>C</p>")}`);
  // Columns at 8 (A), 13 (B) and 18 (C), across x 100–292, 304–496 and 508–700.
  expect(drop(298, 60)).toEqual({ drop: { pos: 8, side: "right" }, measured: 2 });
  expect(drop(502, 60)).toEqual({ drop: { pos: 13, side: "right" }, measured: 2 });
  expect(drop(720, 60)).toEqual({ drop: { pos: 18, side: "right" }, measured: 1 });
  expect(drop(50, 60)).toEqual({ drop: { pos: 8, side: "left" }, measured: 1 });
  expect(drop(400, 60).drop).toBeNull();
});
