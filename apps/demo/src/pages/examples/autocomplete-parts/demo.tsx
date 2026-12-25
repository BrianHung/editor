import { Popover } from "@base-ui/react/popover";
import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor, usePortalContainer } from "@editor-components/react";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const TAGS = ["design", "docs", "bug", "feature", "question", "release"];

const tags: CompletionSource = (context) => {
  const at = context.trigger("#");
  if (!at) return null;
  return { from: at.from, options: TAGS.map((tag) => ({ label: `#${tag}`, section: tag === "bug" || tag === "question" ? "Triage" : "Topics" })) };
};

const extension = union(basicSetup(), editorText, autocompletion({ sources: [tags] }));

function TagMenu() {
  const finalFocus = useFinalFocus();
  const list = useAutocomplete();
  const container = usePortalContainer();
  return (
    <Popover.Root open={list.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={list.anchor} side="bottom" align="start" sideOffset={4} className="z-50">
          <Popover.Popup
            {...list.popupProps}
            initialFocus={false}
            finalFocus={finalFocus}
            className="w-48 rounded-lg border bg-background p-1 text-sm shadow-md outline-none"
          >
            <Autocomplete.Root value={list}>
              <Autocomplete.List aria-label="Tags">
                {list.groups.map((group) => (
                  <Autocomplete.Group key={group.section?.name ?? ""}>
                    {group.section && (
                      <Autocomplete.GroupLabel className="px-2 pt-1 text-muted-foreground text-xs">{group.section.name}</Autocomplete.GroupLabel>
                    )}
                    {group.options.map(({ option, index }) => (
                      <Autocomplete.Item key={index} index={index} className="rounded px-2 py-1 data-highlighted:bg-muted">
                        <Autocomplete.Label option={option} />
                      </Autocomplete.Item>
                    ))}
                  </Autocomplete.Group>
                ))}
              </Autocomplete.List>
              <Autocomplete.Status empty="No tags" className="px-2 py-1 text-muted-foreground" />
            </Autocomplete.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function AutocompletePartsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Type # for a tag: the arrows move the highlight and Enter picks.</p>">
      <Editor.Content aria-label="Autocomplete parts demo" className="w-full max-w-xl rounded-lg border p-4" />
      <TagMenu />
    </Editor.Root>
  );
}
