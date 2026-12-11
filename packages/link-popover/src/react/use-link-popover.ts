import { indent, Priority, withPriority } from "@editor-components/core";
import { linkAt, normalizeHref, removeLink, setLink } from "@editor-components/extensions/link";
import { closeLinkEditor, closeLinkPopover, linkPopoverOf, openLinkEditor } from "@editor-components/link-popover";
import type { EditorState } from "prosemirror-state";
import { type FocusEvent as ReactFocusEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { rangeAnchor, shallowEqual, useEditable, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";

/** The link at the cursor and what can be done to it; what `LinkPopover`'s parts are built from. */
export interface UseLinkPopover {
  /** Whether the popover shows. */
  open: boolean;
  /**
   * `"view"` while the cursor rests in a link: focus stays in the text, and Tab moves it into the
   * popover. `"edit"` after ⌘K or `edit()`: the field has focus.
   */
  mode: "view" | "edit";
  /** In edit mode, the href as typed so far; in view mode, the link's. */
  href: string;
  /** The link the popover is for, or null when editing selected text that has none yet. */
  link: { from: number; to: number; href: string } | null;
  /** The typed href was submitted and isn't a link (`javascript:`, words). Typing clears it. */
  invalid: boolean;
  /** Whether the text can be changed, so Edit and Remove apply. */
  editable: boolean;
  /** The link's box, or the selection's while editing selected text. */
  anchor: VirtualAnchor | null;
  setHref: (href: string) => void;
  /**
   * Link the text to the typed href, or to `href` when given (a suggestion picked), normalized
   * (`example.com` is `https://example.com`), and give the text its focus back. An empty field
   * removes the link. Returns false, and sets `invalid`, when the href isn't one.
   */
  submit: (href?: string) => boolean;
  /** Take the link off, all of it, and give the text its focus back. */
  remove: () => void;
  /** Switch to edit mode, the field filled with the link's href. */
  edit: () => void;
  /**
   * Close without changing anything, until the cursor moves to another link. The text gets focus
   * back unless `focusText` is false (a click went elsewhere).
   */
  close: (focusText?: boolean) => void;
  /** Spread on the popover's popup: its ref, `data-slot`, `data-mode`, and the blur that closes it. */
  popupProps: {
    ref: (element: HTMLElement | null) => void;
    "data-slot": "link-popover";
    "data-mode": "view" | "edit";
    onBlur: (e: ReactFocusEvent<HTMLElement>) => void;
  };
}

const select = (state: EditorState) => {
  const popover = linkPopoverOf(state);
  if (!popover) throw new Error("useLinkPopover needs defineLinkPopover() in the editor's extension.");
  const link = linkAt(state);
  const { from, to, empty } = state.selection;
  return { ...popover, empty, from, to, linkFrom: link?.from ?? -1, linkTo: link?.to ?? -1, linkHref: link?.href ?? null };
};

// By node type, as `instanceof` can't tell a node of another window (an editor in an iframe).
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";

/**
 * When a popover for the link at the cursor should show, in which mode, and what it does. Call it
 * once, put its result in `<LinkPopover.Root>` for the parts, and put those in a popover of your
 * own, open while `open`, anchored to `anchor`, with `popupProps` spread on its popup. Needs
 * `defineLinkPopover`.
 */
export function useLinkPopover(): UseLinkPopover {
  const view = useEditorView();
  const editable = useEditable();
  const s = useEditorState(select, shallowEqual);
  const link = useMemo(() => (s.linkHref === null ? null : { from: s.linkFrom, to: s.linkTo, href: s.linkHref }), [s.linkFrom, s.linkTo, s.linkHref]);
  const mode: UseLinkPopover["mode"] = s.editing ? "edit" : "view";

  // The field's text, filled each time the editor opens.
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [wasEditing, setWasEditing] = useState(false);
  if (s.editing !== wasEditing) {
    setWasEditing(s.editing);
    if (s.editing) {
      setDraft(link?.href ?? "");
      setInvalid(false);
    }
  }

  // Shown while the text or the popover has focus.
  const popover = useRef<HTMLElement | null>(null);
  const popoverRef = useCallback((element: HTMLElement | null) => {
    popover.current = element;
  }, []);
  const [focused, setFocused] = useState(false);
  // Focus leaving both the text and the popover closes the link editor too.
  const blurred = useCallback(() => {
    setFocused(false);
    if (view && !view.isDestroyed) closeLinkEditor(view.state, view.dispatch);
  }, [view]);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const focus = () => setFocused(true);
    const blur = (e: FocusEvent) => {
      if (!(isNode(e.relatedTarget) && popover.current?.contains(e.relatedTarget))) blurred();
    };
    setFocused(view.hasFocus());
    dom.addEventListener("focus", focus);
    dom.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("focus", focus);
      dom.removeEventListener("blur", blur);
    };
  }, [view, blurred]);

  const viewing = !s.editing && s.empty && !!link && focused && !s.dismissed;
  const open = !!view && (s.editing || viewing);

  const close = useCallback(
    (focusText = true) => {
      if (!view) return;
      closeLinkPopover(view.state, view.dispatch);
      if (focusText) view.focus();
    },
    [view],
  );

  const remove = useCallback(() => {
    if (!view) return;
    // Taking the link off closes the editor; with no link there, close it all the same.
    if (!removeLink(view.state, view.dispatch)) closeLinkEditor(view.state, view.dispatch);
    view.focus();
  }, [view]);

  const submit = useCallback(
    (picked?: string) => {
      if (!view) return false;
      const value = picked ?? draft;
      if (!value.trim()) {
        if (linkAt(view.state)) remove();
        else close();
        return true;
      }
      const href = normalizeHref(value);
      if (!href) {
        setInvalid(true);
        return false;
      }
      if (!setLink(href)(view.state, view.dispatch)) closeLinkEditor(view.state, view.dispatch);
      view.focus();
      return true;
    },
    [view, draft, remove, close],
  );

  const edit = useCallback(() => {
    if (view) openLinkEditor(view.state, view.dispatch);
  }, [view]);

  // Tab, while the popover shows a link, moves focus into it rather than indenting. A key on the
  // popover this hook draws, so it lives only while the hook does.
  const latest = useRef(viewing);
  useLayoutEffect(() => {
    latest.current = viewing;
  });
  useExtension(
    useMemo(
      () =>
        withPriority(
          indent.handler(() => {
            const first = latest.current ? popover.current?.querySelector<HTMLElement>(FOCUSABLE) : null;
            first?.focus();
            return !!first;
          }),
          Priority.highest,
        ),
      [],
    ),
  );

  const onBlur = useCallback(
    (e: ReactFocusEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!(isNode(to) && (e.currentTarget.contains(to) || view?.dom.contains(to)))) blurred();
    },
    [view, blurred],
  );

  // While it closes (and fades), the popover keeps showing the link it showed, where it was,
  // rather than an empty one at the cursor.
  const now = { link, mode, from: link?.from ?? s.from, to: link?.to ?? s.to };
  const [last, setLast] = useState(now);
  if (open && (last.link !== now.link || last.mode !== now.mode || last.from !== now.from || last.to !== now.to)) setLast(now);
  const shown = open ? now : last;
  const { from, to } = shown;
  return {
    open,
    mode: shown.mode,
    href: shown.mode === "edit" ? draft : (shown.link?.href ?? ""),
    link: shown.link,
    invalid,
    editable,
    anchor: useMemo(() => (view ? rangeAnchor(view, { from, to }) : null), [view, from, to]),
    setHref: useCallback((href: string) => {
      setDraft(href);
      setInvalid(false);
    }, []),
    submit,
    remove,
    edit,
    close,
    popupProps: { ref: popoverRef, "data-slot": "link-popover", "data-mode": shown.mode, onBlur },
  };
}
