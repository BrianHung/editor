import { remarkCode } from "@brianhung/docs-ui/remark";
import { slugify } from "@brianhung/docs-ui/slug";
import { remarkGfm } from "fumadocs-core/mdx-plugins";
import { defineConfig, defineDocs, frontmatterSchema } from "fumadocs-mdx/config";
import { z } from "zod";

// Every page: the home page (index.mdx), docs/<id>/ and examples/<id>/, at the same paths.
export const docs = defineDocs({
  dir: "content",
  // `summary`: an example's line on the examples' index, where it differs from its description.
  // `async`: the collection holds frontmatter, and each page's route imports its own MDX (scripts/routes.ts).
  docs: { schema: frontmatterSchema.extend({ summary: z.string().optional() }), async: true },
});

export default defineConfig({
  mdxOptions: {
    // The site's code blocks are its own `<Code>` (highlighted in the browser, as before), so no Shiki.
    rehypeCodeOptions: false,
    // Headings slugged as the site always has; no GFM, images, npm or code-tab rewrites: the pages are
    // written in plain MDX.
    remarkHeadingOptions: { slug: (_root, _heading, text) => slugify(text) },
    remarkImageOptions: false,
    remarkCodeTabOptions: false,
    remarkNpmOptions: false,
    remarkPlugins: (plugins) => [...plugins.filter((p) => p !== remarkGfm), remarkCode],
  },
});
