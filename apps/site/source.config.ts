import { mdxOptions } from "@brianhung/docs-ui/remark";
import { defineConfig, defineDocs, frontmatterSchema } from "fumadocs-mdx/config";
import { z } from "zod";

// Every page: the home page (index.mdx), docs/<id>/ and examples/<id>/, at the same paths.
export const docs = defineDocs({
  dir: "content",
  // `summary`: an example's line on the examples' index, where it differs from its description.
  // `async`: the collection holds frontmatter, and each page's route imports its own MDX (scripts/routes.ts).
  docs: { schema: frontmatterSchema.extend({ summary: z.string().optional() }), async: true },
});

export default defineConfig({ mdxOptions });
