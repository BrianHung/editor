import * as React from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SiteHeader } from "./header";

export type Theme = "light" | "dark";

const read = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

function useTheme(): [Theme, () => void] {
  const media = React.useMemo(() => window.matchMedia("(prefers-color-scheme: dark)"), []);
  const [stored, setStored] = React.useState<Theme | null>(() => {
    const saved = read("demo:theme", "");
    return saved === "light" || saved === "dark" ? saved : null;
  });
  const [systemDark, setSystemDark] = React.useState(media.matches);
  React.useEffect(() => {
    const change = () => setSystemDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [media]);
  const theme: Theme = stored ?? (systemDark ? "dark" : "light");
  React.useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    // The browser's bar takes the page's color, the one picked here rather than the system's.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = theme === "dark" ? "#0a0a0a" : "#ffffff";
  }, [theme]);
  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    write("demo:theme", next);
    setStored(next);
  };
  return [theme, toggle];
}

export type Page = "docs" | "gallery" | "examples";

export const WIDTH = { column: "max-w-3xl", wide: "max-w-[1400px]" } as const;

if (typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)) {
  document.documentElement.classList.add("apple");
}

export function SiteShell({ page, width = "column", children }: { page: Page; width?: keyof typeof WIDTH; children: React.ReactNode }) {
  const [theme, toggleTheme] = useTheme();
  return (
    <TooltipProvider>
      <div className="flex min-h-svh flex-col">
        <SiteHeader page={page} theme={theme} onTheme={toggleTheme} />
        <div className="flex-1">{children}</div>
        <SiteFooter width={width} />
      </div>
    </TooltipProvider>
  );
}

function SiteFooter({ width }: { width: keyof typeof WIDTH }) {
  return (
    <footer className={cn("mx-auto w-full px-4 pt-24 pb-8 text-xs text-muted-foreground sm:px-6", WIDTH[width])}>
      Built on{" "}
      <a
        href="https://prosemirror.net"
        className="underline decoration-current/30 underline-offset-4 transition-colors hover:text-foreground hover:decoration-current"
      >
        ProseMirror
      </a>
      . MIT License.
    </footer>
  );
}
