// linear's copy of registry/page-link-address.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { link } from "@editor-components/extensions/link";
import { keepFocus, useEditorView, usePhrase } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { openLink } from "@/registry/styles/linear/link-popover";
import type { LinkPreviewTarget } from "@/registry/styles/linear/link-preview";
import { cn } from "@/lib/utils";

/** A link's card: its address, shown under a link the pointer rests on. */
export const linkAddress = (target: LinkPreviewTarget) => target.kind === "link" && <LinkAddress href={target.href} from={target.from} />;

/** Where the link to `href` nearest `pos` starts: the card is kept per address, and the text may have moved since it was made. */
function linkNear(doc: Node, href: string, pos: number): number | null {
  let found: number | null = null;
  doc.descendants((node, at) => {
    if (
      node.isText &&
      node.marks.some((mark) => mark.type.name === "link" && link.attrsOf(mark).href === href) &&
      (found === null || Math.abs(at - pos) < Math.abs(found - pos))
    )
      found = at;
  });
  return found;
}

/** A small button over your ghost `Button`, in the toolbar's hover color. */
const button =
  "h-6 flex-none gap-1 border-0 px-1 font-normal text-[length:inherit] hover:text-popover-foreground rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] cn-page-link-address";

/** The address, Copy and Edit, which puts the cursor in the link and opens its field (⌘K's). */
function LinkAddress({ href, from }: { href: string; from: number }) {
  const view = useEditorView();
  const [copied, setCopied] = useState(false);
  const say = usePhrase();
  const edit = () => {
    const at = view && linkNear(view.state.doc, href, from);
    if (!view || at === null) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + 1)));
    // Once this click is over: the field would take it for a press outside it, and lose its focus.
    setTimeout(() => !view.isDestroyed && openLink(view));
  };
  return (
    <p data-slot="page-link-address" className="flex min-w-0 items-center gap-1 text-[light-dark(lch(40_1_282),lch(64.714_1.425_272))]">
      <EditorIcons.open aria-hidden className="size-3.5 flex-none" />
      <span className="min-w-0 flex-1 truncate">{href}</span>
      <Button
        variant="ghost"
        aria-label={say(copied ? "Copied" : "Copy link")}
        onMouseDown={keepFocus()}
        onClick={() => void navigator.clipboard?.writeText(href).then(() => setCopied(true))}
        className={button}
      >
        {copied ? <EditorIcons.check aria-hidden className="size-3.5" /> : <EditorIcons.copy aria-hidden className="size-3.5" />}
      </Button>
      <Button
        variant="ghost"
        aria-label={say("Edit link")}
        onMouseDown={keepFocus()}
        onClick={edit}
        className={cn(button, "cn-page-link-address-menu-foreground text-popover-foreground")}
      >
        {say("Edit")}
      </Button>
    </p>
  );
}
