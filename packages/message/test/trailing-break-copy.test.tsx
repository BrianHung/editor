import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { copyOf } from "../src";
import { Message } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());
const { schema } = createState(extension);

test("a block ending in a mention, copied from a message, gains no line break from the view's trailing <br>", () => {
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("see "), schema.nodes.mention!.create({ id: "u1", label: "Ada" })])]);
  const { container } = render(
    <Message.Root extension={extension} content={doc}>
      <Message.Content />
    </Message.Root>,
  );
  const root = container.querySelector("[data-slot=editor-content]")!;
  const range = document.createRange();
  range.selectNodeContents(root.querySelector("p")!);
  const copied = copyOf(range, { root, schema });
  expect(copied?.text).toBe("see @Ada");
  expect(copied?.html).not.toMatch(/<br/);
});
