import type { LiveTokenizer } from "@pierre/highlights";

/**
 * A code block as it was last highlighted with the live tokenizer: its language and text. It rides
 * in the spec of the block's node decoration, so it maps with the decorations and a block nothing
 * touched is never looked at.
 */
export interface Block {
  readonly language: string;
  readonly text: string;
}

/** Frees the Wasm of the tokenizers of states nothing holds any more, when no view did. */
const unreachable = new FinalizationRegistry<Map<LiveTokenizer, Block>>((owners) => {
  for (const live of owners.keys()) live.dispose();
});

/**
 * An editor's live tokenizers, each held for the `Block` whose text it has. A tokenizer is a cache,
 * as CodeMirror's parse context is beside the immutable tree its state keeps: highlighting a block
 * takes the tokenizer from the block it last saw, sends it the edit, and gives it to the block it
 * made. A state whose tokenizer went to another (a dry run, a state never shown) finds none and
 * makes a new one, so no state reads a tokenizer out of step with its text.
 */
export class Tokenizers {
  private held = new WeakMap<Block, LiveTokenizer>();
  private owners = new Map<LiveTokenizer, Block>();

  constructor() {
    unreachable.register(this, this.owners);
  }

  take(block: Block): LiveTokenizer | undefined {
    const live = this.held.get(block);
    if (live) {
      this.held.delete(block);
      this.owners.delete(live);
    }
    return live;
  }

  give(block: Block, live: LiveTokenizer) {
    this.held.set(block, live);
    this.owners.set(live, block);
  }

  /** Free the Wasm of every tokenizer whose block isn't in `keep`. */
  release(keep: ReadonlySet<Block>) {
    for (const [live, block] of this.owners) {
      if (keep.has(block)) continue;
      live.dispose();
      this.owners.delete(live);
      this.held.delete(block);
    }
  }

  get size() {
    return this.owners.size;
  }
}
