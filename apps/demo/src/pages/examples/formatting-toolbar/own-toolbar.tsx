import { Popover } from "@base-ui/react/popover";
import { basicSetup } from "@editor-components/basic";
import { type MenuItem, markItem, union } from "@editor-components/core";
import { blockItemsOf } from "@editor-components/extensions/block-types";
import { Editor, useCommandState, useEditorState, usePortalContainer } from "@editor-components/react";
import { useMergedRef } from "@editor-components/react/utils";
import { useBubbleMenu, useBubblePlacement, useToolbar } from "@editor-components/toolbar/react";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const marks = [markItem("strong", { label: "Bold" }), markItem("em", { label: "Italic" })];

function ItemButton({ item }: { item: MenuItem }) {
  const { buttonProps } = useCommandState(item);
  return (
    <button
      {...buttonProps}
      className="rounded px-2 py-1 text-sm hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background aria-disabled:opacity-40"
    >
      {item.label}
    </button>
  );
}

function SelectionToolbar() {
  const finalFocus = useFinalFocus();
  const menu = useBubbleMenu();
  const { ref, hidesWithAnchor, ...position } = useBubblePlacement(menu);
  const popupRef = useMergedRef(menu.popupProps.ref, ref);
  const { rootProps } = useToolbar();
  const headings = useEditorState((state) =>
    blockItemsOf(state)
      .filter((item) => item.name.startsWith("heading-"))
      .slice(0, 2),
  );
  const container = usePortalContainer();
  return (
    <Popover.Root open={menu.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner {...position} className={hidesWithAnchor ? "data-anchor-hidden:invisible" : undefined}>
          <Popover.Popup
            {...menu.popupProps}
            ref={popupRef}
            initialFocus={false}
            finalFocus={finalFocus}
            className="rounded-lg border bg-popover p-1 shadow-md"
          >
            <div {...rootProps} role="toolbar" aria-label="Selection" className="flex gap-1">
              {[...marks, ...headings].map((item) => (
                <ItemButton key={item.name} item={item} />
              ))}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const extension = union(basicSetup(), editorText);

export function OwnSelectionToolbar() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Select a word to format it, or make its line a heading.</p>">
      <Editor.Content aria-label="Own toolbar" className="w-full max-w-xl rounded-lg border p-4" />
      <SelectionToolbar />
    </Editor.Root>
  );
}
