// A Markdown table in a page (`| a | b |`) is built as a <table>, not a paragraph of pipes: GFM is
// in the site's MDX (source.config.ts). Run after `next build`, on the recipes page, whose tables list them.
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../.next/server/app/docs/recipes.html", import.meta.url), "utf8");
const tables = html.match(/<table[\s>]/g)?.length ?? 0;
if (!tables || /<p[^>]*>\s*\|/.test(html)) {
  console.error("/docs/recipes/ draws its Markdown tables as text: is remark-gfm in source.config.ts?");
  process.exit(1);
}
console.log(`/docs/recipes/ draws its Markdown tables as ${tables} <table>s`);
