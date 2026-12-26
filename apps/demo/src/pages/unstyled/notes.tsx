import { autocompletion, type Completion, type CompletionSource } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";

// A block for the line: the typed `/query` deleted and the line's type set, in one step.
const block = (label: string, type: string, attrs?: Record<string, unknown>): Completion => ({
  label,
  apply: (view, _completion, from, to) => {
    const node = view.state.schema.nodes[type];
    if (!node) return;
    const tr = view.state.tr.delete(from, to);
    const at = tr.mapping.map(from);
    view.dispatch(tr.setBlockType(at, at, node, attrs));
  },
});
const blocks = [block("Heading 1", "heading", { level: 1 }), block("Heading 2", "heading", { level: 2 }), block("Text", "paragraph")];

const slash: CompletionSource = (context) => {
  const at = context.trigger("/");
  return at && { from: at.from, queryFrom: at.queryFrom, options: blocks, validFor: /^\w*$/ };
};

const extension = [basicSetup(), autocompletion({ sources: [slash] })];

/** The list, under the `/` where it was typed. Focus stays in the text: the keys move through the list from there. */
function SlashMenu() {
  const list = useAutocomplete();
  const box = list.open ? list.anchor?.getBoundingClientRect() : undefined;
  if (!box) return null;
  return (
    <div {...list.popupProps} style={{ position: "absolute", top: box.bottom + window.scrollY + 4, left: box.left + window.scrollX }}>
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
    </div>
  );
}

export function Notes({ defaultContent = "<p>Type here, or / for a block.</p>" }: { defaultContent?: string }) {
  return (
    <Editor.Root extensions={extension} defaultContent={defaultContent}>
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
  );
}
