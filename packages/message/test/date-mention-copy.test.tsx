import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineMentions } from "@editor-components/mentions";
import { dateMentionAttrs, defineDateMentions } from "@editor-components/mentions/dates";
import { defineDateMentionViews } from "@editor-components/mentions/react";
import { cleanup, render } from "@testing-library/react";
import { DOMParser } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import { copyOf } from "../src";
import { Message } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineMentions(), defineDateMentions(), defineDateMentionViews());
const { schema } = createState(extension);

test("a date mention copied from a message drawn with DateMentionView keeps its label, not the relative words on screen", () => {
  const attrs = dateMentionAttrs("2026-12-25");
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("on "), schema.nodes.mention!.create(attrs)])]);
  const { container } = render(
    <Message.Root extension={extension} content={doc}>
      <Message.Content />
    </Message.Root>,
  );
  const root = container.querySelector("[data-slot=editor-content]")!;
  const range = document.createRange();
  range.selectNodeContents(root.querySelector("p")!);
  const copied = copyOf(range, { root, schema });
  const holder = document.createElement("div");
  holder.innerHTML = copied?.html ?? "";
  let label: unknown = null;
  DOMParser.fromSchema(schema)
    .parse(holder)
    .descendants((node) => {
      if (node.type.name === "mention") label = node.attrs.label;
    });
  expect(label).toBe("December 25, 2026");
  expect(copied?.text).toBe("on @December 25, 2026");
});
