import type * as React from "react";
import { mount } from "../frame";

// /examples/<id>/ renders every component ./<id>/*.tsx exports, each in its own box; /examples/
// lists them. The docs site imports the same files beside its prose.
const modules = import.meta.glob<Record<string, unknown>>(["./*/*.tsx"]);
const ids = [...new Set(Object.keys(modules).map((path) => path.split("/")[1]!))].sort();
const id = location.pathname.split("/")[2] ?? "";

const isComponent = (name: string, value: unknown): value is React.ComponentType => /^[A-Z]/.test(name) && typeof value === "function";

if (ids.includes(id)) {
  const files = Object.keys(modules).filter((path) => path.split("/")[1] === id);
  Promise.all(files.map((path) => modules[path]!())).then((loaded) => {
    const demos = loaded.flatMap((mod) => Object.entries(mod).filter(([name, value]) => isComponent(name, value))) as [string, React.ComponentType][];
    mount(
      <div className="flex flex-col gap-8">
        <h1 className="text-2xl font-semibold tracking-tight">{id}</h1>
        {demos.map(([name, Demo]) => (
          <div
            key={name}
            className="flex min-h-[350px] w-full flex-col items-center justify-center gap-4 rounded-xl border border-border bg-background p-4 sm:p-10"
          >
            <Demo />
          </div>
        ))}
      </div>,
    );
  });
} else {
  mount(
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Examples</h1>
      <ul className="flex flex-col gap-2 text-[15px]">
        {ids.map((example) => (
          <li key={example}>
            <a href={`/examples/${example}/`} className="underline decoration-current/30 underline-offset-4 hover:decoration-current">
              {example}
            </a>
          </li>
        ))}
      </ul>
    </div>,
  );
}
