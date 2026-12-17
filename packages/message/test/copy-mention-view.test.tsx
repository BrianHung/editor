import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { mentions } from "@editor-components/mentions/react";
import { cleanup, render } from "@testing-library/react";
import { DOMParser } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import { copyOf } from "../src";
import { Message } from "../src/react";

afterEach(cleanup);

const extension = union(basicSetup(), mentions());
const { schema } = createState(extension);

/** Copy the whole paragraph of a message drawn with the mention views, and paste the HTML back. */
function copyBack(attrs: Record<string, unknown>) {
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("see "), schema.nodes.mention!.create(attrs)])]);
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
  let pasted: Record<string, unknown> | null = null;
  DOMParser.fromSchema(schema)
    .parse(holder)
    .descendants((node) => {
      if (node.type.name === "mention") pasted = node.attrs;
    });
  return pasted as Record<string, unknown> | null;
}

test("a copied emoji-icon mention keeps its own label", () => {
  // a whole mention with an emoji icon, copied from a message, pastes back with its own label
  const pasted = copyBack({ id: "p1", kind: "page", label: "Roadmap", icon: "📄" });
  expect(pasted?.label).toBe("Roadmap");
});

test("a copied mention keeps its icon, url and date", () => {
  // a whole mention copied from a message keeps what it points at: its icon, url and date
  expect(copyBack({ id: "p1", kind: "page", label: "Roadmap", icon: "📄" })?.icon).toBe("📄");
  const url = "https://prosemirror.net/docs";
  expect(copyBack({ id: url, kind: "link", label: "Docs", url })?.url).toBe(url);
  expect(copyBack({ id: "2026-12-25", kind: "date", label: "December 25, 2026", date: "2026-12-25" })?.date).toBe("2026-12-25");
});

test("a copied untitled link mention stays untitled", () => {
  // a link mention still waiting for its title, copied from a message, pastes back still waiting (no label)
  const pasted = copyBack({ id: "https://prosemirror.net/docs", kind: "link", label: "", url: "https://prosemirror.net/docs" });
  expect(pasted?.label).toBe("");
});
