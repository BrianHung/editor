// `.source/server.ts` without the pages' bodies: the page tree, the sidebar and the titles need
// only frontmatter, and Next bundles every client component a route can reach, `import()` included.
// Each page's route imports its own MDX (scripts/routes.ts), so its JavaScript holds its own demos.
module.exports = function frontmatterOnly(source) {
  return source.replace(/\(\) => import\("[^"]+"\)/g, '() => Promise.reject(new Error("A page imports its own MDX: see scripts/routes.ts"))');
};
