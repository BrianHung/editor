// Vite's eager `import.meta.glob(pattern, { eager: true, query, import })`, for webpack: the files the
// pattern matches when the module is built, as static imports. editor-components' gallery looks
// (`apps/demo/src/styles/index.ts`) read their sources this way.
const { globSync } = require("node:fs");
const path = require("node:path");

const CALL = /import\.meta\.glob(?:<[^>]*>)?\(\s*(["'])([^"']+)\1\s*,\s*(\{[^}]*\})\s*\)/g;

module.exports = function glob(source) {
  const dir = path.dirname(this.resourcePath);
  const imports = [];
  const out = source.replace(CALL, (_, _q, pattern, options) => {
    if (!/eager:\s*true/.test(options)) throw new Error(`glob loader: only eager globs (${pattern})`);
    const query = /query:\s*["']([^"']+)["']/.exec(options)?.[1] ?? "";
    const named = /import:\s*["']([^"']+)["']/.exec(options)?.[1];
    const base = pattern.slice(0, pattern.search(/[*{]/));
    this.addContextDependency(path.resolve(dir, base));
    const entries = globSync(pattern, { cwd: dir })
      .sort()
      .map((file) => {
        const key = file.startsWith(".") ? file : `./${file}`;
        const id = `__glob_${imports.length}`;
        imports.push(named === "default" || !named ? `import ${id} from ${JSON.stringify(key + query)};` : `import { ${named} as ${id} } from ${JSON.stringify(key + query)};`);
        return `${JSON.stringify(key)}: ${id}`;
      });
    return `{ ${entries.join(", ")} }`;
  });
  return `${imports.join("\n")}\n${out}`;
};
