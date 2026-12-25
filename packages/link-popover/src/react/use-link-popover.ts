import { indent, Prec, editorError, isDOMNode, isDOMElement, mode } from "@editor-components/core";
import { link } from "@editor-components/extensions/link";
import { linkPopover, linkPopoverOf, type LinkPreviewTarget } from "@editor-components/link-popover";
import { linkPopoverTarget, previewTargetOf } from "#internal";
import type { EditorState } from "prosemirror-state";
import {
  type FocusEvent as ReactFocusEvent,
  type RefObject,
  useCallback,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useReducer,
} from "react";
import {
  type CloseOptions,
  rangeAnchor,
  useEditorState,
  useEditorView,
  useExtension,
  useFocusChange,
  type VirtualAnchor,
  elementAnchor,
} from "@editor-components/react";
import { shallowEqual, useLatest } from "@editor-components/react/utils";
import type { EditorView } from "prosemirror-view";

/** The link at the cursor and what can be done to it; what `LinkPopover`'s parts are built from. */
export interface UseLinkPopover {
  /** Whether the popover shows: never while a toolbar holds the link's field (`linkPopover.editorHost`). */
  open: boolean;
  /**
   * True after ⌘K or `edit()`: the field has focus. False while the cursor rests in a link: focus
   * stays in the text, and Tab moves it into the popover.
   */
  editing: boolean;
  /** While editing, the href as typed so far; otherwise the link's. */
  href: string;
  /** The link the popover is for, or null when editing selected text that has none yet. */
  link: { from: number; to: number; href: string } | null;
  /** The typed href was submitted and isn't a link (`javascript:`, words). Typing clears it. */
  invalid: boolean;
  /** Whether the text can be changed, so Edit and Remove apply. */
  editable: boolean;
  /** The link's box, or the selection's while editing selected text. */
  anchor: VirtualAnchor | null;
  /** Change the address being typed; `submit` applies it. */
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
   * back unless `focus` is false (a click went elsewhere).
   */
  close: (options?: CloseOptions) => void;
  /** Spread on the popover's popup: its ref, `data-slot`, `data-editing`, and the blur that closes it. */
  popupProps: {
    ref: (element: HTMLElement | null) => void;
    "data-slot": "link-popover";
    "data-editing": "" | undefined;
    onBlur: (e: ReactFocusEvent<HTMLElement>) => void;
  };
}

const select = (state: EditorState) => {
  const popover = linkPopoverOf(state);
  if (!popover) throw editorError("link-popover/missing-extension", "useLinkPopover needs linkPopover() in the editor's extension.");
  const found = link.at(state);
  const { from, to, empty } = state.selection;
  return {
    ...popover,
    shows: !!linkPopoverTarget(state),
    inToolbar: linkPopover.editorOf(state) === "toolbar",
    empty,
    from,
    to,
    linkFrom: found?.from ?? -1,
    linkTo: found?.to ?? -1,
    linkHref: found?.href ?? null,
  };
};

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";

/**
 * When a popover for the link at the cursor should show, in which mode, and what it does. Call it
 * once, put its result in `<LinkPopover.Root>` for the parts, and put those in a popover of your
 * own, open while `open`, anchored to `anchor`, with `popupProps` spread on its popup. Needs
 * `linkPopover`.
 */
export function useLinkPopover(): UseLinkPopover {
  const view = useEditorView();
  const editable = useEditorState(mode.isEditable);
  const s = useEditorState(select, shallowEqual);
  const link = useMemo(() => (s.linkHref === null ? null : { from: s.linkFrom, to: s.linkTo, href: s.linkHref }), [s.linkFrom, s.linkTo, s.linkHref]);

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

  const { popover, popoverRef, focused, onBlur } = usePopoverFocus();
  // The link a cursor rests in, while the text has focus.
  const viewing = !s.editing && s.shows && focused;
  const open = !!view && !s.inToolbar && (s.editing || viewing);
  const { close, remove, submit, edit } = useLinkActions(draft, setInvalid);
  useTabIntoPopover(viewing, popover);

  // While it closes (and fades), the popover keeps showing the link it showed, where it was,
  // rather than an empty one at the cursor.
  const now = { link, editing: s.editing, from: link?.from ?? s.from, to: link?.to ?? s.to };
  const [last, setLast] = useState(now);
  if (open && (last.link !== now.link || last.editing !== now.editing || last.from !== now.from || last.to !== now.to)) setLast(now);
  const shown = open ? now : last;
  const { from, to } = shown;
  return {
    open,
    editing: shown.editing,
    href: shown.editing ? draft : (shown.link?.href ?? ""),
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
    popupProps: { ref: popoverRef, "data-slot": "link-popover", "data-editing": shown.editing ? "" : undefined, onBlur },
  };
}

/**
 * Whether the text or the popover has focus, for the popover to show while one does: focus leaving
 * both closes the link editor too. `onBlur` goes on the popover.
 */
function usePopoverFocus() {
  const view = useEditorView();
  const popover = useRef<HTMLElement | null>(null);
  const popoverRef = useCallback((element: HTMLElement | null) => {
    popover.current = element;
  }, []);
  const [focused, setFocused] = useState(false);
  // Focus leaving both the text and the popover closes the link editor too.
  const blurred = useCallback(() => {
    setFocused(false);
    if (view && !view.isDestroyed) linkPopover.closeEditor(view.state, view.dispatch);
  }, [view]);
  useFocusChange((has, event) => {
    if (has || !event) setFocused(has);
    else if (!(isDOMNode(event.relatedTarget) && popover.current?.contains(event.relatedTarget))) blurred();
  });

  const onBlur = useCallback(
    (e: ReactFocusEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!(isDOMNode(to) && (e.currentTarget.contains(to) || view?.dom.contains(to)))) blurred();
    },
    [view, blurred],
  );

  return { popover, popoverRef, focused, onBlur };
}

/** Closing, removing, submitting and editing the link, each giving the text its focus back. */
function useLinkActions(draft: string, setInvalid: (invalid: boolean) => void) {
  const view = useEditorView();
  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view) return;
      linkPopover.close(view.state, view.dispatch);
      if (focus) view.focus();
    },
    [view],
  );

  const remove = useCallback(() => {
    if (!view) return;
    // Taking the link off closes the editor; with no link there, close it all the same.
    if (!link.remove(view.state, view.dispatch)) linkPopover.closeEditor(view.state, view.dispatch);
    view.focus();
  }, [view]);

  const submit = useCallback(
    (picked?: string) => {
      if (!view) return false;
      const value = picked ?? draft;
      if (!value.trim()) {
        if (link.at(view.state)) remove();
        else close();
        return true;
      }
      const href = link.normalizeHref(value);
      if (!href) {
        setInvalid(true);
        return false;
      }
      if (!link.set(href)(view.state, view.dispatch)) linkPopover.closeEditor(view.state, view.dispatch);
      view.focus();
      return true;
    },
    [view, draft, remove, close, setInvalid],
  );

  const edit = useCallback(() => {
    if (view) linkPopover.openEditor(view.state, view.dispatch);
  }, [view]);

  return { close, remove, submit, edit };
}

/**
 * Tab, while the popover shows a link, moves focus into it rather than indenting. A key on the
 * popover this hook draws, so it lives only while the hook does.
 */
function useTabIntoPopover(viewing: boolean, popover: RefObject<HTMLElement | null>) {
  // Read when Tab is pressed: the popover may have mounted since this last rendered.
  const latest = useLatest({ viewing, popover });
  useExtension(
    useMemo(
      () =>
        Prec.highest(
          indent.handler.of(() => {
            const now = latest.current;
            const first = now.viewing ? now.popover.current?.querySelector<HTMLElement>(FOCUSABLE) : null;
            first?.focus();
            return !!first;
          }),
        ),
      [],
    ),
  );
}

/** Options for `useLinkPreview`. */
export interface UseLinkPreviewOptions {
  /** How long the pointer or the selection rests on a link or mention before its card opens, in ms. Default 500. */
  delay?: number | undefined;
  /** How long the pointer may be off both the link and the card before the card closes, in ms. Default 150. */
  closeDelay?: number | undefined;
}

/** What `useLinkPreview` returns. */
export interface UseLinkPreview {
  /** Whether a card should show. */
  open: boolean;
  /** What it is for. */
  target: LinkPreviewTarget | null;
  /**
   * The link or mention resting under the pointer or the selection before its card opens, so its
   * content can load during the delay; null once the card opens or it moves off.
   */
  pending: LinkPreviewTarget | null;
  /** The link or mention to place the card against. */
  anchor: VirtualAnchor | null;
  /** Spread on the card, so the pointer can move onto it and stay. */
  popupProps: { "data-slot": "link-preview"; onPointerEnter: () => void; onPointerLeave: (e: ReactPointerEvent) => void };
  /** Close the card now (Escape, or a click inside it that goes elsewhere). */
  close: () => void;
}

/** The card follows the selection rather than an element under the pointer. */
const SELECTION = "selection";

/** A card's target, and what it follows: the element the pointer rests on, or the selection. */
interface Preview {
  readonly source: Element | typeof SELECTION;
  readonly target: LinkPreviewTarget;
}

interface Cards {
  /** The card showing. */
  shown: Preview | null;
  /** What the pointer or the selection rests on, until it has rested long enough to show. */
  resting: Preview | null;
  /** The pointer is off both the link and the card the pointer opened: it closes after `closeDelay`. */
  leaving: boolean;
}

interface PreviewState extends Cards {
  /** The link or mention the selection was last on (`keyOf`), taken in as the hook renders. */
  selected: string;
}

type Action =
  | { type: "over"; preview: Preview }
  | { type: "select"; target: LinkPreviewTarget | null }
  | { type: "leave" }
  | { type: "stay" }
  | { type: "key"; escape: boolean }
  | { type: "open" }
  | { type: "close" };

/** Which link or mention a target is, through typing that makes a link longer. */
const idOf = (t: LinkPreviewTarget) => (t.kind === "link" ? `link:${t.from}:${t.href}` : `mention:${t.pos}:${t.id}`);
const keyOf = (t: LinkPreviewTarget | null) => (!t ? "" : t.kind === "link" ? `${idOf(t)}:${t.to}` : idOf(t));

const show = (preview: Preview | null): Cards => ({ shown: preview, resting: null, leaving: false });
const followsPointer = (preview: Preview | null) => !!preview && preview.source !== SELECTION;
/** A link or mention under the pointer stops resting; one the selection is on still opens. */
const unrest = (state: Cards): Cards => (followsPointer(state.resting) ? { ...state, resting: null } : state);

const reduce = (state: PreviewState, action: Action): PreviewState => ({
  ...step(state, action),
  selected: action.type === "select" ? keyOf(action.target) : state.selected,
});

function step(state: Cards, action: Action): Cards {
  switch (action.type) {
    // Onto a link or mention: while a card shows, it switches at once; otherwise it opens after the delay.
    case "over": {
      const { shown, resting } = state;
      if (shown?.source === action.preview.source || (!shown && resting?.source === action.preview.source)) return { ...state, leaving: false };
      return shown ? show(action.preview) : { ...state, resting: action.preview, leaving: false };
    }
    // The selection is on a new link or mention, or none. A card the pointer opened stays; one the
    // selection opened switches at once, keeping its place in the delay while it is the same.
    case "select": {
      const { shown, resting } = state;
      const preview: Preview | null = action.target && { source: SELECTION, target: action.target };
      if (!preview) return shown?.source === SELECTION ? show(null) : resting?.source === SELECTION ? { ...state, resting: null } : state;
      if (shown?.source === SELECTION || (shown && !shown.source.isConnected)) return show(preview);
      return shown ? state : { ...state, resting: preview };
    }
    // Nothing shown, nothing to close: a card the selection is about to open stays coming.
    case "leave":
      return followsPointer(state.shown) ? { ...unrest(state), leaving: true } : unrest(state);
    case "stay":
      return state.leaving ? { ...state, leaving: false } : state;
    // Escape closes any card, and any key one the pointer opened.
    case "key":
      return action.escape || followsPointer(state.shown) ? show(null) : unrest(state);
    case "open":
      return state.resting ? show(state.resting) : state;
    case "close":
      return state.shown || state.resting ? show(null) : state;
  }
}

/**
 * The preview with the element that draws its target now: a decoration over part of a link (an
 * inactive selection) draws it again in a new element, and a card whose link or mention an edit
 * removed has none.
 */
function live(view: EditorView | null, preview: Preview | null): Preview | null {
  if (!preview || preview.source === SELECTION || preview.source.isConnected) return preview;
  if (!view) return null;
  const key = keyOf(preview.target);
  for (const element of view.dom.querySelectorAll("a[href], [data-node=mention]"))
    if (keyOf(linkPopover.previewTargetAt(view, element)) === key) return { ...preview, source: element };
  return null;
}

/** The timers between the reducer's states: resting long enough opens the card, leaving long enough closes it. */
function usePreviewTimers(state: PreviewState, dispatch: Dispatch<Action>, delay: number, closeDelay: number) {
  // A selection resting on a link it types in keeps its place.
  const resting = state.resting && (state.resting.source === SELECTION ? `${SELECTION}:${idOf(state.resting.target)}` : state.resting.source);
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => dispatch({ type: "open" }), delay);
    return () => clearTimeout(timer);
  }, [resting, delay, dispatch]);
  useEffect(() => {
    if (!state.leaving) return;
    const timer = setTimeout(() => dispatch({ type: "close" }), closeDelay);
    return () => clearTimeout(timer);
  }, [state.leaving, closeDelay, dispatch]);
}

/** What the pointer and the keys say: the link or mention under the pointer, read as it arrives; Escape closes any card, another key one the pointer opened. */
function usePointerAndKeys(view: EditorView | null, dispatch: Dispatch<Action>) {
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const keydown = (event: KeyboardEvent) => dispatch({ type: "key", escape: event.key === "Escape" });
    dom.addEventListener("keydown", keydown);
    return () => dom.removeEventListener("keydown", keydown);
  }, [view, dispatch]);
  useEffect(() => {
    if (!view?.dom.ownerDocument.defaultView?.matchMedia?.("(hover: hover)").matches) return;
    const { dom } = view;
    const over = (event: PointerEvent) => {
      const element = isDOMElement(event.target) ? event.target.closest("a[href], [data-node=mention]") : null;
      const target = element && dom.contains(element) ? linkPopover.previewTargetAt(view, element) : null;
      dispatch(element && target ? { type: "over", preview: { source: element, target } } : { type: "leave" });
    };
    // Onto the card is staying, which the card says.
    const leave = (event: PointerEvent) => {
      if (!(isDOMElement(event.relatedTarget) && event.relatedTarget.closest("[data-slot=link-preview]"))) dispatch({ type: "leave" });
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", leave);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", leave);
    };
  }, [view, dispatch]);
}

/**
 * Text selected over the pointer's link has its toolbar up, and the link popover's own link has
 * the popover: the card waits. One card for a link at a time. Gives a preview
 * unless one of those covers it.
 */
function useUncovered(focused: boolean) {
  const covering = useEditorState((state) => {
    const range = linkPopoverTarget(state);
    // At a resting cursor the popover shows only while the text has focus; an edit shows regardless.
    if (range && (focused || linkPopover.isEditorOpen(state))) return { from: range.from, to: range.to };
    const { selection } = state;
    return selection.empty ? null : { from: selection.from, to: selection.to };
  }, shallowEqual);
  return (preview: Preview | null): Preview | null => {
    if (!covering || !preview || preview.source === SELECTION) return preview;
    const { from, to } = covering;
    const { target } = preview;
    const [start, end] = target.kind === "link" ? [target.from, target.to] : [target.pos, target.pos + 1];
    return start < to && end > from ? null : preview;
  };
}

/**
 * A card for the link or mention the pointer rests on, or the selection is on, in the editor: a
 * selected mention, or the cursor in a link when the editor has no link popover. `pending` says which
 * before the card opens, to start loading what it holds. Moving from one to another while a card
 * shows switches at once. Escape closes the card, and any key one the pointer opened. Hovering needs a pointer that can hover; the
 * selection works everywhere, so keyboard users get the same card.
 */
export function useLinkPreview({ delay = 500, closeDelay = 150 }: UseLinkPreviewOptions = {}): UseLinkPreview {
  const view = useEditorView();
  const [state, dispatch] = useReducer(reduce, { shown: null, resting: null, leaving: false, selected: "" });
  usePreviewTimers(state, dispatch, delay, closeDelay);
  usePointerAndKeys(view, dispatch);

  // The selection, while the editor has focus.
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  const selected = useEditorState(previewTargetOf, (a, b) => keyOf(a) === keyOf(b));
  const selection = focused ? selected : null;
  // Taken in as it renders, as React does with state from props: React renders again before
  // committing, so no frame shows the card behind the selection, as an effect's would.
  if (keyOf(selection) !== state.selected) dispatch({ type: "select", target: selection });

  const uncovered = useUncovered(focused);
  const shown = uncovered(live(view, state.shown));
  const anchor = useMemo(() => {
    if (!view || !shown) return null;
    const { source, target } = shown;
    if (source !== SELECTION) return elementAnchor(() => source);
    if (target.kind === "link") return rangeAnchor(view, target);
    return elementAnchor(() => {
      const dom = view.nodeDOM(target.pos);
      return isDOMElement(dom) ? dom : null;
    }, view.dom);
  }, [view, shown]);
  const popupProps = useMemo(
    () => ({
      "data-slot": "link-preview" as const,
      onPointerEnter: () => dispatch({ type: "stay" }),
      // Back onto the text is the editor's to say.
      onPointerLeave: (e: ReactPointerEvent) => {
        if (!(isDOMNode(e.relatedTarget) && view?.dom.contains(e.relatedTarget))) dispatch({ type: "leave" });
      },
    }),
    [view],
  );
  const close = useCallback(() => dispatch({ type: "close" }), []);
  return { open: !!shown, target: shown?.target ?? null, pending: uncovered(live(view, state.resting))?.target ?? null, anchor, popupProps, close };
}
