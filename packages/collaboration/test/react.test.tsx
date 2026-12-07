import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { defineCollaborationCursors } from "../src";
import { useCollaborators } from "../src/react";

afterEach(cleanup);

function Avatars() {
  const names = useCollaborators().map((c) => c.name);
  return <p>{names.join(", ") || "Nobody"}</p>;
}

test("useCollaborators lists who is here, and throws without the extension", async () => {
  const ada = { id: "ada", name: "Ada", color: "#2383e2" };
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineCollaborationCursors({ collaborators: [ada] }))}>
      <Avatars />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.getByText("Ada")).toBeTruthy();
  cleanup();
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() =>
    render(
      <Editor.Root extension={defineBasicExtension()}>
        <Avatars />
      </Editor.Root>,
    ),
  ).toThrow("useCollaborators needs defineCollaborationCursors()");
  error.mockRestore();
});
