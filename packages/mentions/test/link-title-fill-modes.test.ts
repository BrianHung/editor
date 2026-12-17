import { basicSetup } from "@editor-components/basic";
import { mode, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mentions, mentionAttrsOf } from "../src";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const URL = "https://prosemirror.net/docs/";
const DOC = `<p>See <span data-node="mention" data-kind="link" data-id="${URL}" data-url="${URL}" data-label=""><span data-slot="mention-label">${URL}</span></span></p>`;

for (const editorMode of ["view", "comment", "suggest"] as const) {
  test(`an opening link mention gets its title in ${editorMode} mode`, async () => {
    // a link mention the document opens with gets its title in ${editorMode} mode, as a bookmark's card does
    const resolveLink = async () => ({ title: "ProseMirror Guide" });
    const { view, destroy } = setup(union(basicSetup(), mode({ mode: editorMode }), mentions({ resolveLink })), DOC);
    await vi.runAllTimersAsync();
    const node = view.state.doc.firstChild!.lastChild!;
    expect(mentionAttrsOf(node).label).toBe("ProseMirror Guide");
    destroy();
  });
}
