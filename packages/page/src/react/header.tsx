import {
  createContext,
  forwardRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useRef,
  useCallback,
  useMemo,
  useState,
} from "react";
import { type PartDataAttributes, type PartProps, type PartState, useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { mergePartProps, preventable, shallowEqual, skipsEditorHandler, slotAttribute, usePart } from "@editor-components/react/utils";
import { type PageAttrs, pageAttrsOf, pageAttrs } from "@editor-components/page";
import { editorError, mode } from "@editor-components/core";

/** Whether a page's icon is an image's URL rather than an emoji: what the header draws it as. */
export const isImageIcon = (icon: string): boolean => /^(https?:|data:image\/|blob:|\/)/.test(icon);

/** The header's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface RootState extends PartState {
  /** The page has a cover. */
  cover: boolean;
  /** The page has an icon. */
  icon: boolean;
  /** The cover is being repositioned. */
  repositioning: boolean;
}

/** Props for `PageHeader.Root`. */
export interface RootProps extends PartProps<"div", RootState> {
  /** The header's state, from `usePageHeader()`. */
  value: UsePageHeader;
  /** The cover, the icon and the buttons that add them. */
  children?: ReactNode | undefined;
}

const HeaderContext = createContext<UsePageHeader | null>(null);

function useHeader(part: string): UsePageHeader {
  const value = useContext(HeaderContext);
  if (!value) throw editorError("page/outside-root", `<PageHeader.${part}> must be inside <PageHeader.Root>.`);
  return value;
}

/**
 * The page's header above its title, with its cover, its icon and the buttons that add them; put it
 * just before `Editor.Content`.
 */
export const Root = forwardRef<HTMLDivElement, RootProps>(function Root({ value, children, render, ...props }, ref) {
  const element = usePart({
    render,
    ref,
    state: { cover: !!value.cover, icon: !!value.icon, repositioning: value.repositioning } satisfies RootState,
    props: { "data-slot": "page-header", "data-full-width": value.fullWidth ? "" : undefined, ...props, children },
  });
  return <HeaderContext.Provider value={value}>{element}</HeaderContext.Provider>;
});

export const RootDataAttributes = {
  ...slotAttribute,
  /** Present while the page has a cover. */
  cover: "data-cover",
  /** Present while the page has an icon. */
  icon: "data-icon",
  /** Present while the cover is being repositioned. */
  repositioning: "data-repositioning",
  /** Present while the page is set to full width. */
  fullWidth: "data-full-width",
} as const satisfies PartDataAttributes<RootState>;

/** Props for `PageHeader.Cover`. */
export type CoverProps = Omit<PartProps<"img">, "src">;

/** How far one arrow key moves the cover while repositioning, as a share of what can move. */
const KEY_STEP = 5;

/**
 * The cover image (`data-slot="page-cover"`), `object-position`ed to the page's `coverPosition`; nothing without a cover. While
 * repositioning it is a vertical slider: drag it, or press ↑ and ↓, then Enter keeps the position
 * and Escape puts it back.
 */
export const Cover = forwardRef<HTMLImageElement, CoverProps>(function Cover({ style, alt = "", onKeyDown, render, ...props }, forwarded) {
  const header = useHeader("Cover");
  const say = usePhrase();
  const img = useRef<HTMLImageElement | null>(null);
  const drag = useVerticalDrag((deltaY) => {
    const hidden = hiddenHeight(img);
    // Dragging the image down shows more of its top.
    if (hidden > 0) header.moveBy((-deltaY / hidden) * 100);
  });
  const keyDown = (e: KeyboardEvent<HTMLImageElement>) => {
    onKeyDown?.(preventable(e));
    if (skipsEditorHandler(e)) return;
    if (e.key === "Enter") header.savePosition();
    else if (e.key === "Escape") header.cancelReposition();
    else if (e.key === "ArrowUp") header.moveBy(KEY_STEP);
    else if (e.key === "ArrowDown") header.moveBy(-KEY_STEP);
    else return;
    e.preventDefault();
  };
  const slider = header.repositioning
    ? {
        ...drag,
        role: "slider",
        tabIndex: 0,
        "aria-label": say("Cover position"),
        "aria-orientation": "vertical" as const,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": Math.round(header.position),
        "aria-valuetext": say("$1% from the top", Math.round(header.position)),
        onKeyDown: keyDown,
      }
    : { onKeyDown };
  return usePart({
    render,
    ref: [img, forwarded],
    enabled: !!header.cover,
    defaultTagName: "img",
    props: {
      "data-slot": "page-cover",
      draggable: false,
      ...mergePartProps(props, slider),
      src: header.cover ?? undefined,
      alt,
      style: { objectPosition: `center ${header.position}%`, ...style },
    },
  });
});

export const CoverDataAttributes = slotAttribute satisfies PartDataAttributes;

/** A drag that follows the pointer up and down, captured so it carries on off the element: each move's `deltaY`, in pixels. */
function useVerticalDrag(onMove: (deltaY: number) => void) {
  const last = useRef<number | null>(null);
  const end = () => {
    last.current = null;
  };
  return {
    onPointerDown(e: PointerEvent<Element>) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      last.current = e.clientY;
    },
    onPointerMove(e: PointerEvent<Element>) {
      if (last.current === null) return;
      const deltaY = e.clientY - last.current;
      last.current = e.clientY;
      if (deltaY) onMove(deltaY);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** How much of an `object-fit: cover` image is cut off above and below. */
function hiddenHeight(ref: RefObject<HTMLImageElement | null>): number {
  const el = ref.current;
  if (!el?.naturalWidth) return 0;
  return (el.clientWidth * el.naturalHeight) / el.naturalWidth - el.clientHeight;
}

/** The icon's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface IconState extends PartState {
  /** The icon is an image rather than an emoji. */
  image: boolean;
}

/** Props for `PageHeader.Icon`. */
export type IconProps = PartProps<"span", IconState>;

/**
 * The page's icon, an emoji or an image (`data-image`); nothing without one. It and its children are
 * drawn for the eye (`aria-hidden`): put it in a button that names what it does, such as "Change icon".
 */
export const Icon = forwardRef<HTMLSpanElement, IconProps>(function Icon({ children, render, ...props }, ref) {
  const { icon } = useHeader("Icon");
  const image = !!icon && isImageIcon(icon);
  return usePart({
    render,
    ref,
    enabled: !!icon,
    state: { image } satisfies IconState,
    defaultTagName: "span",
    props: {
      "aria-hidden": true,
      "data-slot": "page-icon",
      ...props,
      children: (
        <>
          {image ? <img src={icon} alt="" draggable={false} /> : icon}
          {children}
        </>
      ),
    },
  });
});

export const IconDataAttributes = {
  ...slotAttribute,
  /** Present while the icon is an image rather than an emoji. */
  image: "data-image",
} as const satisfies PartDataAttributes<IconState>;

/** The page's settings in the nearest `<Editor.Root>`, and a way to change them. */
export interface UsePageAttrs extends PageAttrs {
  /** Change some settings in one undoable step; false when nothing changed. */
  set: (attrs: Partial<PageAttrs>) => boolean;
  /** Whether the editor can be changed. */
  editable: boolean;
}

/** The page's settings, to draw a header or a settings menu from. Add `pageAttrs()` to the editor. */
export function usePageAttrs(): UsePageAttrs {
  const view = useEditorView();
  const editable = useEditorState(mode.isEditable);
  const attrs = useEditorState(pageAttrsOf, shallowEqual);
  const set = useCallback((next: Partial<PageAttrs>) => !!view && pageAttrs.set(next)(view.state, view.dispatch), [view]);
  return useMemo(() => ({ ...attrs, set, editable }), [attrs, set, editable]);
}

/** What `PageHeader`'s parts share: the page's settings, and the cover while it is being repositioned. */
export interface UsePageHeader extends UsePageAttrs {
  /** Whether the cover is being dragged to a new position. */
  repositioning: boolean;
  /** The cover's position as shown: the one being dragged while repositioning. */
  position: number;
  /** Start repositioning the cover. */
  reposition: () => void;
  /** Keep the dragged position, in one undoable step, and stop repositioning. */
  savePosition: () => void;
  /** Stop repositioning, keeping the position the cover had. */
  cancelReposition: () => void;
  /** Move the shown position by `delta`, from 0 (the cover's top) to 100 (its bottom). */
  moveBy: (delta: number) => void;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * The header's state, for `<PageHeader.Root value={…}>` and a cover's buttons or an icon's picker of
 * your own: the page's settings, and the cover while it is being repositioned.
 */
export function usePageHeader(): UsePageHeader {
  const attrs = usePageAttrs();
  const [repositioning, setRepositioning] = useState(false);
  const [dragged, setDragged] = useState(attrs.coverPosition);
  const position = repositioning ? dragged : attrs.coverPosition;
  const { set, coverPosition } = attrs;
  return useMemo<UsePageHeader>(
    () => ({
      ...attrs,
      repositioning,
      position,
      reposition: () => {
        setDragged(coverPosition);
        setRepositioning(true);
      },
      savePosition: () => {
        set({ coverPosition: Math.round(dragged * 10) / 10 });
        setRepositioning(false);
      },
      cancelReposition: () => setRepositioning(false),
      moveBy: (delta: number) => setDragged((p) => clamp(p + delta)),
    }),
    [attrs, repositioning, position, dragged, set, coverPosition],
  );
}
