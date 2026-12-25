import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorState } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { collaborationCursors } from "../src";

afterEach(cleanup);

function Avatars() {
  const names = (useEditorState(collaborationCursors.collaboratorsOf) ?? []).map((c) => c.name);
  return <p>{names.join(", ") || "Nobody"}</p>;
}

test("collaboratorsOf lists people, and none without cursors", async () => {
  const ada = { id: "ada", name: "Ada", color: "#2383e2" };
  render(
    <Editor.Root extensions={[basicSetup(), collaborationCursors({ collaborators: [ada] })]}>
      <Avatars />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.getByText("Ada")).toBeTruthy();
  cleanup();
  render(
    <Editor.Root extensions={basicSetup()}>
      <Avatars />
    </Editor.Root>,
  );
  expect(screen.getByText("Nobody")).toBeTruthy();
});
