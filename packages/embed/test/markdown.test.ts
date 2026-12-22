import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { embed } from "../src";

const markdown = markdownOf(createState(union(basicSetup(), embed())));

test("unsupported embed sizes read as the default", () => {
  // an embed's width, height or alignment the schema refuses is read as the default, so the document is valid
  const doc = markdown.parse(':::embed{url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" width="abc%" height="-3" align="banana"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ width: null, height: null, align: "center" });
  expect(() => doc.check()).not.toThrow();
});

test("bookmark image and icon accept only safe links", () => {
  // a bookmark's image and icon are taken only as safe links, as its HTML and a looked-up card take them
  const doc = markdown.parse(':::bookmark{url="https://example.com" image="javascript:alert(1)" icon="https://example.com/i.png"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ image: null, icon: "https://example.com/i.png" });
});

test("bookmark picture paths need the page's host", () => {
  // a bookmark's picture at a path is on the page's own host, and a path with no page is dropped
  const doc = markdown.parse(':::bookmark{url="https://example.com/post" image="/logo.png" icon="./i.png"}\n:::\n\n:::bookmark{image="/logo.png"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ image: "https://example.com/logo.png", icon: "https://example.com/i.png" });
  expect(doc.child(1).attrs).toMatchObject({ image: null });
});
