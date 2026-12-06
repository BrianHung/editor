import * as React from "react";
import type { Lang, RegisteredHighlighter } from "@pierre/highlights";
import { pierreLanguage } from "@editor-components/code-highlights/languages";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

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

export function Code({ children, title, lang = "tsx" }: { children: string; title?: string; lang?: Lang }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-code">
      <figcaption className="flex h-10 items-center gap-2 border-b border-border pr-1.5 pl-4 text-[13px] text-muted-foreground">
        <span className="truncate">{title ?? lang}</span>
        <CopyButton text={children} className="ml-auto" />
      </figcaption>
      <CodeBlock code={children} lang={lang} />
    </figure>
  );
}
