import { isImageIcon } from "@editor-components/page";
import { type ComponentPropsWithoutRef, createContext, type KeyboardEvent, type ReactNode, type RefObject, useContext, useMemo, useRef } from "react";
import { mergeProps, useMove } from "react-aria";
import type { UsePageHeader } from "./use-page-header";

/** The words the header's parts say, for another language: wrap the editor in `<PageHeaderLabels.Provider value={…}>`. */
export interface PageHeaderLabels {
  /** The cover's name while it is a slider. */
  coverPosition: string;
  /** How the slider reads its value, from 0 (the cover's top) to 100. */
  coverPositionValue: (percent: number) => string;
}

/** The English words. */
const english: PageHeaderLabels = {
  coverPosition: "Cover position",
  coverPositionValue: (percent) => `${percent}% from the top`,
};

/** Other words for any of them: `<PageHeaderLabels.Provider value={{ … }}>`; the rest stay English. */
export const PageHeaderLabels = createContext<Partial<PageHeaderLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function usePageHeaderLabels(): PageHeaderLabels {
  const words = useContext(PageHeaderLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

/** Props for `PageHeader.Root`. */
export type PageHeaderRootProps = ComponentPropsWithoutRef<"div"> & {
  /** The header's state, from `usePageHeader()`. */
  value: UsePageHeader;
  children?: ReactNode;
};

const HeaderContext = createContext<UsePageHeader | null>(null);

function useHeader(part: string): UsePageHeader {
  const value = useContext(HeaderContext);
  if (!value) throw new Error(`<PageHeader.${part}> must be inside <PageHeader.Root>.`);
  return value;
}

/**
 * The page's header, above its title: the cover, the icon, and buttons that add them, from
 * `usePageHeader()`. Put it inside `Editor.Root`, just before `Editor.Content`, so it shares the
 * page's grid (`data-slot="page-header"`).
 *
 * `data-cover` and `data-icon` while the page has them, `data-repositioning` while the cover is
 * being dragged, and `data-full-width` as the page has it.
 */
export function Root({ value, children, ...props }: PageHeaderRootProps) {
  return (
    <HeaderContext.Provider value={value}>
      <div
        data-slot="page-header"
        data-cover={value.cover ? "" : undefined}
        data-icon={value.icon ? "" : undefined}
        data-full-width={value.fullWidth ? "" : undefined}
        data-repositioning={value.repositioning ? "" : undefined}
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
 * The cover image (`data-slot="page-cover"`), `object-position`ed to the page's `coverPosition`; nothing without a cover. While
 * repositioning it is a vertical slider: drag it, or press ↑ and ↓, then Enter keeps the position
 * and Escape puts it back.
 */
export function Cover({ style, alt = "", ...props }: PageCoverProps) {
  const header = useHeader("Cover");
  const labels = usePageHeaderLabels();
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
      data-slot="page-cover"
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
 * The page's icon, an emoji or an image (`data-node="image"`); nothing without one. It is drawn for the
 * eye (`aria-hidden`): put it in a button that names what it does, such as "Change icon".
 */
export function Icon({ children, ...props }: PageIconProps) {
  const { icon } = useHeader("Icon");
  if (!icon) return null;
  const image = isImageIcon(icon);
  return (
    <span aria-hidden data-slot="page-icon" data-image={image ? "" : undefined} {...props}>
      {image ? <img src={icon} alt="" draggable={false} /> : icon}
      {children}
    </span>
  );
}
