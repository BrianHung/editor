import { defineKeymap, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { closeLinkEditor, isLinkEditorOpen, linkAt, normalizeHref, openLinkEditor, removeLink, setLink } from "@editor-components/extensions/link";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { type FocusEvent as ReactFocusEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rangeAnchor, shallowEqual, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";

/** The link at the cursor and what can be done to it; what `LinkPopover`'s parts are built from. */
export interface UseLinkPopover {
  /** Whether the popover shows. */
  open: boolean;
  /**
   * `"view"` while the cursor rests in a link: focus stays in the text, and Tab or ⌘K moves it
   * into the popover. `"edit"` after ⌘K or `edit()`: the field has focus.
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
  /** The link's box, or the selection's while editing selected text: Base UI's `anchor`. */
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
  const link = linkAt(state);
  const { from, to, empty } = state.selection;
  return { editing: isLinkEditorOpen(state), empty, from, to, linkFrom: link?.from ?? -1, linkTo: link?.to ?? -1, linkHref: link?.href ?? null };
};

/** A closed link's range, mapped through every edit, until the cursor is out of it. */
type Dismissed = { from: number; to: number } | null;

function dismissal(key: PluginKey<Dismissed>) {
  return new Plugin<Dismissed>({
    key,
    state: {
      init: () => null,
      apply(tr, value, _, state) {
        const meta = tr.getMeta(key) as Dismissed | undefined;
        if (meta !== undefined) return meta;
        if (!value) return value;
        const range = { from: tr.mapping.map(value.from, 1), to: tr.mapping.map(value.to, -1) };
        const link = linkAt(state);
        // In another link, or none: the next one shows.
        return link && link.from < Math.max(range.to, range.from + 1) && link.to > range.from ? range : null;
      },
    },
  });
}

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";

/**
 * When a popover for the link at the cursor should show, in which mode, and what it does. Call it
 * once, put its result in `<LinkPopover.Provider>` for the parts, and put those in a popover of
 * your own, open while `open`, anchored to `anchor`, with `popupProps` spread on its popup.
 */
export function useLinkPopover(): UseLinkPopover {
  const view = useEditorView();
  const s = useEditorState(select, shallowEqual);
  const link = useMemo(() => (s.linkHref === null ? null : { from: s.linkFrom, to: s.linkTo, href: s.linkHref }), [s.linkFrom, s.linkTo, s.linkHref]);
  const mode = s.editing ? "edit" : "view";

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

  // Closing view mode holds until the cursor is in another link, through edits that move this one.
  const dismissedKey = useMemo(() => new PluginKey<Dismissed>("link-popover-dismissed"), []);
  const dismissed = useEditorState((state) => !!dismissedKey.getState(state));

  // Shown while the text or the popover has focus.
  const popover = useRef<HTMLElement | null>(null);
  const popoverRef = useCallback((element: HTMLElement | null) => {
    popover.current = element;
  }, []);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const focus = () => setFocused(true);
    const blur = (e: FocusEvent) => {
      if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest("[data-slot=link-popover]"))) setFocused(false);
    };
    setFocused(view.hasFocus());
    dom.addEventListener("focus", focus);
    dom.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("focus", focus);
      dom.removeEventListener("blur", blur);
    };
  }, [view]);

  const viewing = !s.editing && s.empty && !!link && focused && !dismissed;
  const open = !!view && (s.editing || viewing);

  // Focus leaving both the text and the popover leaves the editor too, as it was.
  useEffect(() => {
    if (!focused && s.editing && view) closeLinkEditor()(view.state, view.dispatch);
  }, [focused, s.editing, view]);

  const dismissHere = useCallback(() => {
    const now = view && linkAt(view.state);
    if (view && now) view.dispatch(view.state.tr.setMeta(dismissedKey, { from: now.from, to: now.to }));
  }, [view, dismissedKey]);

  const close = useCallback(
    (focusText = true) => {
      if (!view) return;
      closeLinkEditor()(view.state, view.dispatch);
      dismissHere();
      if (focusText) view.focus();
    },
    [view, dismissHere],
  );

  const remove = useCallback(() => {
    if (!view) return;
    // Taking the link off closes the editor; with no link there, close it all the same.
    if (!removeLink()(view.state, view.dispatch)) closeLinkEditor()(view.state, view.dispatch);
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
      if (!setLink(href)(view.state, view.dispatch)) closeLinkEditor()(view.state, view.dispatch);
      view.focus();
      return true;
    },
    [view, draft, remove, close],
  );

  const edit = useCallback(() => {
    if (view) openLinkEditor()(view.state, view.dispatch);
  }, [view]);

  // Tab, while the popover shows a link, moves focus into it rather than indenting.
  const latest = useRef({ viewing });
  latest.current = { viewing };
  const tab = useMemo(
    () =>
      withPriority(
        defineKeymap({
          Tab: () => {
            if (!latest.current.viewing) return false;
            const first = popover.current?.querySelector<HTMLElement>(FOCUSABLE);
            if (!first) return false;
            first.focus();
            return true;
          },
        }),
        Priority.highest,
      ),
    [],
  );
  useExtension(useMemo(() => union(tab, definePlugin(dismissal(dismissedKey))), [tab, dismissedKey]));

  const onBlur = useCallback(
    (e: ReactFocusEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!(to instanceof Node && (e.currentTarget.contains(to) || view?.dom.contains(to)))) setFocused(false);
    },
    [view],
  );

  const from = link?.from ?? s.from;
  const to = link?.to ?? s.to;
  return {
    open,
    mode,
    href: s.editing ? draft : (link?.href ?? ""),
    link,
    invalid,
    editable: !!view && view.editable !== false,
    anchor: useMemo(() => (view ? rangeAnchor(view, { from, to }) : null), [view, from, to]),
    setHref: useCallback((href: string) => {
      setDraft(href);
      setInvalid(false);
    }, []),
    submit,
    remove,
    edit,
    close,
    popupProps: { ref: popoverRef, "data-slot": "link-popover", "data-mode": mode, onBlur },
  };
}
