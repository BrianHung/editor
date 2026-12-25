import { Popover } from "@base-ui/react/popover";
import { autocompletion, type Completion, type CompletionSource } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { basicSetup } from "@editor-components/basic";
import { setBlockType } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { usePortalContainer } from "@editor-components/react/utils";
import { Toolbar } from "@editor-components/toolbar/react";
import { useFinalFocus } from "@/components/ui/editor-popover";

const block = (label: string, type: string, attrs?: Record<string, unknown>): Completion => ({
  label,
  apply: (view, _completion, from, to) => {
    view.dispatch(view.state.tr.delete(from, to));
    setBlockType(type, attrs)(view.state, view.dispatch);
  },
});
const blocks = [block("Heading 1", "heading", { level: 1 }), block("Heading 2", "heading", { level: 2 }), block("Text", "paragraph")];

const slash: CompletionSource = (context) => {
  const at = context.trigger("/");
  return at && { from: at.from, queryFrom: at.queryFrom, options: blocks, validFor: /^\w*$/ };
};

const extension = [basicSetup(), autocompletion({ sources: [slash] })];

function SlashMenu() {
  const finalFocus = useFinalFocus();
  const list = useAutocomplete();
  const container = usePortalContainer();
  return (
    <Popover.Root open={list.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={list.anchor} side="bottom" align="start">
          <Popover.Popup {...list.popupProps} initialFocus={false} finalFocus={finalFocus}>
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
