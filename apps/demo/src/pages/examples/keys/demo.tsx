import { openBlockMenu } from "@editor-components/block-handle";
import { union } from "@editor-components/core";
import { toggleHighlight } from "@editor-components/extensions/color";
import { editLink } from "@editor-components/link-popover";
import { insertMathInline } from "@editor-components/math";
import { focusToolbar } from "@editor-components/toolbar";
import { definePage, PageEditor } from "@/components/page-editor";

// Every feature's own shortcut is a named command, so a host moves any of them the same way: a
// `bind` in the extension, in place of its default keys.
const extension = union(
  definePage(),
  editLink.bind(["Mod-Shift-k"]),
  openBlockMenu.bind(["Mod-j"]),
  insertMathInline.bind(["Mod-Shift-m"]),
  toggleHighlight.bind(["Mod-Alt-h"]),
  focusToolbar.bind(["Mod-Shift-y"]),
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
