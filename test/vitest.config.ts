import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vitest/config";
import { sharedConfig } from "../vitest.shared";

const registry = fileURLToPath(new URL("../apps/demo/registry/", import.meta.url));
const demo = fileURLToPath(new URL("../apps/demo/src/", import.meta.url));

/** The registry's files import each other as they will once installed, `@/components/…` and `@/lib/…`, as the demo resolves them. */
const components: Plugin = {
  name: "registry-components",
  resolveId(id) {
    const part = /^@\/(?:components\/(?:ui\/)?|lib\/)([\w-]+)$/.exec(id)?.[1];
    const file = part && [`${registry}${part}.tsx`, `${registry}${part}.ts`].find((path) => existsSync(path));
    if (file) return file;
    if (id.startsWith("@/")) return this.resolve(`${demo}${id.slice(2)}`);
  },
};

export default sharedConfig({ plugins: [components], test: { environment: "jsdom" } });
