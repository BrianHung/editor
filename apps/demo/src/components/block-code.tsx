// A registry block's code as shadcn's blocks page shows it: the command that adds it, then its files
// in a list beside the open one. The gallery and the home page share it; the docs site too, through a
// relative import, as it has its own showcase.
import * as React from "react";
import { CodeBlock, CopyButton } from "@/components/showcase";
import { cn } from "@/lib/utils";
import type { BlockFile } from "@/styles";

/** `npx shadcn@latest add @editor/<block>`, with Copy. */
export function InstallCommand({ command, className }: { command: string; className?: string | undefined }) {
  return (
    <div className={cn("flex h-9 min-w-0 items-center gap-2 rounded-md border border-border bg-code pr-1 pl-3", className)}>
      <code className="min-w-0 flex-1 truncate font-mono text-xs">{command}</code>
      <CopyButton text={command} />
    </div>
  );
}

/** The block's files, its main one open first; a narrow screen lists them above the code. */
export function BlockCode({ files }: { files: readonly BlockFile[] }) {
  const [name, setName] = React.useState(files[0]?.name);
  const file = files.find((f) => f.name === name) ?? files[0];
  if (!file) return null;
  return (
    // Code and its file names read left to right on a right-to-left page, as the editor's code blocks do.
    <div dir="ltr" className="flex max-h-[520px] min-h-0 border-t border-border bg-code max-md:flex-col">
      <nav aria-label="Files" className="flex flex-none flex-col gap-px overflow-auto border-border p-2 max-md:border-b md:w-56 md:border-r">
        {files.map((f) => (
          <button
            key={f.name}
            type="button"
            aria-current={f === file ? "true" : undefined}
            onClick={() => setName(f.name)}
            className="truncate rounded-md px-2 py-1 text-left font-mono text-muted-foreground text-xs hover:bg-muted hover:text-foreground aria-current:bg-muted aria-current:text-foreground"
          >
            {f.name.split("/").at(-1)}
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-10 flex-none items-center gap-2 border-b border-border pr-1.5 pl-4">
          <span className="truncate font-mono text-muted-foreground text-xs">{file.name}</span>
          <CopyButton text={file.code} className="ml-auto" />
        </div>
        <div className="min-h-0 overflow-auto">
          <CodeBlock code={file.code} lang={file.lang} />
        </div>
      </div>
    </div>
  );
}
