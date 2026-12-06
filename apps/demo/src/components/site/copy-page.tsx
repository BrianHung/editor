import * as React from "react";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { ClaudeIcon, MarkdownIcon, OpenAIIcon } from "./brand-icons";
import { SFArrowLeft } from "sf-symbols-lib/monochrome/SFArrowLeft";
import { SFArrowRight } from "sf-symbols-lib/monochrome/SFArrowRight";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type DocLink, neighbors } from "@/lib/docs";
import { ButtonGroup } from "@/components/ui/button-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ITEM = "h-9 gap-2.5 rounded-md px-2.5 text-sm [&_svg]:size-4";

function CopyPage({ md, className }: { md: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);
  const markdown = React.useRef<Promise<string> | null>(null);
  const load = React.useCallback(() => (markdown.current ??= fetch(md).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status} ${md}`))))), [md]);
  React.useEffect(() => {
    load().catch(() => (markdown.current = null));
  }, [load]);

  const url = typeof location === "undefined" ? md : new URL(md, location.origin).href;
  const prompt = encodeURIComponent(`Read ${url} and help me add editor-components to my app.`);

  const copy = async () => {
    try {
      const text = load();
      // Safari needs the write started synchronously; ClipboardItem accepts the pending text
      if (typeof ClipboardItem !== "undefined" && "supports" in ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
      } else {
        await navigator.clipboard.writeText(await text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      markdown.current = null;
    }
  };

  return (
    <ButtonGroup className={cn("shrink-0", className)}>
      <Button variant="secondary" size="sm" onClick={copy} aria-live="polite" className="bg-clip-border max-sm:h-10">
        {copied ? <SFCheckmark className="size-3" /> : <SFRectangleOnRectangle className="size-[13px]" />}
        {copied ? "Copied" : "Copy Page"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="More page options"
              className="relative bg-clip-border before:absolute before:top-1/2 before:left-0 before:h-4 before:w-px before:-translate-y-1/2 before:bg-foreground/15 max-sm:size-10"
            />
          }
        >
          <SFChevronDown className="size-[9.5px]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 p-1">
          <DropdownMenuItem className={ITEM} render={<a href={md} target="_blank" rel="noreferrer" />}>
            <MarkdownIcon />
            View as Markdown
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} render={<a href={`https://chatgpt.com/?q=${prompt}`} target="_blank" rel="noreferrer" />}>
            <OpenAIIcon />
            Open in ChatGPT
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} render={<a href={`https://claude.ai/new?q=${prompt}`} target="_blank" rel="noreferrer" />}>
            <ClaudeIcon />
            Open in Claude
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}

function Neighbor({ link, rel }: { link?: DocLink; rel: "prev" | "next" }) {
  const Icon = rel === "prev" ? SFArrowLeft : SFArrowRight;
  const label = rel === "prev" ? "Previous" : "Next";
  if (!link)
    return (
      <Button variant="secondary" size="icon-sm" disabled aria-label={label} className="max-sm:size-10">
        <Icon className="size-3" />
      </Button>
    );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            href={link.href}
            rel={rel}
            aria-label={`${label}: ${link.title}`}
            className={cn(buttonVariants({ variant: "secondary", size: "icon-sm" }), "max-sm:size-10")}
          />
        }
      >
        <Icon className="size-3" />
      </TooltipTrigger>
      <TooltipContent side="bottom">{link.title}</TooltipContent>
    </Tooltip>
  );
}

export function PageHeader({ title, description, md, className }: { title: React.ReactNode; description: React.ReactNode; md?: string; className?: string }) {
  const { previous, next } = neighbors(typeof location === "undefined" ? "/" : location.pathname.replace(/index\.html$/, ""));
  const paged = previous !== undefined || next !== undefined;
  return (
    <div className={cn("grid gap-2", (md || paged) && "sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-6", className)}>
      <h1 className="scroll-m-24 text-3xl font-semibold tracking-tight">{title}</h1>
      {md || paged ? (
        <div className="mt-2 flex items-center gap-2 sm:col-start-2 sm:row-start-1 sm:mt-0.5 sm:self-start max-sm:order-last">
          {md ? <CopyPage md={md} /> : null}
          {paged ? (
            <div className="ml-auto flex gap-2">
              <Neighbor link={previous} rel="prev" />
              <Neighbor link={next} rel="next" />
            </div>
          ) : null}
        </div>
      ) : null}
      <p className="max-w-2xl text-base text-muted-foreground">{description}</p>
    </div>
  );
}
