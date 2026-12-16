import { mdxOptions } from "@brianhung/docs-ui/remark";
import { remarkGfm } from "fumadocs-core/mdx-plugins";
import { defineConfig, defineDocs, frontmatterSchema } from "fumadocs-mdx/config";

// Every page: the home page (index.mdx) and docs/<id>/, at the same paths.
export const docs = defineDocs({
  dir: "content",
  // `async`: the collection holds frontmatter, and each page's route imports its own MDX (scripts/routes.ts).
  docs: { schema: frontmatterSchema, async: true },
});

// docs-ui's options leave out Fumadocs' GFM; the pages' `| a | b |` tables need it, so it goes back first.
export default defineConfig({
  mdxOptions: { ...mdxOptions, remarkPlugins: (plugins) => [remarkGfm, ...mdxOptions.remarkPlugins(plugins)] },
});
