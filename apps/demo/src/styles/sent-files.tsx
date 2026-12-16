import type { SentAttachment } from "@editor-components/composer";
import type { Node } from "prosemirror-model";
import type { ReactNode } from "react";

/** Whether a sent message has text to show in a bubble: one that was only a file has none. */
export const hasText = (doc: Node | undefined) => !!doc && doc.textContent.trim() !== "";

/**
 * The files a message went with, as cards over its bubble at the end of the row, as the apps show
 * them: `icon` and its name, pasted text by its first line, and `kind` under it.
 */
export function SentFiles({
  files,
  icon,
  kind,
  className,
}: {
  files: readonly SentAttachment[] | undefined;
  icon?: ReactNode | undefined;
  kind: (file: SentAttachment) => ReactNode;
  className?: string | undefined;
}) {
  if (!files?.length) return null;
  return (
    <ul aria-label="Files sent" className="flex flex-wrap justify-end gap-2 self-end">
      {files.map((file) => {
        const name = (file.pasted && file.text?.split("\n").find((line) => line.trim())) || file.name;
        return (
          <li key={file.id} data-slot="sent-file" aria-label={name} className={className}>
            {icon}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium text-[14px] leading-5">{name}</span>
              <span className="truncate text-[12px] leading-4 opacity-60">{kind(file)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
