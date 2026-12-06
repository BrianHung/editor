// A page's MDX, compiled by fumadocs-mdx: its body, frontmatter and "On this page" list.
declare module "*.mdx?collection=docs" {
  import type { TOCItemType } from "fumadocs-core/toc";
  import type { MDXContent } from "mdx/types";
  const Content: MDXContent;
  export default Content;
  export const toc: TOCItemType[] | ((props: object) => TOCItemType[]);
  export const frontmatter: Record<string, unknown>;
}
