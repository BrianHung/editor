import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { defineImage, defineVideo } from "../src";
import { defineMediaMarkdown } from "../src/markdown";

const markdown = markdownOf(createState(union(defineBasicExtension(), defineImage(), defineVideo(), defineExtensionsMarkdown(), defineMediaMarkdown())));

test("a width or an alignment the schema refuses is read as the default, so the document is valid", () => {
  const doc = markdown.parse(
    ':::figure{width="abc%" align="banana"}\n![](a.png)\n:::\n\n:::video{src="https://example.com/v.mp4" width="-5" align="left"}\n:::\n',
  );
  expect(doc.child(0).attrs).toMatchObject({ width: null, align: "center" });
  expect(doc.child(1).attrs).toMatchObject({ width: null, align: "center" });
  expect(() => doc.check()).not.toThrow();
  expect(markdown.parse(':::figure{width="50%" align="end"}\n![](a.png)\n:::\n').child(0).attrs).toMatchObject({ width: "50%", align: "end" });
});
