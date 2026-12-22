import { docOf } from "@editor-components/test-utils";
import { createState, plugin, Prec, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Plugin, TextSelection, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { useLayoutEffect, useRef, useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { type CompletionSource, autocompletion } from "../src";
import { Autocomplete, useAutocomplete } from "../src/react";

afterEach(cleanup);
// jsdom has no layout.
Element.prototype.scrollIntoView = () => {};

const section = { name: "People" };
const people: CompletionSource = (ctx) => {
  const t = ctx.trigger("@");
  return (
    t && {
      from: t.from,
      queryFrom: t.queryFrom,
      options: [
        { label: "Ada Lovelace", section },
        { label: "Alan Turing", section },
      ],
      validFor: /^\w*$/,
    }
  );
};

let view: EditorView;
/** The menu, a list or with `columns` a grid, its options in rows of that many. */
function Menu({ columns = 1 }: { columns?: number }) {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  const list = useAutocomplete();
  if (!list.open) return null;
  return (
    <Autocomplete.Root value={list}>
      <Autocomplete.List aria-label="People" columns={columns}>
        {list.groups.map((group) => {
          const items = group.options.map(({ option, index }) => (
            <Autocomplete.Item key={option.completion.label} index={index}>
              <Autocomplete.Label option={option} />
            </Autocomplete.Item>
          ));
          return (
            <Autocomplete.Group key={group.section?.name}>
              {group.section && <Autocomplete.GroupLabel>{group.section.name}</Autocomplete.GroupLabel>}
              {columns > 1 ? <Autocomplete.Row>{items}</Autocomplete.Row> : items}
            </Autocomplete.Group>
          );
        })}
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}

test.each([
  { columns: 1, list: "listbox", group: "group", option: "[role=option]" },
  { columns: 2, list: "grid", group: "rowgroup", option: "[role=row] > [role=gridcell]" },
])("the list has grouped options, active descendant and match", async ({ columns, list: role, group: groupRole, option }) => {
  // the $list the text controls has grouped options, the highlight as aria-activedescendant, and the match marked
  render(
    <Editor.Root extension={union(basicSetup(), autocompletion({ sources: [people] }))} defaultContent="<p>hi </p>">
      <Menu columns={columns} />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4))));
  // Typed one character at a time, as a person does.
  for (const ch of "@al") await act(async () => view.dispatch(view.state.tr.insertText(ch)));

  const list = document.querySelector(`[role=${role}]`)!;
  expect(view.dom.getAttribute("aria-controls")).toBe(list.id);
  const group = list.querySelector(`[role=${groupRole}]`)!;
  expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("People");
  const options = [...list.querySelectorAll(option)];
  // A prefix first, then initials.
  expect(options.map((o) => o.textContent)).toEqual(["Alan Turing", "Ada Lovelace"]);
  expect(view.dom.getAttribute("aria-activedescendant")).toBe(options[0]!.id);
  expect(options[0]!.getAttribute("aria-selected")).toBe("true");
  expect(options[0]!.querySelector("mark")?.textContent).toBe("Al");
  expect(view.dom.querySelector("[data-autocomplete-query]")?.textContent).toBe("@al");
});

test("typing a trigger under Editor.Root opens the list", async () => {
  // under Editor.Root, typing a trigger and a query opens the list with nothing dispatched while plugin views update
  // Plugin views update inside React's commit there (react-prosemirror's layout effect), where a
  // dispatch flushes a render inside the one being committed. Two plugins around autocomplete's
  // note when its view is updating; a transaction dispatched meanwhile came from its update.
  let updating = false;
  const inUpdate: Transaction[] = [];
  const mark = (on: boolean) => Prec.highest(plugin.of(new Plugin({ view: () => ({ update: () => void (updating = on) }) })));
  const errors: string[] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args.map(String).join(" ")));
  render(
    <Editor.Root
      extension={union(basicSetup(), mark(true), autocompletion({ sources: [people] }), mark(false))}
      defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p()))}
      onStateChange={(_, transactions) => void (updating && inUpdate.push(...transactions))}
    >
      <Menu />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  for (const ch of "@ad") await act(async () => view.dispatch(view.state.tr.insertText(ch)));
  spy.mockRestore();
  expect([...document.querySelectorAll("[role=option]")].map((o) => o.textContent)).toEqual(["Ada Lovelace"]);
  expect(inUpdate).toEqual([]);
  expect(errors.filter((e) => e.includes("flushSync"))).toEqual([]);
});

/** A view the app makes and owns (a composer's), its state in React. */
function Composer() {
  const [initial] = useState(() => createState(union(basicSetup(), autocompletion({ sources: [people] }))));
  const [state, setState] = useState(initial);
  const [owned, setOwned] = useState<EditorView | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(mount.current, {
      state: initial,
      dispatchTransaction: (tr) => {
        const next = made.state.apply(tr);
        made.updateState(next);
        // The view's state, not `next`: a plugin view may have dispatched while it updated.
        setState(made.state);
      },
    });
    setOwned(made);
    return () => made.destroy();
  }, [initial]);
  return (
    <>
      <div ref={mount} />
      <Editor.Provider view={owned} state={state}>
        <Menu />
      </Editor.Provider>
    </>
  );
}

test("under Editor.Provider the parts serve an app's view", async () => {
  // under Editor.Provider, the parts serve a view the app owns: @ lists people, and a click picks one
  render(<Composer />);
  await act(async () => {});
  for (const ch of "hi @al") await act(async () => view.dispatch(view.state.tr.insertText(ch)));
  const list = document.querySelector("[role=listbox]")!;
  expect(view.dom.getAttribute("aria-controls")).toBe(list.id);
  const options = [...list.querySelectorAll("[role=option]")];
  expect(options.map((o) => o.textContent)).toEqual(["Alan Turing", "Ada Lovelace"]);
  // The highlight stays on the option it was on as the list reorders under the query.
  expect(view.dom.getAttribute("aria-activedescendant")).toBe(list.querySelector("[aria-selected=true]")!.id);
  await act(async () => void fireEvent.click(options[0]!));
  expect(view.state.doc.textContent).toBe("hi Alan Turing");
  expect(document.querySelector("[role=listbox]")).toBe(null);
});
