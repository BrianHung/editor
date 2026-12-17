import type { MarkdownSerializerState } from "prosemirror-markdown";
import type { Mark, Node } from "prosemirror-model";
import type { MarkSerializerSpec, NodeSerializer } from "./rules";
import { open, type StateClass, writtenBefore } from "./syntax";

/** A mark the writer opens or closes before the child of the textblock at `index`, and whether its delimiter moves whitespace out of it. */
export interface Marker {
  mark: Mark;
  open: boolean;
  index: number;
  expels: boolean;
}

/** The writers' marks, each telling what it writes to `sink`, while one textblock is recorded. */
interface Recorder {
  marks: Record<string, MarkSerializerSpec>;
  block: Node | null;
  sink: Marker[];
  byBlock: WeakMap<Node, readonly Marker[]>;
}

const recorders = new WeakMap<Readonly<Record<string, MarkSerializerSpec>>, Recorder>();

function recorderFor(marks: Readonly<Record<string, MarkSerializerSpec>>): Recorder {
  const recorder = recorders.get(marks);
  if (recorder) return recorder;
  const made: Recorder = { marks: {}, block: null, sink: [], byBlock: new WeakMap() };
  for (const [name, spec] of Object.entries(marks)) {
    const told =
      (written: MarkSerializerSpec["open"], open: boolean): MarkSerializerSpec["open"] =>
      (state, mark, parent, index) => {
        const delimiter = typeof written === "string" ? written : written(state, mark, parent, index);
        // Read once the writer has chosen its delimiter, as it may say per run whether that moves whitespace.
        if (parent === made.block) made.sink.push({ mark, open, index, expels: !!spec.expelEnclosingWhitespace });
        return delimiter;
      };
    // Over the writer's spec rather than a copy, so what it says per run reads through.
    made.marks[name] = Object.assign(Object.create(spec), { open: told(spec.open, true), close: told(spec.close, false) });
  }
  // A writer asking from inside the recording asks with the recording's own marks.
  recorders.set(marks, made).set(made.marks, made);
  return made;
}

/**
 * The marks the writers open and close writing `block`'s inline content (with a state of class
 * `State`), in the order they write them, or null while they are being recorded (a writer asking
 * from inside the recording). The order depends on the marks alone, never on which delimiter a
 * writer chooses.
 */
export function markersOf(
  State: StateClass,
  nodes: Readonly<Record<string, NodeSerializer>>,
  marks: Readonly<Record<string, MarkSerializerSpec>>,
  options: MarkdownSerializerState["options"],
  block: Node,
): readonly Marker[] | null {
  const recorder = recorderFor(marks);
  if (recorder.block) return null;
  let markers = recorder.byBlock.get(block);
  if (!markers) {
    recorder.block = block;
    recorder.sink = [];
    try {
      new State(nodes, recorder.marks, options).renderInline(block);
    } finally {
      recorder.block = null;
    }
    recorder.byBlock.set(block, (markers = recorder.sink));
  }
  return markers;
}

/** What a delimiter stands beside, as CommonMark judges its flanking: a line's edge counts as a space; an inline node, whose writing isn't known, as `"other"`. */
export type Flank = "space" | "punctuation" | "word" | "other";

/** Punctuation as CommonMark has it. */
const PUNCTUATION = /[\p{P}\p{S}]/u;

const flankOf = (char: string): Flank => (!char || /\s/.test(char) ? "space" : PUNCTUATION.test(char) ? "punctuation" : "word");

/** What starts `child` as written, where whitespace a line starts with is written as a reference (`textWriter`). */
function startOf(parent: Node, index: number, hardBreak: string): Flank {
  const child = parent.maybeChild(index);
  if (!child) return "space";
  if (!child.isText) return "other";
  const flank = flankOf(child.text?.charAt(0) ?? "");
  const startsLine = index === 0 || parent.child(index - 1).type.name === hardBreak;
  return flank === "space" && startsLine ? "punctuation" : flank;
}

/** What ends `child` as written, where whitespace a textblock ends with is written as a reference. */
function endOf(parent: Node, index: number): Flank {
  const child = parent.child(index);
  if (!child.isText) return "other";
  const flank = flankOf(child.text?.slice(-1) ?? "");
  return flank === "space" && index === parent.childCount - 1 ? "punctuation" : flank;
}

/**
 * What the delimiters of `mark`'s run opening at `index` of `parent` will stand between, as written:
 * the opening one, `[before, after]`, and the closing one. Another mark's delimiter beside one is
 * punctuation. Null while the writers' marks are being recorded, when no delimiter's choice counts.
 */
export function delimiterFlanks(
  state: MarkdownSerializerState,
  mark: Mark,
  parent: Node,
  index: number,
): { open: [Flank, Flank]; close: [Flank, Flank] } | null {
  const { constructor: State, nodes, marks } = open(state);
  const markers = markersOf(State, nodes, marks, state.options, parent);
  if (!markers) return null;
  const hardBreak = state.options.hardBreakNodeName ?? "hard_break";
  const opened = markers.findIndex((m) => m.open && m.index === index && m.mark.eq(mark));
  const closed = markers.findIndex((m, i) => i > opened && !m.open && m.mark.eq(mark));
  const at = markers[closed]?.index ?? parent.childCount;
  const besides = (i: number, j: number) => markers[i]?.index === j;
  return {
    open: [flankOf(writtenBefore(state).slice(-1)), besides(opened + 1, index) ? "punctuation" : startOf(parent, index, hardBreak)],
    close: [besides(closed - 1, at) ? "punctuation" : endOf(parent, at - 1), besides(closed + 1, at) ? "punctuation" : startOf(parent, at, hardBreak)],
  };
}
