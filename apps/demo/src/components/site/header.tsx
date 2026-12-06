import * as React from "react";
import { SFLine3Horizontal } from "sf-symbols-lib/monochrome/SFLine3Horizontal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { GitHubIcon, NpmIcon } from "./brand-icons";
import { SIDEBAR } from "./docs-layout";
import type { Page, Theme } from "./shell";

const NAV: [Page, string, string][] = [
  ["docs", "Docs", "/"],
  ["gallery", "Gallery", "/gallery/"],
  ["examples", "Examples", "/examples/"],
];

function ThemeIcon({ theme }: { theme: Theme }) {
  const id = React.useId();
  return (
    <svg viewBox="0 0 18 18" className="size-[18px]" fill="none" aria-hidden>
      <defs>
        <clipPath id={`${id}-left`}>
          <path d="M9 2a7 7 0 0 0 0 14Z" />
        </clipPath>
      </defs>
      <circle cx="9" cy="9" r="7" stroke="currentColor" strokeWidth="1.5" />
      <g clipPath={`url(#${id}-left)`} fill="currentColor">
        {[3.5, 6.25, 9, 11.75, 14.5].map((y) => (
          <rect key={y} x="1" y={y - 0.6} width="8" height="1.2" />
        ))}
      </g>
      {theme === "dark" ? <path d="M9 2a7 7 0 0 1 0 14Z" fill="currentColor" /> : null}
      <path d="M9 2v14" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IconLink({ href, label, children, className }: { href: string; label: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground max-sm:size-10", className)}
    >
      {children}
    </a>
  );
}

export function SiteHeader({ page, theme, onTheme }: { page: Page; theme: Theme; onTheme: () => void }) {
  const [menu, setMenu] = React.useState(false);
  const themeLabel = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <header className="sticky top-0 z-40 bg-background">
      <div className="flex h-16 items-center gap-1 px-4 sm:gap-2 sm:px-6">
        <MobileMenu page={page} open={menu} onOpenChange={setMenu} />
        <nav aria-label="Main" className="flex items-center gap-0.5 max-sm:hidden">
          {NAV.map(([id, label, href]) => (
            <a
              key={id}
              href={href}
              aria-current={id === page ? "page" : undefined}
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-8 px-2.5 text-sm font-medium",
                id === page ? "text-foreground" : "text-foreground/70 hover:text-foreground",
              )}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <IconLink href="https://github.com/BrianHung/editor" label="GitHub">
            <GitHubIcon />
          </IconLink>
          <IconLink href="https://www.npmjs.com/package/@editor-components/react" label="npm" className="max-sm:hidden">
            <NpmIcon />
          </IconLink>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="ghost" size="icon" onClick={onTheme} aria-label={themeLabel} className="text-muted-foreground max-sm:size-10" />}
            >
              <ThemeIcon theme={theme} />
            </TooltipTrigger>
            <TooltipContent side="bottom">{themeLabel}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}

const MENU: { label: string; links: { id: string; label: string; href: string }[] }[] = [
  { label: "Menu", links: NAV.map(([id, label, href]) => ({ id, label, href })) },
  ...SIDEBAR.map((group) => ({ label: group.label, links: group.links.map((l) => ({ id: l.id, label: l.title, href: l.href })) })),
];

function MobileMenu({ page, open, onOpenChange }: { page: Page; open: boolean; onOpenChange: (open: boolean) => void }) {
  const current = typeof location === "undefined" ? "" : location.pathname;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger render={<Button variant="ghost" className="-ml-2 h-10 gap-2 px-2 text-[15px] font-medium lg:hidden" />}>
        <SFLine3Horizontal size={16} />
        Menu
      </SheetTrigger>
      <SheetContent side="left" className="gap-0 overflow-y-auto p-0 pl-[env(safe-area-inset-left)] data-[side=left]:w-full data-[side=left]:border-r-0">
        <SheetHeader className="h-16 flex-row items-center px-4">
          <SheetTitle className="text-[15px] font-medium">Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Main" className="flex flex-col gap-8 px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
          {MENU.map((group) => (
            <div key={group.label} className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">{group.label}</p>
              {group.links.map((link) => {
                const active = group.label === "Menu" ? link.id === page : current === link.href;
                return (
                  <a
                    key={link.id}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      group.label === "Menu" ? "text-2xl font-medium tracking-tight" : "text-lg font-medium",
                      active ? "text-foreground" : "text-foreground/80 hover:text-foreground",
                    )}
                  >
                    {link.label}
                  </a>
                );
              })}
            </div>
          ))}
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Links</p>
            <a
              href="https://www.npmjs.com/package/@editor-components/react"
              target="_blank"
              rel="noreferrer"
              className="text-base text-foreground/80 hover:text-foreground"
            >
              npm
            </a>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
