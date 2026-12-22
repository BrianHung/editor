import { blockHandle } from "@editor-components/block-handle";
import { union } from "@editor-components/core";
import { color } from "@editor-components/extensions/color";
import { linkPopover } from "@editor-components/link-popover";
import { math } from "@editor-components/math";
import { bubbleMenu } from "@editor-components/toolbar";
import { page, PageEditor } from "@/components/page-editor";

// Every feature's own shortcut is a named command, so a host moves any of them the same way: a
// `bind` in the extension, in place of its default keys.
const extension = union(
  page(),
  linkPopover.edit.keys(["Mod-Shift-k"]),
  blockHandle.openMenu.keys(["Mod-j"]),
  math.insertInline.keys(["Mod-Shift-m"]),
  color.toggleHighlight.keys(["Mod-Alt-h"]),
  bubbleMenu.focus.keys(["Mod-Shift-y"]),
);

export function ReboundKeysDemo() {
  return (
    <div className="w-full max-w-xl">
      <PageEditor
        className="pl-10"
        aria-label="Rebound keys"
        extension={extension}
        defaultContent="<p>⌘⇧K links, ⌘J opens the block menu, ⌘⇧M makes an equation, ⌘⌥H highlights, ⌘⇧Y goes to the toolbar.</p><p>rebind me</p>"
      />
    </div>
  );
}
