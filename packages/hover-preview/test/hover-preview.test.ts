import { describe, expect, it } from "vitest";
import { previewTarget } from "../src";

const html = (markup: string) => {
  const root = document.createElement("div");
  root.innerHTML = markup;
  return root;
};

describe("previewTarget", () => {
  it("reads a mention from its data attributes and label, from inside it", () => {
    const root = html('<span data-mention data-kind="page" data-id="roadmap"><span data-mention-icon>🗺️</span><span data-mention-label>Roadmap</span></span>');
    const icon = root.querySelector("[data-mention-icon]");
    expect(previewTarget(icon, root)).toEqual({ kind: "mention", id: "roadmap", mentionKind: "page", label: "Roadmap" });
  });

  it("reads a link, and nothing outside the root or outside a target", () => {
    const root = html('<p>see <a href="https://example.com"><strong>here</strong></a></p>');
    expect(previewTarget(root.querySelector("strong"), root)).toEqual({ kind: "link", href: "https://example.com", text: "here" });
    expect(previewTarget(root.querySelector("p"), root)).toBeNull();
    expect(previewTarget(root.querySelector("strong"), document.createElement("div"))).toBeNull();
  });
});
