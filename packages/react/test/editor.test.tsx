import { docOf, stateOf } from "@editor-components/test-utils";
import { useOwnedState } from "@editor-components/test-utils/react";
import {
  Command,
  Compartment,
  createState,
  type EditorMode,
  StateEffect,
  type Extension,
  Facet,
  isActive,
  keymap,
  plugin,
  Prec,
  undo,
} from "@editor-components/core";

import { bold } from "@editor-components/extensions/bold";
import { history } from "@editor-components/extensions/history";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { basicSetup } from "@editor-components/basic";
import { StrictMode, startTransition, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { ProseMirror, useNodePos } from "@handlewithcare/react-prosemirror";
import { type EditorState, Plugin, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Schema } from "prosemirror-model";
import { afterEach, expect, test, vi } from "vitest";
import {
  Editor,
  type NodeViewComponentProps,
  useCommand,
  useCommandEffect,
  useCompartment,
  useEditorState,
  useEditorView,
  useEffectListener,
  useExtension,
  useKeymap,
  useMode,
} from "../src";
import { nodeComponents, remoteEffect } from "@editor-components/core/binding";

afterEach(cleanup);

const extension = basicSetup();

/** A toolbar button as an app would write one: state in, command out. */
function BoldButton() {
  const on = useEditorState((state) => isActive(state, "strong"));
  const run = useCommand();
  return (
    <button type="button" aria-pressed={on} onClick={() => run(bold.toggle)}>
      Bold
    </button>
  );
}

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function App({ onDocChange }: { onDocChange?: (text: string) => void }) {
  return (
    <Editor.Root
      extensions={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello world")))}
      onDocChange={(doc) => onDocChange?.(doc.textContent)}
    >
      <Probe />
      <BoldButton />
      <Editor.Content />
    </Editor.Root>
  );
}

test("Root and Content render and expose the view", async () => {
  // Root and Content render the document, editable, and hooks hand out ProseMirror's view
  render(<App />);
  await act(async () => {});
  const content = document.querySelector("[data-slot=editor-content]")!;
  expect(content.textContent).toBe("hello world");
  expect(content.getAttribute("contenteditable")).toBe("true");
  expect(view.dom).toBe(content);
  expect(view.state.doc.textContent).toBe("hello world");
});

test("useEditorState reads and useCommand runs commands", async () => {
  // a button reads the state with useEditorState and runs a command with useCommand; changes are reported
  const changes: string[] = [];
  render(<App onDocChange={(t) => changes.push(t)} />);
  await act(async () => {});
  const button = screen.getByRole("button", { name: "Bold" });
  expect(button.getAttribute("aria-pressed")).toBe("false");

  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  await act(async () => {
    fireEvent.click(button);
  });
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(view.state.doc.toString()).toBe('doc(paragraph(strong("hello"), " world"))');
  // A mark is a change to the document; moving the selection was not.
  expect(changes).toEqual(["hello world"]);

  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 12));
  });
  expect(changes).toEqual(["hello world", "hello world!"]);
  expect(document.querySelector("[data-slot=editor-content]")!.textContent).toBe("hello world!");
});

test("a part outside Root says where it belongs", () => {
  const spy = console.error;
  console.error = () => {};
  expect(() => render(<BoldButton />)).toThrow(/inside <Editor.Root>/);
  console.error = spy;
});

const f2Seen: string[] = [];
const f2 = keymap.of({ F2: () => (f2Seen.push("F2"), true) });

function Menu() {
  useExtension(f2);
  return null;
}

function Host({ open, also = false }: { open: boolean; also?: boolean }) {
  return (
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))}>
      <Probe />
      {open && <Menu />}
      {also && <Menu />}
      <Editor.Content />
    </Editor.Root>
  );
}

test("useExtension adds while mounted, removes after the last", async () => {
  // useExtension adds an extension while a component is mounted, and takes it away when the last one that added it goes
  const press = () => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })));
  const { rerender } = render(<Host open={true} also={true} />);
  await act(async () => {});
  expect(press()).toBe(true);
  // Another component added the same extension, so it stays.
  rerender(<Host open={true} />);
  await act(async () => {});
  expect(press()).toBe(true);
  rerender(<Host open={false} />);
  await act(async () => {});
  expect(press()).toBeFalsy();
  expect(f2Seen).toEqual(["F2", "F2"]);
  // Typing still works after the plugins changed under React.
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 3));
  });
  expect(document.querySelector("[data-slot=editor-content]")!.textContent).toBe("hi!");
});

/** A control of the app's own with a shortcut while it is mounted: the latest `label` is what runs. */
function Shortcut({ label, ran, prec }: { label: string; ran: string[]; prec?: (extension: Extension) => Extension }) {
  useKeymap({ Enter: () => (ran.push(label), true), "Mod-m": () => (ran.push(`${label} ⌘M`), true) }, { prec });
  return null;
}

/** A preset's send, on Enter at its command's priority (low), and a menu's Enter at the highest, open or not. */
const keymapRan: string[] = [];
const sendCommand = Command.define({ name: "send", keys: ["Enter"], fallback: () => (keymapRan.push("send"), true) });
const menuOpen = { current: false };
const menuKeys = Prec.highest(keymap.of({ Enter: () => menuOpen.current && (keymapRan.push("menu"), true) }));
const keymapExtension = [doc(), paragraph(), sendCommand.keyBinding, menuKeys];

function KeymapHost({ shortcut, label = "picker" }: { shortcut: boolean; label?: string }) {
  return (
    <Editor.Root extensions={keymapExtension}>
      <Probe />
      <Editor.Content />
      {shortcut && <Shortcut label={label} ran={keymapRan} />}
    </Editor.Root>
  );
}

test("useKeymap binds latest commands between preset and menu", async () => {
  // useKeymap binds keys while mounted, runs the latest commands, and sits between a preset's command and a menu
  const ran = keymapRan;
  const press = (key: string, ctrlKey = false) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, ctrlKey })));
  const { rerender } = render(<KeymapHost shortcut={false} />);
  await act(async () => {});
  press("Enter");
  expect(ran).toEqual(["send"]);
  rerender(<KeymapHost shortcut={true} />);
  await act(async () => {});
  press("Enter");
  press("m", true);
  // A new label is a new command, not a new keymap: the latest runs.
  rerender(<KeymapHost shortcut={true} label="model" />);
  await act(async () => {});
  press("m", true);
  menuOpen.current = true;
  press("Enter");
  menuOpen.current = false;
  rerender(<KeymapHost shortcut={false} />);
  await act(async () => {});
  press("Enter");
  expect(press("m", true)).toBeFalsy();
  expect(ran).toEqual(["send", "picker", "picker ⌘M", "model ⌘M", "menu", "send"]);
});

/** Enter taken from the keymaps below while `blocked`, and run here otherwise. */
function Blocker({ blocked, ran }: { blocked: boolean; ran: string[] }) {
  useKeymap({ Enter: blocked ? null : () => (ran.push("own"), true) });
  return null;
}

function BlockerHost({ blocked, ran }: { blocked: boolean; ran: string[] }) {
  return (
    <Editor.Root extensions={keymapExtension}>
      <Probe />
      <Editor.Content />
      <Blocker blocked={blocked} ran={ran} />
    </Editor.Root>
  );
}

test("useKeymap follows a key switching null and command", async () => {
  const ran = keymapRan;
  ran.length = 0;
  const press = () => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter" })));
  const { rerender } = render(<BlockerHost blocked={true} ran={ran} />);
  await act(async () => {});
  press();
  rerender(<BlockerHost blocked={false} ran={ran} />);
  await act(async () => {});
  press();
  rerender(<BlockerHost blocked={true} ran={ran} />);
  await act(async () => {});
  press();
  expect(ran).toEqual(["own"]);
});

let renders = 0;
function Counted() {
  renders++;
  const on = useEditorState((state) => isActive(state, "strong"));
  return <span>{String(on)}</span>;
}

test("a part re-renders only when its reading changes", async () => {
  render(
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))}>
      <Probe />
      <Counted />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const before = renders;
  for (const ch of "abc") {
    await act(async () => {
      view.dispatch(view.state.tr.insertText(ch, 3));
    });
  }
  expect(renders).toBe(before);
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 3)));
  });
  await act(async () => {
    bold.toggle(view.state, view.dispatch);
  });
  expect(renders).toBe(before + 1);
});

const other = [doc(), paragraph()];
function Swap({ ext, open }: { ext: typeof extension; open: boolean }) {
  return (
    <Editor.Root extensions={ext} defaultContent={docOf(ext, ({ doc, p }) => doc(p("hi")))}>
      <Probe />
      {open && <Menu />}
      <Editor.Content />
    </Editor.Root>
  );
}

test("a new extension prop is ignored; useExtension works", async () => {
  // a new extension prop is not read (the editor keeps its schema and history); useExtension still works
  const { rerender } = render(<Swap ext={extension} open={false} />);
  await act(async () => {});
  const first = view;
  rerender(<Swap ext={other} open={true} />);
  await act(async () => {});
  expect(view).toBe(first);
  expect(view.state.schema.nodes.heading).toBeDefined();
  // The basic set's keys are still there alongside the menu's: the base is the one first given.
  expect(view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "b", ctrlKey: true })))).toBe(true);
  expect(view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })))).toBe(true);
});

test("in StrictMode, typing, commands and useExtension work", async () => {
  render(
    <StrictMode>
      <Host open={true} />
    </StrictMode>,
  );
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 3));
  });
  expect(document.querySelector("[data-slot=editor-content]")!.textContent).toBe("hi!");
  expect(view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })))).toBe(true);
});

/** Its text moved within the Root: a new element, and a new view on it. */
function Moving({ at }: { at: "top" | "bottom" }) {
  return (
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("")))}>
      <Probe />
      {at === "top" ? <Editor.Content key="top" /> : <Editor.Content key="bottom" />}
    </Editor.Root>
  );
}

test("a view made again for moved text still finds positions in it", async () => {
  // a Content that moves in its Root gets a new element and view; a point in the text still has a position
  const { rerender } = render(<Moving at="top" />);
  await act(async () => {});
  rerender(<Moving at="bottom" />);
  await act(async () => {});
  // The text's own element answers a position (after the paragraph), as a click below its line asks.
  const paragraph = view.dom.firstElementChild;
  if (!paragraph) throw new Error("no paragraph");
  vi.spyOn(view.dom, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 50));
  vi.spyOn(paragraph, "getClientRects").mockReturnValue([new DOMRect(0, 0, 100, 20)] as unknown as DOMRectList);
  const pointed = document.elementFromPoint;
  document.elementFromPoint = () => view.dom;
  try {
    expect(view.posAtCoords({ left: 50, top: 30 })?.pos).toBe(2);
  } finally {
    document.elementFromPoint = pointed;
  }
});

const mode = Compartment.define("mode");
const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });

function Mode({ value }: { value: string }) {
  useCompartment(
    mode,
    useMemo(() => label.of(value), [value]),
  );
  return null;
}

test("useCompartment swaps and restores a compartment", async () => {
  // useCompartment swaps what a compartment holds, and unmounting gives back the tree's
  const { rerender } = render(
    <Editor.Root extensions={[extension, mode.of(label.of("tree"))]} defaultContent="<p>hi</p>">
      <Probe />
      <Mode value="view" />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(label.get(view.state)).toBe("view");
  rerender(
    <Editor.Root extensions={[extension, mode.of(label.of("tree"))]} defaultContent="<p>hi</p>">
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(label.get(view.state)).toBe("tree");
});

function Owned({ show, value }: { show: boolean; value: string }) {
  const [initial] = useState(() => stateOf([extension, mode.of(label.of("tree"))], ({ doc, p }) => doc(p("hi"))));
  const { state, dispatchTransaction } = useOwnedState(initial);
  return (
    <ProseMirror state={state} dispatchTransaction={dispatchTransaction}>
      <Probe />
      <Editor.Content />
      {show && <Mode value={value} />}
    </ProseMirror>
  );
}

test("useCompartment swaps facet values under an app's ProseMirror", async () => {
  // under a <ProseMirror> whose state is the app's, useCompartment swaps a compartment's facet values in a transaction and gives them back
  const { rerender } = render(<Owned show value="view" />);
  await act(async () => {});
  expect(label.get(view.state)).toBe("view");
  const plugins = view.state.plugins;
  rerender(<Owned show value="comment" />);
  await act(async () => {});
  expect(label.get(view.state)).toBe("comment");
  expect(view.state.plugins).toBe(plugins);
  rerender(<Owned show={false} value="comment" />);
  await act(async () => {});
  expect(label.get(view.state)).toBe("tree");
});

test("extensions in place are read once; only a new schema warns", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const app = (schema?: Schema) => (
    <Editor.Root extensions={[basicSetup(), keymap.of({})]} schema={schema} defaultContent="<p>hi</p>">
      <Probe />
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(app());
  await act(async () => {});
  const plugins = view.state.plugins;
  rerender(app());
  rerender(app());
  await act(async () => {});
  expect(view.state.plugins).toBe(plugins);
  expect(warn).not.toHaveBeenCalled();
  rerender(app(createState(basicSetup()).schema));
  rerender(app(createState(basicSetup()).schema));
  await act(async () => {});
  expect(warn.mock.calls.filter(([message]) => String(message).includes("reads `schema` once"))).toHaveLength(1);
  warn.mockRestore();
});

test("hydration matches, then fills content outside history", async () => {
  // hydrating a server render of HTML content matches it, then fills in the content, outside the undo history
  const app = (
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello")))}>
      <Probe />
      <Editor.Content />
    </Editor.Root>
  );
  const container = document.createElement("div");
  document.body.append(container);
  // As on a server, with no DOM to parse the HTML with.
  const dom = Object.getOwnPropertyDescriptor(globalThis, "document")!;
  Object.defineProperty(globalThis, "document", { value: undefined, configurable: true });
  try {
    container.innerHTML = renderToString(app);
  } finally {
    Object.defineProperty(globalThis, "document", dom);
  }
  const errors: unknown[] = [];
  await act(async () => {
    hydrateRoot(container, app, { onRecoverableError: (error) => errors.push(error) });
  });
  expect(errors).toEqual([]);
  expect(container.querySelector("[data-slot=editor-content]")!.textContent).toBe("hello");
  expect(view.state.doc.textContent).toBe("hello");
  expect(view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "z", ctrlKey: true })))).toBeFalsy();
  container.remove();
});

let rerender: (n: number) => void = () => {};
let newest: EditorState | null = null;
const ab = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ab" }] }] };

/** A Root whose parent re-renders it on demand, reporting its newest state. */
function TransitionHost() {
  const [n, setN] = useState(0);
  rerender = setN;
  return (
    <Editor.Root
      extensions={extension}
      defaultContent={ab}
      onStateChange={(state) => {
        newest = state;
      }}
    >
      <Probe />
      <span data-n={n} />
      <Editor.Content />
    </Editor.Root>
  );
}

test("a skipped transition update doesn't lose transactions", async () => {
  // a render that skips a transition's update doesn't lose the transaction: the next applies after it
  render(<TransitionHost />);
  await act(async () => {});
  await act(async () => {
    // A transaction in a transition (react-prosemirror leaves an `async` one to React's scheduling),
    // then an urgent render of the Root before the transition's, which sees the older state. The next
    // transaction, made from the newest state, must apply to it rather than to what that render saw.
    startTransition(() => view.dispatch(view.state.tr.insertText("1", 3).setMeta("async", true)));
    flushSync(() => rerender(1));
    flushSync(() => view.dispatch(newest!.tr.insertText("2", 1)));
  });
  expect(view.state.doc.textContent).toBe("2ab1");
});

test("a stale-state transaction keeps the newest selection", async () => {
  // a transaction made from the view's older state keeps the newest selection: a caret just moved doesn't go back
  render(<App />);
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
  });
  await act(async () => {
    // The arrows move the caret (read from the DOM, dispatched), then, before a render, a plugin view
    // dispatches a change of its own state from the state the view still has: the older one.
    const older = view.state;
    view.dispatch(older.tr.setSelection(TextSelection.create(older.doc, 1)));
    view.dispatch(older.tr.setMeta("upload progress", 0.5));
  });
  expect(view.state.selection.from).toBe(1);
  // One that sets the selection itself still does.
  await act(async () => {
    const older = view.state;
    view.dispatch(older.tr.setSelection(TextSelection.create(older.doc, 3)));
  });
  expect(view.state.selection.from).toBe(3);
});

/**
 * `tr`, dispatched without react-prosemirror's flushSync (its `async` meta), so React draws it after
 * the task, as it draws what a plugin view dispatches while the view updates: what the next dispatch
 * is made from is the state before it.
 */
const later = (tr: Transaction) => tr.setMeta("async", true);

test("two undrawn transactions both land, rebased in order", async () => {
  // two transactions made before React drew the first both land, in order: the second is rebased over the first
  const changes: string[] = [];
  render(<App onDocChange={(t) => changes.push(t)} />);
  await act(async () => {});
  await act(async () => {
    // Two keys pressed before React drew the first: both made from the state the view shows.
    const older = view.state;
    view.dispatch(later(older.tr.insertText("A", 1)));
    view.dispatch(older.tr.insertText("B", 1));
  });
  expect(view.state.doc.textContent).toBe("ABhello world");
  expect(changes).toEqual(["Ahello world", "ABhello world"]);
  // Both are in the history, as one run of typing.
  await act(async () => {
    undo(view.state, view.dispatch);
  });
  expect(view.state.doc.textContent).toBe("hello world");
});

test("a stale change keeps selection, effects and meta", async () => {
  // a stale change keeps its own selection and effects, mapped, and ProseMirror's meta; one whose text went meanwhile is left out
  const typed = StateEffect.define<string>({ name: "typed" });
  const marked = StateEffect.define<number>({ name: "marked", map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)) });
  const seen: unknown[] = [];
  render(
    <Editor.Root
      extensions={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello world")))}
      onStateChange={(_state, { transactions }) =>
        seen.push(
          transactions
            .slice(0, 1)
            .flatMap((tr) => [
              StateEffect.valuesOf(tr, typed).at(-1),
              StateEffect.valuesOf(tr, marked).at(-1),
              tr.getMeta("addToHistory"),
              tr.getMeta("other"),
            ]),
        )
      }
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    const older = view.state;
    view.dispatch(later(older.tr.insertText("Oh, ", 1)));
    // Made before the first was drawn: types at "world", puts the cursor after what it typed, and
    // marks "world", whose position moves on by what the first typed. ProseMirror's metas are carried;
    // a key of its own isn't, there being no public way to list a transaction's metas.
    const tr = StateEffect.add(older.tr.insertText("big ", 7), typed.of("big"), marked.of(11)).setMeta("addToHistory", false).setMeta("other", 1);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, 11)));
  });
  expect(view.state.doc.textContent).toBe("Oh, hello big world");
  expect(view.state.selection.from).toBe(15);
  expect(seen).toEqual([
    [undefined, undefined, undefined, undefined],
    ["big", 15, false, undefined],
  ]);
  await act(async () => {
    const older = view.state;
    view.dispatch(later(older.tr.delete(1, 5)));
    // Its text deleted by the one before: nothing of it is left to apply, and its mark goes with it.
    view.dispatch(StateEffect.add(older.tr.delete(2, 4), marked.of(2)));
  });
  expect(view.state.doc.textContent).toBe("hello big world");
  expect(seen.at(-1)).toEqual([undefined, undefined, undefined, undefined]);
});

test("a stale Mod-z is dropped with a warning", async () => {
  // Mod-z pressed before React drew what was just typed: the stale undo is dropped, with a warning, and the typing stays in history
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(<App />);
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.insertText("a", 1));
  });
  await act(async () => {
    view.dispatch(later(history.isolate(view.state.tr.insertText("x", 2))));
    // The undo is made from the state the view still shows, with the history from before "x":
    // rebased, it would put that history back and lose "x" from it.
    fireEvent.keyDown(view.dom, { key: "z", ctrlKey: true });
  });
  expect(view.state.doc.textContent).toBe("axhello world");
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
  // Undo takes back "x", then "a".
  await act(async () => void undo(view.state, view.dispatch));
  expect(view.state.doc.textContent).toBe("ahello world");
  await act(async () => void undo(view.state, view.dispatch));
  expect(view.state.doc.textContent).toBe("hello world");
});

test("a transaction from an older state is dropped", async () => {
  // a transaction made from a state older than the one the view shows is dropped with a warning, not applied to the wrong text
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(<App />);
  await act(async () => {});
  const older = view.state;
  await act(async () => void view.dispatch(older.tr.insertText("A", 1)));
  await act(async () => void view.dispatch(view.state.tr.insertText("B", 1)));
  await act(async () => void view.dispatch(older.tr.insertText("C", 1)));
  expect(view.state.doc.textContent).toBe("BAhello world");
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});

test("a refused transaction changes nothing silently", async () => {
  // a transaction a plugin's filter refuses changes nothing, and nothing is reported
  const states: EditorState[] = [];
  const dropping = [extension, plugin.of(new Plugin({ filterTransaction: (tr) => !tr.getMeta("drop") }))];
  render(
    <Editor.Root extensions={dropping} defaultContent={docOf(dropping, ({ doc, p }) => doc(p("hi")))} onStateChange={(state) => states.push(state)}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.insertText("x", 1).setMeta("drop", true));
  });
  expect(view.state.doc.textContent).toBe("hi");
  expect(states).toEqual([]);
  await act(async () => {
    view.dispatch(view.state.tr.insertText("x", 1));
  });
  expect(view.state.doc.textContent).toBe("xhi");
});

const labelled = StateEffect.define<string>({ name: "labelled" });

/** Labels the editor with `text`, after each commit that changes it, and notes each label heard. */
function Labelled({ text, heard }: { text: string; heard: string[] }) {
  useCommandEffect(
    () => (state, dispatch) => {
      dispatch?.(StateEffect.add(state.tr, labelled.of(text)));
      return true;
    },
    [text],
  );
  useEffectListener(labelled, (value) => heard.push(value));
  return null;
}

test("onDocChange hears why, and cancel refuses the change", async () => {
  // a change the app cancels is not kept; one a key made says "keyboard"
  const heard: string[] = [];
  render(
    <Editor.Root
      extensions={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))}
      onDocChange={(doc, details) => {
        heard.push(details.reason);
        if (doc.textContent.includes("x")) details.cancel();
      }}
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void view.dispatch(view.state.tr.insertText("x", 1)));
  expect(view.state.doc.textContent).toBe("hi");
  await act(async () => void fireEvent.keyDown(view.dom, { key: "Enter" }));
  expect(heard).toEqual(["imperative", "keyboard"]);
  expect(view.state.doc.childCount).toBe(2);
});

test("useCommandEffect runs after commit and on deps change", async () => {
  // useCommandEffect runs the latest command after React commits, again when its deps change, and leaves focus where it is
  const heard: string[] = [];
  const outside = document.createElement("input");
  document.body.append(outside);
  outside.focus();
  const box = (text: string) => (
    <Editor.Root extensions={extension}>
      <Labelled text={text} heard={heard} />
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(box("one"));
  await act(async () => {});
  // A render with the same deps makes and runs nothing.
  rerender(box("one"));
  await act(async () => {});
  rerender(box("two"));
  await act(async () => {});
  expect(heard).toEqual(["one", "two"]);
  expect(document.activeElement).toBe(outside);
  outside.remove();
});

/** Runs `run` when `on`, nothing otherwise. */
function Runs({ on, run }: { on: boolean; run: () => boolean }) {
  useCommandEffect(() => (on ? run : null), [on, run]);
  return null;
}

test("useCommandEffect skips null, and runs once the view draws", async () => {
  const run = vi.fn(() => true);
  const { rerender, unmount } = render(
    <Editor.Root extensions={extension}>
      <Runs on={false} run={run} />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(run).not.toHaveBeenCalled();
  rerender(
    <Editor.Root extensions={extension}>
      <Runs on run={run} />
      <Editor.Content />
    </Editor.Root>,
  );
  expect(run).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {});
  expect(run).toHaveBeenCalledTimes(1);
});

test("Content draws what editing needs, with no stylesheet", async () => {
  // what ProseMirror needs of the text's element is on it, under the style an app passes
  render(
    <Editor.Root extensions={extension}>
      <Editor.Content style={{ whiteSpace: "break-spaces" }} className="prose" />
    </Editor.Root>,
  );
  await act(async () => {});
  const content = document.querySelector<HTMLElement>("[data-slot=editor-content]");
  expect(content?.style.whiteSpace).toBe("break-spaces");
  expect(content?.style.overflowWrap).toBe("break-word");
  expect(content?.className).toContain("prose");
});

/** A rule drawn by React that reads its own node from the editor's state by its position. */
function Rule({ nodeProps: _, ...props }: NodeViewComponentProps) {
  const pos = useNodePos();
  const name = useEditorState((state) => state.doc.nodeAt(pos)?.type.name);
  return <hr {...props} data-name={name} />;
}

test("a node view reads the state it is drawn for", async () => {
  // a node view reads the state it is drawn for: a block added past the old document's end finds itself
  render(
    <Editor.Root extensions={[extension, nodeComponents.of({ horizontal_rule: Rule })]} defaultContent="<p>a</p>">
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const { schema } = view.state;
  // A paste of a line and a rule: the rule's position is past the end of the document before it.
  const pasted = [schema.nodes.paragraph!.create(null, schema.text("bc")), schema.nodes.horizontal_rule!.create()];
  await act(async () => void view.dispatch(view.state.tr.insert(view.state.doc.content.size, pasted)));
  expect(document.querySelector("hr")?.getAttribute("data-name")).toBe("horizontal_rule");
});

let shownMode = "";
function ModeProbe() {
  shownMode = useMode();
  return null;
}

test("the mode prop makes view and comment read-only", async () => {
  // the mode prop: view and comment are read-only and say so, a remote edit still arrives, and the mode changes while it runs
  const changes: string[] = [];
  const page = (m: EditorMode) => (
    <Editor.Root
      extensions={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello")))}
      mode={m}
      onDocChange={(doc) => changes.push(doc.textContent)}
    >
      <Probe />
      <ModeProbe />
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(page("view"));
  await act(async () => {});
  const content = document.querySelector("[data-slot=editor-content]")!;
  expect(shownMode).toBe("view");
  expect(content.getAttribute("aria-readonly")).toBe("true");
  expect(content.getAttribute("aria-description")).toBe("Viewing only");
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 6));
  });
  expect(view.state.doc.textContent).toBe("hello");
  expect(changes).toEqual([]);
  await act(async () => {
    view.dispatch(StateEffect.add(view.state.tr.insertText("!", 6), remoteEffect.of(true)));
  });
  expect(changes).toEqual(["hello!"]);

  rerender(page("comment"));
  await act(async () => {});
  expect(shownMode).toBe("comment");
  expect(content.getAttribute("aria-description")).toBe("Commenting: select text to comment on it");

  rerender(page("edit"));
  await act(async () => {});
  expect(shownMode).toBe("edit");
  expect(content.getAttribute("contenteditable")).toBe("true");
  expect(content.hasAttribute("aria-readonly")).toBe(false);
  expect(content.hasAttribute("aria-description")).toBe(false);
  await act(async () => {
    view.dispatch(view.state.tr.insertText("?", 7));
  });
  expect(changes).toEqual(["hello!", "hello!?"]);

  // Back to the mode it mounted with.
  rerender(page("view"));
  await act(async () => {});
  expect(shownMode).toBe("view");
  expect(content.getAttribute("aria-readonly")).toBe("true");
});

/** An event for `useEffectListener`, and what its listeners heard. */
const ping = StateEffect.define<number>({ name: "ping" });
const heard: string[] = [];
function Listener({ name }: { name: string }) {
  useEffectListener(ping, (value) => heard.push(`${name} ${value}`));
  return null;
}
function ListeningHost({ name, listening }: { name: string; listening: boolean }) {
  return (
    <StrictMode>
      <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello")))}>
        <Probe />
        {listening && <Listener name={name} />}
        <Editor.Content />
      </Editor.Root>
    </StrictMode>
  );
}

test("useEffectListener hears each effect once until unmount", async () => {
  // useEffectListener hears each effect once with the latest render's listener, several dispatched in one task included, and stops on unmount
  const { rerender } = render(<ListeningHost name="a" listening />);
  await act(async () => {});
  await act(async () => {
    view.dispatch(StateEffect.add(view.state.tr, ping.of(1)));
    // A second in the same task: React draws only the newest state.
    view.dispatch(StateEffect.add(view.state.tr, ping.of(2)));
  });
  rerender(<ListeningHost name="b" listening />);
  await act(async () => {
    view.dispatch(StateEffect.add(view.state.tr.insertText("!"), ping.of(3)));
  });
  rerender(<ListeningHost name="b" listening={false} />);
  await act(async () => {
    view.dispatch(StateEffect.add(view.state.tr, ping.of(4)));
  });
  expect(heard).toEqual(["a 1", "a 2", "b 3"]);
});
