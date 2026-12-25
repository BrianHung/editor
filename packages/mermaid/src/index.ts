import { codeBlock } from "@editor-components/code-block";
import { type Command, nodeAttr, nodeAttributes, type Extension } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { diagramSize, downloadDiagram, downloads } from "./image";

export type { DiagramImageOptions } from "./image";

/** How a diagram's code block shows: its code, the diagram, or both, the diagram under the code. */
export type CodePreview = "code" | "preview" | "split";

const MODES: readonly CodePreview[] = ["code", "preview", "split"];

const isMode = (value: unknown): value is CodePreview => MODES.some((mode) => mode === value);

/** Whether `node` is a code block in Mermaid: a `code_block`, the node `mermaid` gives a `preview`. */
const isMermaid = (node: Node | null | undefined): node is Node => node?.type.name === "code_block" && codeBlock.attrsOf(node).language === "mermaid";

function codePreviewOf(node: Node | null | undefined): CodePreview | null {
  if (!isMermaid(node)) return null;
  return isMode(node.attrs.preview) ? node.attrs.preview : "split";
}

const setCodePreview =
  (mode: CodePreview, pos?: number): Command =>
  (state, dispatch) => {
    const block = codeBlock.targetOf(state, pos);
    const shown = codePreviewOf(block?.node);
    // Without mermaid the block has no `preview` to set, and the step would change nothing.
    if (!block || !shown || shown === mode || !("preview" in block.node.attrs)) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "preview", mode));
    return true;
  };

// The block's `preview` attribute: code, diagram or both.
const preview = nodeAttr.of({
  type: "code_block",
  attr: "preview",
  default: null,
  validate: "string|null",
  toDOM: (value) => (isMode(value) && value !== "split" ? { "data-preview": value } : null),
  parseDOM: (dom) => {
    const mode = dom.getAttribute("data-preview");
    return isMode(mode) && mode !== "split" ? mode : null;
  },
});

// Showing only the diagram puts the code out of sight; it stays in the document.
const hideCode = nodeAttributes.of({
  "code-text": (node) => (codePreviewOf(node) === "preview" ? { hidden: "", style: "display: none" } : null),
});

/**
 * Code blocks in Mermaid draw their diagram: `attrs.preview` says whether the block shows its code,
 * the diagram or both (`"split"`, what `null` means), kept in the document as `data-preview`. Draw
 * the diagram with `MermaidPreview` from `@editor-components/mermaid/react`, passed to
 * `codeBlock({ preview })` from `@editor-components/code-block/react`.
 */
export function mermaid(): Extension {
  return [preview, hideCode, downloads];
}

/** What `renderMermaid` gives: the diagram's SVG, or why it couldn't be drawn. */
export type MermaidResult = { svg: string; error?: undefined } | { svg?: undefined; error: string };

/** Options for `renderMermaid`. */
export interface RenderMermaidOptions {
  /** Loads Mermaid, so it is fetched only when a diagram first draws. Default `() => import("mermaid")`. */
  load?: (() => Promise<{ default: MermaidApi }>) | undefined;
  /** Mermaid's theme: `"default"`, `"dark"`, `"neutral"`. Default `"default"`. */
  theme?: string | undefined;
  /**
   * Cancels the render while it waits its turn (renders run one at a time): it then rejects with
   * `signal.reason`, as `fetch` does, and Mermaid never runs. One already drawing finishes.
   */
  signal?: AbortSignal | undefined;
}

/** The part of Mermaid's API this package uses. */
export interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

// One render at a time: Mermaid's configuration is global, and each render sets the theme.
let queue: Promise<unknown> = Promise.resolve();
/** How many renders have started: each one's element takes the next id. */
let renders = 0;

/**
 * Draw Mermaid `code` as SVG, loading Mermaid the first time. Mermaid runs at its `strict` security
 * level, so a diagram's labels can't hold script or links that run it.
 */
export function renderMermaid(code: string, { load = () => import("mermaid"), theme = "default", signal }: RenderMermaidOptions = {}): Promise<MermaidResult> {
  let started = false;
  const run = async (): Promise<MermaidResult> => {
    signal?.throwIfAborted();
    started = true;
    if (!code.trim()) return { error: "Empty diagram" };
    const id = `editor-mermaid-${++renders}`;
    try {
      const { default: mermaid } = await load();
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme });
      const { svg } = await mermaid.render(id, code);
      return { svg };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    } finally {
      // Mermaid leaves the element it measured in, `d` and the id, when a diagram fails. It renders in
      // the global document whatever the editor's, so that is where to look.
      document.getElementById(`d${id}`)?.remove();
    }
  };
  // Its turn comes after the one before it, whether that one drew or failed: each has its own result.
  const turn = queue.then(run, run);
  queue = turn;
  if (!signal) return turn;
  // Aborted while it waits, it rejects at once, not when its turn comes behind a render that may never end.
  return new Promise((resolve, reject) => {
    const abort = () => !started && reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    turn.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

const diagramZoom = { min: 0.5, max: 4, step: 0.5 } as const;

function zoomDiagram(zoom: number, dir: -1 | 1): number {
  const { min, max, step } = diagramZoom;
  return Math.min(max, Math.max(min, Math.round((zoom + dir * step) / step) * step));
}

/** How a code block shows, or null when it draws no diagram (it isn't in Mermaid). */
mermaid.codePreviewOf = codePreviewOf;

/** A diagram's size in its own units, from its `viewBox`, or as drawn when it has none. */
mermaid.diagramSize = diagramSize;

/** How far a diagram zooms when expanded: from half to four times the size that fits, a half at a time. */
mermaid.diagramZoom = diagramZoom;

/**
 * Save a drawn diagram of `view` as `name` (default `"diagram"`), as an SVG, PNG or JPEG
 * (`diagramImage`). The file stays the editor's until its next download, or until it is destroyed.
 */
mermaid.download = downloadDiagram;

/**
 * Show the code, the diagram or both for the Mermaid code block at `pos` (or in the figure there), or
 * the selection's (`codeBlock.targetOf`). Fails when it shows that already, or the schema has no
 * `preview` to set (no `mermaid`).
 */
mermaid.setCodePreview = setCodePreview;

/** The zoom one step in (`1`) or out (`-1`) from `zoom`, within `mermaid.diagramZoom`. */
mermaid.zoom = zoomDiagram;
