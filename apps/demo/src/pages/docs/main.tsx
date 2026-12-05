import * as React from "react";
import type { MDXContent } from "mdx/types";
import { renderMdxPage } from "@/components/site/mdx";
import "@/globals.css";

// Every docs page is this entry; the path picks the page: /docs/<id>/ is ./<id>/page.mdx.
const pages = import.meta.glob<{ default: MDXContent; frontmatter: { title: string; description: string } }>("./*/page.mdx");
const id = location.pathname.split("/")[2];
const load = pages[`./${id}/page.mdx`];

if (load) load().then((page) => renderMdxPage(page, `/docs/${id}.md`, React.Fragment, "docs"));
