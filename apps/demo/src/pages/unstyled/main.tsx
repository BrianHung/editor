// The parts with nothing of the registry's and no CSS at all: no Tailwind, no classes, no look,
// no stylesheet. What editing needs (white-space, folds, the gap cursor) the editor sets on its
// elements. Typing, the `/` menu, the toolbar, folding, undo and focus all work; the roles and
// labels are the parts' own. e2e/unstyled.spec.ts checks it.
import { Popover } from "@base-ui/react/popover";
import { autocompletion, type Completion, type CompletionSource } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { basicSetup } from "@editor-components/basic";
import { setBlockType, union } from "@editor-components/core";
import { Editor, usePortalContainer } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { createRoot } from "react-dom/client";

const block = (label: string, type: string, attrs?: Record<string, unknown>): Completion => ({
  label,
  apply: (view, _completion, from, to) => {
    view.dispatch(view.state.tr.delete(from, to));
    setBlockType(type, attrs)(view.state, view.dispatch);
  },
});
const BLOCKS = [block("Heading 1", "heading", { level: 1 }), block("Heading 2", "heading", { level: 2 }), block("Text", "paragraph")];

const slash: CompletionSource = (context) => {
  const at = context.trigger("/");
  return at && { from: at.from, queryFrom: at.queryFrom, options: BLOCKS, validFor: /^\w*$/ };
};

const extension = union(basicSetup(), autocompletion({ sources: [slash] }));

function SlashMenu() {
  const list = useAutocomplete();
  const container = usePortalContainer();
  return (
    <Popover.Root open={list.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={list.anchor} side="bottom" align="start">
          <Popover.Popup {...list.popupProps} initialFocus={false} finalFocus={false}>
            <Autocomplete.Root value={list}>
              <Autocomplete.List aria-label="Blocks">
                {list.groups.map((group) =>
                  group.options.map(({ option, index }) => (
                    <Autocomplete.Item key={index} index={index}>
                      <Autocomplete.Label option={option} />
                    </Autocomplete.Item>
                  )),
                )}
              </Autocomplete.List>
              <Autocomplete.Status empty="No blocks" />
            </Autocomplete.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const CONTENT = `<p>Type here, or / for a block.</p><ul data-node="toggle_list"><li><p>Details</p><p>Folded away</p></li></ul>`;

function Unstyled() {
  return (
    <main>
      <h1>Unstyled</h1>
      <Editor.Root extension={extension} defaultContent={CONTENT}>
        <Toolbar.Root aria-label="Formatting">
          <Toolbar.Mark mark="strong" aria-label="Bold">
            B
          </Toolbar.Mark>
          <Toolbar.Mark mark="em" aria-label="Italic">
            I
          </Toolbar.Mark>
          <Toolbar.Block node="heading" attrs={{ level: 1 }} aria-label="Heading 1">
            H1
          </Toolbar.Block>
        </Toolbar.Root>
        <Editor.Content aria-label="Notes" />
        <SlashMenu />
      </Editor.Root>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Unstyled />);
