import { expect, test } from "vitest";
import { type MermaidApi, renderMermaid } from "../src";

// `RenderMermaidOptions.signal` says a render waiting its turn "then rejects with signal.reason, as
// fetch does". It rejects only when its turn comes: behind a render that never settles (Mermaid's
// chunk stalled on the network), an aborted render never settles either.
test("a queued render rejects promptly on abort", async () => {
  // a queued render rejects when its signal aborts, without waiting for the render ahead of it
  const stalled = () => new Promise<{ default: MermaidApi }>(() => {});
  void renderMermaid("graph TD; a-->b", { load: stalled });
  const controller = new AbortController();
  const queued = renderMermaid("graph TD; c-->d", { load: stalled, signal: controller.signal });
  controller.abort(new Error("gone"));
  const outcome = await Promise.race([
    queued.then(
      () => "resolved",
      (e: Error) => e.message,
    ),
    new Promise((r) => setTimeout(() => r("still pending"), 50)),
  ]);
  expect(outcome).toBe("gone");
});
