import * as React from "react";
import { SceneBoundary } from "../../components/scene-boundary";
import { mount } from "../frame";
import { ACCENTS, BASES, RADII } from "./themes";

// Every UI piece on one page, under a shadcn theme picked above it: each example of /examples/, in
// its own box. `?base=stone&accent=blue&mode=dark&radius=1rem&only=find,code-block` sets the theme and
// the examples from the address, so a screenshot run can reach each combination directly.
const lazy = import.meta.glob<Record<string, unknown>>(["../examples/*/*.tsx"]);
const idOf = (path: string) => path.split("/")[2] ?? "";
const isComponent = (name: string, value: unknown): value is React.ComponentType => /^[A-Z]/.test(name) && typeof value === "function";

const params = new URLSearchParams(location.search);
const only = params.get("only")?.split(",");
// Each module on its own, so one that throws as it loads costs only its own box.
const modules = Object.fromEntries(
  await Promise.all(
    Object.entries(lazy).map(async ([path, load]) => {
      try {
        return [path, await load()] as const;
      } catch (error) {
        console.error(path, error);
        return [path, {}] as const;
      }
    }),
  ),
);
const demos = Object.entries(modules)
  .filter(([path]) => !idOf(path).startsWith("guide-") && (!only || only.some((entry) => entry.split("/")[0] === idOf(path))))
  .sort(([a], [b]) => a.localeCompare(b))
  .flatMap(([path, mod]) =>
    Object.entries(mod).flatMap(([name, value]): [string, string, React.ComponentType][] => (isComponent(name, value) ? [[idOf(path), name, value]] : [])),
  )
  // `only=page-editor/PageEditorDemo` picks one demo of an example.
  .filter(([id, name]) => !only || only.includes(id) || only.includes(`${id}/${name}`));

interface Theme {
  base: string;
  accent: string;
  mode: "light" | "dark";
  radius: string;
}

const initial: Theme = {
  base: params.get("base") ?? "neutral",
  accent: params.get("accent") ?? "none",
  mode: params.get("mode") === "dark" ? "dark" : "light",
  radius: params.get("radius") ?? "0.625rem",
};

const css = (vars: Record<string, string>) =>
  Object.entries(vars)
    .map(([k, v]) => `--${k}: ${v};`)
    .join(" ");

function themeSheet(theme: Theme): string {
  const base = BASES[theme.base] ?? BASES.neutral;
  const accent = ACCENTS[theme.accent] ?? ACCENTS.none;
  if (!base || !accent) return "";
  return `:root:root { ${css({ ...base.light, ...accent.light })} --radius: ${theme.radius}; }
:root:root.dark { ${css({ ...base.dark, ...accent.dark })} }`;
}

function Picker<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-8 rounded-md border border-input bg-background px-2 text-foreground"
        data-picker={label.toLowerCase()}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function AllPage() {
  const [theme, setTheme] = React.useState(initial);
  React.useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", theme.mode === "dark");
    const url = new URL(location.href);
    for (const [k, v] of Object.entries(theme)) url.searchParams.set(k, v);
    history.replaceState(null, "", url);
  }, [theme]);
  const set =
    <K extends keyof Theme>(key: K) =>
    (value: Theme[K]) =>
      setTheme((t) => ({ ...t, [key]: value }));
  return (
    <div className="flex flex-col gap-6">
      <style>{themeSheet(theme)}</style>
      <div
        className="sticky top-0 z-50 -mx-4 flex flex-wrap items-center gap-4 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
        data-theme-bar
      >
        <h1 className="mr-auto text-lg font-semibold tracking-tight">All UI</h1>
        <Picker label="Base" value={theme.base} options={Object.keys(BASES)} onChange={set("base")} />
        <Picker label="Accent" value={theme.accent} options={Object.keys(ACCENTS)} onChange={set("accent")} />
        <Picker label="Mode" value={theme.mode} options={["light", "dark"] as const} onChange={set("mode")} />
        <Picker label="Radius" value={theme.radius} options={RADII} onChange={set("radius")} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {demos.map(([id, name, Demo]) => (
          <section
            key={`${id}/${name}`}
            data-demo={`${id}/${name}`}
            className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:p-6"
          >
            <h2 className="font-mono text-xs text-muted-foreground">
              {id} / {name}
            </h2>
            <div className="flex min-h-[220px] w-full flex-col items-center justify-center gap-4">
              <SceneBoundary>
                <Demo />
              </SceneBoundary>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

mount(<AllPage />, { wide: true });
