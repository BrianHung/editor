import { Dialog } from "@base-ui/react/dialog";
import { linkAt, normalizeHref } from "@editor-components/extensions/link";
import { editLink } from "@editor-components/link-popover";
import { useEditorView, useExtension, usePortalContainer } from "@editor-components/react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";

/** What the dialog edits: the text it links, where that is, and where the link goes now. */
interface Draft {
  from: number;
  to: number;
  text: string;
  href: string;
}

const field =
  "h-9 w-full rounded-[8px] border border-(--editor-border) bg-transparent px-3 text-[15px] text-(--editor-foreground) outline-none focus:border-(--editor-focus-ring) focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--editor-focus-ring)_30%,transparent)]";
const button = "h-9 rounded-[8px] px-3 font-bold text-[15px] disabled:opacity-40";

/**
 * "Add link" as a dialog rather than a popover by the text: `editLink` (⌘K, or wherever it is bound,
 * and a toolbar's link button) opens it over the editor with the link's text and its address, the
 * selected text (or the link at the caret) filled in. Save puts the text in, linked, as one edit;
 * Cancel, the header's × or Escape leaves the text as it was. Render it inside the editor, in place of the link popover.
 */
export function LinkDialog() {
  const view = useEditorView();
  const container = usePortalContainer();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The address is what the dialog is for: it takes focus.
  const address = useRef<HTMLInputElement>(null);
  useExtension(
    useMemo(
      () =>
        editLink.handler((state, dispatch) => {
          if (!state.schema.marks.link) return false;
          if (dispatch) {
            const link = linkAt(state);
            const { from, to } = link ?? state.selection;
            setDraft({ from, to, text: state.doc.textBetween(from, to, " "), href: link?.href ?? "" });
          }
          return true;
        }),
      [],
    ),
  );
  const href = draft ? normalizeHref(draft.href) : null;
  const save = (e: FormEvent) => {
    e.preventDefault();
    const type = view?.state.schema.marks.link;
    if (!view || !draft || !href || !type) return;
    const text = draft.text || draft.href.trim();
    const end = draft.from + text.length;
    view.dispatch(view.state.tr.insertText(text, draft.from, draft.to).removeMark(draft.from, end, type).addMark(draft.from, end, type.create({ href })));
    setDraft(null);
  };
  return (
    <Dialog.Root open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Popup
          initialFocus={address}
          finalFocus={() => view?.dom ?? true}
          className="fixed top-1/2 left-1/2 z-50 w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[12px] bg-(--editor-menu-background) p-7 text-(--editor-foreground) shadow-(--editor-menu-shadow) outline-none"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <Dialog.Title className="font-bold text-[22px] leading-7">Add link</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="-my-1 -mr-2 flex size-9 flex-none items-center justify-center rounded-[8px] text-(--editor-muted) outline-none hover:bg-(--editor-menu-highlight) hover:text-(--editor-foreground) focus-visible:shadow-[0_0_0_2px_var(--editor-focus-ring)]"
            >
              <EditorIcons.close aria-hidden className="size-4" />
            </Dialog.Close>
          </div>
          <form onSubmit={save} className="flex flex-col gap-4">
            <label className="flex flex-col gap-2 font-bold text-[15px]">
              Text
              <input className={field} value={draft?.text ?? ""} onChange={(e) => draft && setDraft({ ...draft, text: e.target.value })} />
            </label>
            <label className="flex flex-col gap-2 font-bold text-[15px]">
              Link
              <input ref={address} className={field} value={draft?.href ?? ""} onChange={(e) => draft && setDraft({ ...draft, href: e.target.value })} />
            </label>
            <div className="mt-2 flex justify-end gap-3">
              <Dialog.Close className={`${button} border border-(--editor-border)`}>Cancel</Dialog.Close>
              <button type="submit" disabled={!href} className={`${button} bg-(--editor-accent) text-white`}>
                Save
              </button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
