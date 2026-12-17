import { createContext, forwardRef, type KeyboardEvent, type ReactNode, type RefObject, useContext, useMemo } from "react";
import { Part, type PartProps } from "@editor-components/react";
import { mergeProps, useMove, useObjectRef } from "react-aria";
import type { UsePageHeader } from "./use-page-header";
import { editorError } from "@editor-components/core/internal";

/** Whether a page's icon is an image's URL rather than an emoji: what the header draws it as. */
export const isImageIcon = (icon: string): boolean => /^(https?:|data:image\/|blob:|\/)/.test(icon);

/** The words the header's parts say, for another language: wrap the editor in `<PageHeaderLabels.Provider value={…}>`. */
export interface PageHeaderLabels {
  /** The cover's name while it is a slider. */
  coverPosition: string;
  /** How the slider reads its value, from 0 (the cover's top) to 100. */
  coverPositionValue: (percent: number) => string;
}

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
export interface RootProps extends PartProps<"div"> {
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
  return (
    <HeaderContext.Provider value={value}>
      <Part render={render}>
        <div
          data-slot="page-header"
          data-cover={value.cover ? "" : undefined}
          data-icon={value.icon ? "" : undefined}
          data-full-width={value.fullWidth ? "" : undefined}
          data-repositioning={value.repositioning ? "" : undefined}
          {...props}
          ref={ref}
        >
          {children}
        </div>
      </Part>
    </HeaderContext.Provider>
  );
});

/** Props for `PageHeader.Cover`. */
export type CoverProps = Omit<PartProps<"img">, "src">;

/** How far one arrow key moves the cover while repositioning, as a share of what can move. */
const KEY_STEP = 5;

/**
 * The cover image (`data-slot="page-cover"`), `object-position`ed to the page's `coverPosition`; nothing without a cover. While
 * repositioning it is a vertical slider: drag it, or press ↑ and ↓, then Enter keeps the position
 * and Escape puts it back.
 */
export const Cover = forwardRef<HTMLImageElement, CoverProps>(function Cover({ style, alt = "", render, ...props }, forwarded) {
  const header = useHeader("Cover");
  const labels = usePageHeaderLabels();
  const img = useObjectRef(forwarded);
  const { moveProps } = useMove({
    onMove: ({ deltaY, pointerType }) => {
      if (pointerType === "keyboard") return header.moveBy(-Math.sign(deltaY) * KEY_STEP);
      const hidden = hiddenHeight(img);
      // Dragging the image down shows more of its top.
      if (hidden > 0) header.moveBy((-deltaY / hidden) * 100);
    },
  });
  if (!header.cover) return null;
  const { onKeyDown: moveKeyDown, ...move } = moveProps;
  // After the app's own handler, which merges first: a key it took is left to it.
  const keyDown = (e: KeyboardEvent<HTMLImageElement>) => {
    if (e.defaultPrevented) return;
    if (e.key === "Enter") header.savePosition();
    else if (e.key === "Escape") header.cancelReposition();
    else return moveKeyDown?.(e);
    e.preventDefault();
  };
  const slider = header.repositioning
    ? {
        ...move,
        role: "slider",
        tabIndex: 0,
        "aria-label": labels.coverPosition,
        "aria-orientation": "vertical" as const,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": Math.round(header.position),
        "aria-valuetext": labels.coverPositionValue(Math.round(header.position)),
        onKeyDown: keyDown,
      }
    : {};
  return (
    <Part render={render}>
      <img
        {...mergeProps({ "data-slot": "page-cover", draggable: false }, props, slider)}
        ref={img}
        src={header.cover}
        alt={alt}
        style={{ objectPosition: `center ${header.position}%`, ...style }}
      />
    </Part>
  );
});

/** How much of an `object-fit: cover` image is cut off above and below. */
function hiddenHeight(ref: RefObject<HTMLImageElement | null>): number {
  const el = ref.current;
  if (!el?.naturalWidth) return 0;
  return (el.clientWidth * el.naturalHeight) / el.naturalWidth - el.clientHeight;
}

/** Props for `PageHeader.Icon`. */
export type IconProps = PartProps<"span">;

/**
 * The page's icon, an emoji or an image (`data-image`); nothing without one. It and its children are
 * drawn for the eye (`aria-hidden`): put it in a button that names what it does, such as "Change icon".
 */
export const Icon = forwardRef<HTMLSpanElement, IconProps>(function Icon({ children, render, ...props }, ref) {
  const { icon } = useHeader("Icon");
  if (!icon) return null;
  const image = isImageIcon(icon);
  return (
    <Part render={render}>
      <span aria-hidden data-slot="page-icon" data-image={image ? "" : undefined} {...props} ref={ref}>
        {image ? <img src={icon} alt="" draggable={false} /> : icon}
        {children}
      </span>
    </Part>
  );
});
