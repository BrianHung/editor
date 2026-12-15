import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { EditorIcons } from "@/components/ui/editor-icons";

const extension = defineBasicExtension();

export function EditorIconsDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Every icon the components use, by name. Change one in editor-icons.tsx and every component follows.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <Editor.Content aria-label="Editor icons demo" />
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-1">
          {Object.entries(EditorIcons).map(([name, Icon]) => (
            <li key={name} className="flex flex-col items-center gap-1.5 rounded-editor-menu-item p-2 text-editor-menu-muted">
              <Icon className="size-5 text-editor-foreground" />
              <span className="font-mono text-[11px]">{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </Editor.Root>
  );
}
