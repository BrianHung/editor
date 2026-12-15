import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

// A library's `react` (Base UI's, use-sync-external-store's) is React 18 from here, as ours is.
const here = createRequire(import.meta.url);
const react = new Map(
  ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom", "react-dom/client"].map((name) => [name, pathToFileURL(here.resolve(name)).href]),
);
registerHooks({
  resolve: (specifier, context, next) => {
    const url = react.get(specifier);
    return url ? { url, format: "commonjs", shortCircuit: true } : next(specifier, context);
  },
});
