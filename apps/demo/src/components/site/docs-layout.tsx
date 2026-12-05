import * as React from "react";
import { DOC_GROUPS, type DocGroup } from "@/lib/docs";
import { EXAMPLES } from "@/lib/examples";
import { cn } from "@/lib/utils";
import { TableOfContents } from "./toc";

export const SIDEBAR: DocGroup[] = [...DOC_GROUPS, { label: "Examples", links: EXAMPLES.map((e) => ({ id: e.id, title: e.title, href: e.href })) }];

const here = () => (typeof location === "undefined" ? "" : location.pathname.replace(/index\.html$/, ""));

/** The docs' pages by group, the current one marked. The header's menu shows the same list on phones. */
export function DocsNav({ className, linkClassName }: { className?: string; linkClassName?: string }) {
  const current = here();
  return (
    <nav aria-label="Docs" className={cn("flex flex-col gap-6", className)}>
      {SIDEBAR.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <p className="flex h-8 items-center px-2 text-xs font-medium text-muted-foreground">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.links.map((link) => {
              const active = link.href === current;
              return (
                <li key={link.id}>
                  <a
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-[30px] w-fit items-center rounded-md border border-transparent px-2 text-[0.8rem] font-medium text-foreground/80 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-foreground",
                      linkClassName,
                    )}
                  >
                    {link.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * The docs' three columns: the pages on the left from `lg`, the content, and "On this page" on the
 * right from `xl`. Below `lg` the pages are in the header's menu.
 */
export function DocsLayout({ toc = false, children }: { toc?: boolean; children: React.ReactNode }) {
  const content = React.useRef<HTMLElement>(null);
  // A docs page renders after its module loads, past the browser's own jump to the URL's #section
  React.useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <div className="flex items-start lg:pl-2">
      <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-64 shrink-0 overflow-y-auto overscroll-contain pt-8 pb-10 pl-2 [scrollbar-width:thin] lg:block">
        <DocsNav />
      </aside>
      <main ref={content} className="mx-auto w-full max-w-3xl min-w-0 flex-1 px-4 pt-8 sm:px-6 lg:pt-10">
        {children}
      </main>
      {toc ? (
        <aside className="sticky top-16 hidden w-64 shrink-0 xl:block">
          <div className="pt-10 pr-6">
            <TableOfContents root={content} />
          </div>
        </aside>
      ) : (
        <div aria-hidden className="hidden w-64 shrink-0 xl:block" />
      )}
    </div>
  );
}
