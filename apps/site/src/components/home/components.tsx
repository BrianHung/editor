import {
  AttrTable,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  DefList,
  H2,
  H3,
  H4,
  PackageManagers,
  PropsTable,
  Step,
  Steps,
  TabPanel,
  TabPanels,
} from "@brianhung/docs-ui";
import { components, type HeadingProps, slug } from "@brianhung/docs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import * as React from "react";
import { PreRelease } from "@/components/pre-release";
import { cn } from "@/lib/utils";
import { COMPONENTS, docPage } from "@/lib/source";

function ComponentLinks() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {COMPONENTS.map((c) => (
        <Link key={c.id} href={c.href} className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Card size="sm" className="h-full bg-background transition-colors group-hover:bg-accent/50">
            <CardHeader>
              <CardTitle className="text-sm">{c.title}</CardTitle>
              <CardDescription className="text-[13px] leading-5">{docPage(c.id).data.description}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}

const Subsection = ({ id, children }: HeadingProps) => <H3 id={id ?? slug(children)}>{children}</H3>;
const Part = ({ id, children }: HeadingProps) => <H4 id={id ?? slug(children)}>{children}</H4>;

// Each heading and what follows it, up to the next one. A server component, so the children are the
// page's elements as MDX made them, headings included.
function chunks(nodes: React.ReactNode[], heading: React.ElementType) {
  const starts = nodes.flatMap((node, i) => (React.isValidElement(node) && node.type === heading ? [i] : []));
  return {
    intro: starts.length ? nodes.slice(0, starts[0]) : nodes,
    chunks: starts.map((start, i) => ({ key: start, nodes: nodes.slice(start, starts[i + 1]) })),
  };
}

function Section({ className, children }: { className?: string; children: React.ReactNode }) {
  const groups = chunks(React.Children.toArray(children), Subsection);
  return (
    <section className={cn("flex flex-col gap-5", className)}>
      {groups.chunks.length ? (
        <>
          <div className="flex flex-col gap-3">{groups.intro}</div>
          {groups.chunks.map((group) => {
            const members = chunks(group.nodes, Part);
            return (
              <section key={group.key} className="flex flex-col gap-4 [&>h3+p]:-mt-1">
                {members.intro}
                {members.chunks.map((part) => (
                  <section key={part.key} className="flex flex-col gap-4 pt-4 [&>h4+p]:-mt-1">
                    {part.nodes}
                  </section>
                ))}
              </section>
            );
          })}
        </>
      ) : (
        groups.intro
      )}
    </section>
  );
}

export const homeComponents: MDXComponents = {
  ...components,
  h2: ({ id, children }: HeadingProps) => <H2 id={id ?? slug(children)}>{children}</H2>,
  h3: Subsection,
  h4: Part,
  Section,
  ComponentLinks,
  PropsTable,
  AttrTable,
  DefList,
  Steps,
  Step,
  TabPanels,
  TabPanel,
  PackageManagers,
  PreRelease,
};
