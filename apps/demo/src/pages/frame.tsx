import type * as React from "react";
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { PaletteStyle } from "@/components/ui/color-palette";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "@/globals.css";

// The demo app's pages: the packages and the registry at work, for the end-to-end tests and for
// trying a change. The docs site, apps/site, renders the same demos.

const dark = window.matchMedia("(prefers-color-scheme: dark)");
const theme = () => document.documentElement.classList.toggle("dark", dark.matches);
theme();
// A theme change is no motion: nothing transitions while the new colors apply, as next-themes'
// disableTransitionOnChange. Reading a style makes them apply before the rule goes.
dark.addEventListener("change", () => {
  const still = document.head.appendChild(document.createElement("style"));
  still.textContent = "*, *::before, *::after { transition: none !important; }";
  theme();
  getComputedStyle(document.documentElement).color;
  requestAnimationFrame(() => still.remove());
});
if (/Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)) document.documentElement.classList.add("apple");
// `?dir=rtl` lays every page out right to left, as a page in Arabic or Hebrew is: the editors read
// their direction from the DOM, so their arrows, handles and menus follow it.
const rtl = new URLSearchParams(location.search).get("dir") === "rtl";
if (rtl) document.documentElement.dir = "rtl";

/** This page's address in the other direction. */
function otherDirection(): string {
  const url = new URL(location.href);
  if (rtl) url.searchParams.delete("dir");
  else url.searchParams.set("dir", "rtl");
  return url.pathname + url.search + url.hash;
}

const PAGES = [
  { href: "/", label: "Home" },
  { href: "/gallery/", label: "Gallery" },
  { href: "/all/", label: "All" },
  { href: "/examples/", label: "Examples" },
];

/** Marks the page loaded once React has committed it: `data-loaded` on `<html>`, which the end-to-end tests wait for. */
function Loaded() {
  useEffect(() => {
    document.documentElement.dataset.loaded = "";
  }, []);
  return null;
}

/** Renders a page: links to the others above it, in a column (or wide, for the gallery). */
export function mount(page: React.ReactNode, { wide = false }: { wide?: boolean | undefined } = {}) {
  const here = location.pathname;
  const root = document.getElementById("root");
  if (!root) throw new Error("The page has no #root to mount in.");
  createRoot(root).render(
    // A hint shows once the pointer has rested on its button for 360ms, as in the page app the default
    // look follows, and the next one at once; each look's surfaces wait as long as its app.
    <TooltipProvider delay={360}>
      {/* The registry's colors for the whole page; each style sets its own over them. */}
      <PaletteStyle />
      {/* The gallery's 1402px leave its Notion scene's page room for the selection toolbar beside its text column (208px). */}
      <main className={cn("mx-auto w-full min-w-0 px-4 pt-6 pb-24 sm:px-6", wide ? "max-w-[1402px]" : "max-w-3xl")}>
        <nav aria-label="Demo pages" className="mb-8 flex gap-4 text-sm">
          {PAGES.map((p) => (
            <a
              key={p.href}
              href={p.href}
              aria-current={p.href === here ? "page" : undefined}
              className="text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground"
            >
              {p.label}
            </a>
          ))}
          <a href={otherDirection()} className="ms-auto text-muted-foreground hover:text-foreground">
            {rtl ? "Left to right" : "Right to left"}
          </a>
        </nav>
        {page}
      </main>
      <Loaded />
    </TooltipProvider>,
  );
}
