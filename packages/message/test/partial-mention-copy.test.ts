import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { mentions } from "@editor-components/mentions";
import { DOMSerializer } from "prosemirror-model";
import { expect, test } from "vitest";
import { copyOf } from "../src";

test("copying part of a mention copies the mention", () => {
  // copying part of a mention's label copies the mention, not a mention of another name
  const { schema } = createState(union(basicSetup(), mentions()));
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [schema.text("hi "), schema.nodes.mention!.create({ id: "u1", label: "Ada Lovelace" })]),
  ]);
  const root = document.createElement("div");
  root.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
  document.body.append(root);
  const label = root.querySelector("[data-slot=mention-label]")!.firstChild!;
  const range = document.createRange();
  range.setStart(label, 4);
  range.setEnd(label, 7);
  const copied = copyOf(range, { root, schema });
  // The pasted mention would point at u1 but read "@Lov".
  expect(copied?.html).not.toMatch(/data-id="u1"[^>]*>@?<span[^>]*>Lov</);
  expect(copied?.text).toBe("Lov");
});
