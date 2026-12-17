import { C, P } from "@brianhung/docs-ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { preRelease } from "@/docs/release";

/** `text`'s Markdown spans that the note uses: **bold**, `code` and [links](href). Each span is unique in it, so it is its own key. */
function inline(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/)
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith("**")) return <strong key={part}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("`")) return <C key={part}>{part.slice(1, -1)}</C>;
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      return link ? (
        <Link key={part} href={link[2] as string}>
          {link[1]}
        </Link>
      ) : (
        part
      );
    });
}

/** Says the packages can't be installed yet, until `registry` in src/docs/release.ts says they can. */
export function PreRelease() {
  if (!preRelease) return null;
  return (
    <aside role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3">
      <P>{inline(preRelease)}</P>
    </aside>
  );
}
