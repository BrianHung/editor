// What the home page and the gallery show a component with: tabs, a code block with Copy, a
// collapsed View Code, and ClientOnly. The docs site resolves `@/components/showcase` to its own
// parts with the same names and props, so these pages render in its chrome there.
import * as React from "react";
import type { Lang, RegisteredHighlighter } from "@pierre/highlights";
import { pierreLanguage } from "@editor-components/code-highlights/languages";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Tabs as TabsRoot, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Each language's lexer loads when a sample uses it, so the site never ships Pierre's whole module.
const decoder = new TextDecoder();
const highlighters = new Map<string, Promise<RegisteredHighlighter>>();
const cache = new Map<string, string>();

function highlighter(lang: string) {
  let found = highlighters.get(lang);
  if (!found) {
    found = Promise.all([
      import("@pierre/highlights/core"),
      pierreLanguage(lang),
      import("@pierre/highlights/themes/pierre-light"),
      import("@pierre/highlights/themes/pierre-dark"),
    ]).then(([core, language, light, dark]) => core.createHighlighter({ langs: [language.default], themes: [light.default, dark.default] }));
    highlighters.set(lang, found);
  }
  return found;
}

async function highlight(code: string, lang: Lang) {
  const key = `${lang}\0${code}`;
  let html = cache.get(key);
  if (html === undefined) {
    const hl = await highlighter(lang);
    html = decoder.decode(hl.codeToHtml(code, { lang, themes: { light: "pierre-light", dark: "pierre-dark" }, defaultColor: "light-dark()" }).slice());
    cache.set(key, html);
  }
  return html;
}

export type { Lang };

export function CodeBlock({ code, lang = "tsx", className }: { code: string; lang?: Lang; className?: string }) {
  const text = code.trim();
  const [html, setHtml] = React.useState(() => cache.get(`${lang}\0${text}`));
  React.useEffect(() => {
    let live = true;
    highlight(text, lang).then(
      (next) => live && setHtml(next),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [text, lang]);
  // Commands wrap, so a long install URL stays in view on a phone
  const wrap = lang === "bash" || lang === "sh";
  const classes = cn(
    "overflow-x-auto font-mono text-[13px] leading-[1.7] [&_code]:font-mono [&_pre]:!bg-transparent [&_pre]:px-4 [&_pre]:py-3.5",
    wrap && "[&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]",
    className,
  );
  // Plain until its language arrives, in the same box, so nothing moves.
  if (html === undefined)
    return (
      <div className={classes}>
        <pre>
          <code>{text}</code>
        </pre>
      </div>
    );
  return (
    <div
      className={classes}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the highlighter's HTML, of the site's own code
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);
  const label = copied ? "Copied" : "Copy code";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            className={cn("text-muted-foreground max-sm:size-10", className)}
            onClick={() => {
              navigator.clipboard?.writeText(text.trim()).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              });
            }}
          />
        }
      >
        {copied ? <SFCheckmark className="size-[13px]" /> : <SFRectangleOnRectangle className="size-[14.5px]" />}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export type TabItem<T extends string> = { value: T; label: React.ReactNode };

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  label,
  className,
  size = "md",
  bordered = true,
}: {
  value: T;
  onChange: (value: T) => void;
  items: TabItem<T>[];
  label: string;
  className?: string;
  size?: "sm" | "md";
  bordered?: boolean;
}) {
  return (
    <TabsRoot value={value} onValueChange={(v) => onChange(v as T)} className={cn("max-w-full min-w-0 gap-0", !bordered && "self-stretch")}>
      <TabsList
        variant="line"
        aria-label={label}
        activateOnFocus
        className={cn(
          "max-w-full justify-start overflow-x-auto rounded-none p-0 [scrollbar-width:none] group-data-horizontal/tabs:h-auto",
          bordered ? "gap-6 pb-1 max-sm:gap-4" : size === "md" ? "gap-5" : "gap-4",
          className,
        )}
      >
        {items.map((t) => (
          <TabsTrigger
            key={t.value}
            value={t.value}
            className={cn(
              "h-auto flex-none rounded-none border-0 px-0 font-medium text-muted-foreground hover:text-foreground focus-visible:ring-0 focus-visible:outline-none focus-visible:text-foreground data-active:text-foreground dark:text-muted-foreground dark:data-active:text-foreground",
              bordered
                ? "pt-1 pb-0.5 text-base after:inset-x-0 after:bottom-[-4px] after:h-0.5"
                : cn(
                    "after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full",
                    size === "md" ? "min-h-10 pt-1 pb-2.5 text-sm" : "pt-0.5 pb-2 text-[13px] max-sm:min-h-10 max-sm:pt-3",
                  ),
            )}
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </TabsRoot>
  );
}

export function Collapsible({ lines, collapse, resetKey, children }: { lines: number; collapse: number; resetKey?: unknown; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new resetKey collapses it again
  React.useEffect(() => setOpen(false), [resetKey]);
  const collapsible = collapse > 0 && lines > collapse + 2;
  if (!collapsible) return <>{children}</>;
  return (
    <div className="relative">
      <div className={cn(!open && "overflow-hidden")} style={open ? undefined : { maxHeight: `${collapse * 1.7 * 13 + 28}px` }}>
        {children}
      </div>
      {open ? (
        <div className="flex justify-center border-t border-border py-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)} className="text-muted-foreground max-sm:h-10">
            Collapse
          </Button>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 flex h-full items-end justify-center bg-gradient-to-b from-transparent via-code/80 to-code pb-4">
          <Button variant="outline" onClick={() => setOpen(true)} className="shadow-xs max-sm:h-10">
            View Code
          </Button>
        </div>
      )}
    </div>
  );
}

/** Its children as they are: these pages render only in the browser. The docs site's renders them once hydrated. */
export const ClientOnly = ({ children }: { children: React.ReactNode }) => <>{children}</>;

/**
 * A scene, kept to itself when it throws: it says so and offers to draw it again, and every
 * other scene on the page goes on. An editor whose DOM was changed from outside it (an `execCommand`,
 * which sends no `beforeinput`) can throw as React redraws it.
 */
export class SceneBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center gap-2 text-[13px] text-muted-foreground">
        This sample stopped working.
        <Button variant="outline" size="sm" onClick={() => this.setState({ failed: false })}>
          Draw it again
        </Button>
      </div>
    );
  }
}
