import { showBlockMenu } from "@editor-components/block-handle";
import { union } from "@editor-components/core";
import { toggleHighlight } from "@editor-components/extensions/color";
import { editLink } from "@editor-components/link-popover";
import { makeInlineMath } from "@editor-components/math";
import { focusToolbar } from "@editor-components/toolbar";
import { definePage, PageEditor } from "@/components/page-editor";

// Every feature's own shortcut is a named command, so a host moves any of them the same way: a
// `bind` in the extension, in place of its default keys.
const extension = union(
  definePage(),
  editLink.bind(["Mod-Shift-k"]),
  showBlockMenu.bind(["Mod-j"]),
  makeInlineMath.bind(["Mod-Shift-m"]),
  toggleHighlight.bind(["Mod-Alt-h"]),
  focusToolbar.bind(["Mod-Shift-y"]),
);

export function ReboundKeysDemo() {
  return (
    <div className="w-full max-w-xl">
      <PageEditor
        className="pl-10"
        label="Rebound keys"
        extension={extension}
        defaultContent="<p>⌘⇧K links, ⌘J opens the block menu, ⌘⇧M makes an equation, ⌘⌥H highlights, ⌘⇧Y goes to the toolbar.</p><p>rebind me</p>"
      />
    </div>
  );
}
