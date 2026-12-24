// slack's copy of registry/link-dialog.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { link } from "@editor-components/extensions/link";
import { linkPopover } from "@editor-components/link-popover";
import { useEditorView, useExtension, usePhrase, usePortalContainer } from "@editor-components/react";
import { type ComponentProps, type FormEvent, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EditorIcons } from "@/lib/editor-icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** What the dialog edits: the text it links, where that is, and where the link goes now. */
interface Draft {
  from: number;
  to: number;
  text: string;
  href: string;
}

/** A field over your `Input`. */
const field = "h-9 border-border bg-transparent px-3 py-0 text-foreground focus-visible:ring-0 dark:bg-transparent rounded-none text-[length:15px] focus:border-[color:light-dark(#1264a3,_#1d9bd1)] focus:[box-shadow:0_0_0_3px_light-dark(#1264a3,#1d9bd1)] focus-visible:border-[color:light-dark(#1264a3,_#1d9bd1)] cn-link-dialog-field";
/** Cancel and Save over your `Button`. */
const button = "h-9 gap-0 px-3 font-bold disabled:opacity-40 rounded-none text-[length:15px] cn-link-dialog";
const cancel = cn(
  button,
  "cn-link-dialog-cancel border-border bg-transparent hover:bg-transparent dark:border-border dark:bg-transparent dark:hover:bg-transparent",
);
const save = cn(button, "border-0");

/** A labelled field of the dialog, over your `Input`. */
function LinkField({ label, ...props }: ComponentProps<typeof Input> & { label: string }) {
  const id = useId();
  return (
    <label htmlFor={id} data-slot="link-dialog-field" className="flex flex-col gap-2 font-bold text-[length:15px] leading-(--text-sm--line-height)">
      {label}
      <Input id={id} className={field} {...props} />
    </label>
  );
}

/**
 * "Add link" as a dialog rather than a popover by the text: `linkPopover.edit` (⌘K, or wherever it is bound,
 * and a toolbar's link button) opens it over the editor with the link's text and its address, the
 * selected text (or the link at the caret) filled in. Save puts the text in, linked, as one edit;
 * Cancel, the header's × or Escape leaves the text as it was. Render it inside the editor, in place of the link popover.
 */
export function LinkDialog({ className, ...props }: Omit<ComponentProps<typeof DialogPrimitive.Popup>, "children">) {
  const view = useEditorView();
  const container = usePortalContainer();
  const say = usePhrase();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The address is what the dialog is for: it takes focus.
  const address = useRef<HTMLInputElement>(null);
  useExtension(
    useMemo(
      () =>
        linkPopover.edit.handler.of((state, dispatch) => {
          if (!state.schema.marks.link) return false;
          if (dispatch) {
            const found = link.at(state);
            const { from, to } = found ?? state.selection;
            setDraft({ from, to, text: state.doc.textBetween(from, to, " "), href: found?.href ?? "" });
          }
          return true;
        }),
      [],
    ),
  );
  const href = draft ? link.normalizeHref(draft.href) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const type = view?.state.schema.marks.link;
    if (!view || !draft || !href || !type) return;
    const text = draft.text || draft.href.trim();
    const end = draft.from + text.length;
    view.dispatch(view.state.tr.insertText(text, draft.from, draft.to).removeMark(draft.from, end, type).addMark(draft.from, end, type.create({ href })));
    setDraft(null);
  };
  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
      <DialogPrimitive.Portal container={container}>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <DialogPrimitive.Popup
          initialFocus={address}
          finalFocus={() => view?.dom ?? true}
          data-slot="link-dialog"
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[min(--spacing(130),calc(100vw-(--spacing(8))))] -translate-x-1/2 -translate-y-1/2 bg-popover p-7 text-foreground outline-none rounded-[6px] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
            className,
          )}
          {...props}
        >
          <div data-slot="link-dialog-header" className="mb-5 flex items-center justify-between gap-3 [&>h2]:text-[length:22px]">
            <DialogPrimitive.Title className="font-bold text-xl leading-7">{say("Add link")}</DialogPrimitive.Title>
            <DialogPrimitive.Close
              render={<Button variant="ghost" />}
              aria-label={say("Close")}
              className="-my-1 -mr-2 size-9 flex-none border-0 p-0 text-muted-foreground hover:text-foreground focus-visible:ring-0 rounded-[4px] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] focus-visible:[box-shadow:0_0_0_2px_light-dark(#1264a3,#1d9bd1)] cn-link-dialog-close"
            >
              <EditorIcons.close aria-hidden className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <LinkField label={say("Text")} value={draft?.text ?? ""} onChange={(e) => draft && setDraft({ ...draft, text: e.target.value })} />
            <LinkField label={say("Link")} ref={address} value={draft?.href ?? ""} onChange={(e) => draft && setDraft({ ...draft, href: e.target.value })} />
            <div className="mt-2 flex justify-end gap-3">
              <DialogPrimitive.Close render={<Button variant="outline" />} className={cancel}>
                {say("Cancel")}
              </DialogPrimitive.Close>
              <Button type="submit" disabled={!href} className={save}>
                {say("Save")}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
