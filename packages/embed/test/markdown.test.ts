import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { defineEmbed } from "../src";
import { defineEmbedMarkdown } from "../src/markdown";

const markdown = markdownOf(createState(union(defineBasicExtension(), defineEmbed(), defineExtensionsMarkdown(), defineEmbedMarkdown())));

test("an embed's width, height or alignment the schema refuses is read as the default, so the document is valid", () => {
  const doc = markdown.parse(':::embed{url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" width="abc%" height="-3" align="banana"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ width: null, height: null, align: "center" });
  expect(() => doc.check()).not.toThrow();
});

test("a bookmark's image and icon are taken only as safe links, as its HTML and a looked-up card take them", () => {
  const doc = markdown.parse(':::bookmark{url="https://example.com" image="javascript:alert(1)" icon="https://example.com/i.png"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ image: null, icon: "https://example.com/i.png" });
});

test("a bookmark's picture at a path is on the page's own host, and a path with no page is dropped", () => {
  const doc = markdown.parse(':::bookmark{url="https://example.com/post" image="/logo.png" icon="./i.png"}\n:::\n\n:::bookmark{image="/logo.png"}\n:::\n');
  expect(doc.child(0).attrs).toMatchObject({ image: "https://example.com/logo.png", icon: "https://example.com/i.png" });
  expect(doc.child(1).attrs).toMatchObject({ image: null });
});
