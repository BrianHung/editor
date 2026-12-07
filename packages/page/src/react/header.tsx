import { isImageIcon, type PageAttrs, pageAttrs, setPageAttrs } from "@editor-components/page";
import { shallowEqual, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { mergeProps, useMove } from "react-aria";

/** The page's settings in the nearest `<Editor.Root>`, and a way to change them. */
export interface UsePageAttrs extends PageAttrs {
  /** Change some settings in one undoable step; false when nothing changed. */
  set: (attrs: Partial<PageAttrs>) => boolean;
  /** Whether the editor can be changed. */
  editable: boolean;
}

/** The page's settings, to draw a header or a settings menu from. Add `definePageAttrs()` to the editor. */
export function usePageAttrs(): UsePageAttrs {
  const view = useEditorView();
  const editable = useEditable();
  const attrs = useEditorState(pageAttrs, shallowEqual);
  const set = useCallback((next: Partial<PageAttrs>) => !!view && setPageAttrs(next)(view.state, view.dispatch), [view]);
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

const HeaderContext = createContext<UsePageHeader | null>(null);

/** The header's state, inside `PageHeader.Root`: for a cover's buttons or an icon's picker of your own. */
export function usePageHeader(): UsePageHeader {
  const value = useContext(HeaderContext);
  if (!value) throw new Error("usePageHeader() must be inside <PageHeader.Root>.");
  return value;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** The words the header's parts say, for another language: wrap the editor in `<PageHeaderLabels.Provider value={…}>`. */
export interface PageHeaderLabels {
  /** The cover's name while it is a slider. */
  coverPosition: string;
  /** How the slider reads its value, from 0 (the cover's top) to 100. */
  coverPositionValue: (percent: number) => string;
}

/** The header's labels in English. */
export const defaultPageHeaderLabels: PageHeaderLabels = {
  coverPosition: "Cover position",
  coverPositionValue: (percent) => `${percent}% from the top`,
};

/** Other words for the header's parts. */
export const PageHeaderLabels = createContext<PageHeaderLabels>(defaultPageHeaderLabels);

/** Props for `PageHeader.Root`. */
export type PageHeaderRootProps = ComponentPropsWithoutRef<"div"> & { children?: ReactNode };

/**
 * The page's header, above its title: the cover, the icon, and buttons that add them. Put it inside
 * `Editor.Root`, just before `Editor.Content`, so it shares the page's grid (`data-page-header`).
 *
 * `data-cover` and `data-icon` while the page has them, `data-repositioning` while the cover is
 * being dragged, and `data-full-width` as the page has it.
 */
export function Root({ children, ...props }: PageHeaderRootProps) {
  const attrs = usePageAttrs();
  const [repositioning, setRepositioning] = useState(false);
  const [dragged, setDragged] = useState(attrs.coverPosition);
  const position = repositioning ? dragged : attrs.coverPosition;
  const { set, coverPosition } = attrs;
  const value = useMemo<UsePageHeader>(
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
  return (
    <HeaderContext.Provider value={value}>
      <div
        data-page-header=""
        data-cover={attrs.cover ? "" : undefined}
        data-icon={attrs.icon ? "" : undefined}
        data-full-width={attrs.fullWidth ? "" : undefined}
        data-repositioning={repositioning ? "" : undefined}
        {...props}
      >
        {children}
      </div>
    </HeaderContext.Provider>
  );
}

/** Props for `PageHeader.Cover`. */
export type PageCoverProps = Omit<ComponentPropsWithoutRef<"img">, "src">;

/** How far one arrow key moves the cover while repositioning, as a share of what can move. */
const KEY_STEP = 5;

/**
 * The cover image (`data-page-cover`), `object-position`ed to the page's `coverPosition`; nothing without a cover. While
 * repositioning it is a vertical slider: drag it, or press ↑ and ↓, then Enter keeps the position
 * and Escape puts it back.
 */
export function Cover({ style, alt = "", ...props }: PageCoverProps) {
  const header = usePageHeader();
  const labels = useContext(PageHeaderLabels);
  const img = useRef<HTMLImageElement>(null);
  const { moveProps } = useMove({
    onMove: ({ deltaY, pointerType }) => {
      if (pointerType === "keyboard") return header.moveBy(-Math.sign(deltaY) * KEY_STEP);
      const hidden = hiddenHeight(img);
      // Dragging the image down shows more of its top.
      if (hidden > 0) header.moveBy((-deltaY / hidden) * 100);
    },
  });
  if (!header.cover) return null;
  const keyDown = (e: KeyboardEvent<HTMLImageElement>) => {
    if (e.key === "Enter") header.savePosition();
    else if (e.key === "Escape") header.cancelReposition();
    else return;
    e.preventDefault();
  };
  const slider = header.repositioning
    ? mergeProps(moveProps, {
        role: "slider",
        tabIndex: 0,
        "aria-label": labels.coverPosition,
        "aria-orientation": "vertical" as const,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": Math.round(header.position),
        "aria-valuetext": labels.coverPositionValue(Math.round(header.position)),
        onKeyDown: keyDown,
      })
    : {};
  return (
    <img
      ref={img}
      src={header.cover}
      alt={alt}
      draggable={false}
      data-page-cover=""
      {...props}
      {...slider}
      style={{ objectPosition: `center ${header.position}%`, ...style }}
    />
  );
}

/** How much of an `object-fit: cover` image is cut off above and below. */
function hiddenHeight(ref: RefObject<HTMLImageElement | null>): number {
  const el = ref.current;
  if (!el?.naturalWidth) return 0;
  return (el.clientWidth * el.naturalHeight) / el.naturalWidth - el.clientHeight;
}

/** Props for `PageHeader.Icon`. */
export type PageIconProps = ComponentPropsWithoutRef<"span">;

/**
 * The page's icon, an emoji or an image (`data-image`); nothing without one. It is drawn for the
 * eye (`aria-hidden`): put it in a button that names what it does, such as "Change icon".
 */
export function Icon({ children, ...props }: PageIconProps) {
  const { icon } = usePageHeader();
  if (!icon) return null;
  const image = isImageIcon(icon);
  return (
    <span aria-hidden data-page-icon="" data-image={image ? "" : undefined} {...props}>
      {image ? <img src={icon} alt="" draggable={false} /> : icon}
      {children}
    </span>
  );
}
