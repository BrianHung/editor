import { mdxOptions } from "@brianhung/docs-ui/remark";
import { defineConfig, defineDocs, frontmatterSchema } from "fumadocs-mdx/config";

// Every page: the home page (index.mdx) and docs/<id>/, at the same paths.
export const docs = defineDocs({
  dir: "content",
  // `async`: the collection holds frontmatter, and each page's route imports its own MDX (scripts/routes.ts).
  docs: { schema: frontmatterSchema, async: true },
});

export default defineConfig({ mdxOptions });
