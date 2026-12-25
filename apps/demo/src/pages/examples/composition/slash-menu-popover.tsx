import { Popover } from "@base-ui/react/popover";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor, usePortalContainer } from "@editor-components/react";
import { AutocompleteMenu, useAutocompleteMenu } from "@/components/ui/autocomplete-menu";
import { type BlockCompletion, BlockRow, useSlashCompletions } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const extension = union(basicSetup(), editorText, placeholder({ text: "Type '/' for the block picker" }));

/** The `/` menu's rows in a Base UI popover of the app's: to the right of the query, under a heading of its own. */
function BlockPicker() {
  const finalFocus = useFinalFocus();
  const menu = useAutocompleteMenu();
  const container = usePortalContainer();
  return (
    <Popover.Root open={menu.open} onOpenChange={(open) => !open && menu.close()}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={menu.anchor} side="right" align="start" sideOffset={12} collisionPadding={8} className="z-50">
          {/* Focus stays in the text: the list's keys are the text's, as with any completion list. */}
          <Popover.Popup
            {...menu.popupProps}
            initialFocus={false}
            finalFocus={finalFocus}
            aria-label="Block picker"
            className="flex w-72 flex-col gap-1 rounded-xl border bg-background p-1.5 font-sans shadow-lg outline-none"
          >
            <p className="px-2 pt-1 font-medium text-muted-foreground text-xs">Insert a block</p>
            <AutocompleteMenu.List<BlockCompletion> aria-label="Blocks" className="max-h-64 p-0">
              {(option) => (
                <AutocompleteMenu.Item>
                  <BlockRow option={option} />
                </AutocompleteMenu.Item>
              )}
            </AutocompleteMenu.List>
            <AutocompleteMenu.Empty className="m-0">Nothing matches</AutocompleteMenu.Empty>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The slash menu's completions, without its menu, and the picker in their place. */
function SlashPicker() {
  useSlashCompletions();
  return (
    <AutocompleteMenu.Root trigger="/" openWhenEmpty>
      <BlockPicker />
    </AutocompleteMenu.Root>
  );
}

export function SlashMenuInPopover() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>The / menu, in a popover of the app's.</p><p></p>">
      <Editor.Content aria-label="Slash menu in a popover" className="min-h-24 w-full max-w-xl" />
      <SlashPicker />
    </Editor.Root>
  );
}
