import { type ComponentPropsWithoutRef, type ReactNode, createContext, useContext } from "react";
import { rectOf, useFloatingAt } from "../floating";
import { type UseSuggestionMenuOptions, useSuggestionMenu } from "./use-suggestion-menu";

export { type UseSuggestionMenuOptions, useSuggestionMenu } from "./use-suggestion-menu";

type MenuValue = ReturnType<typeof useSuggestionMenu<unknown>>;
const MenuContext = createContext<MenuValue | null>(null);

function useMenu(part: string): MenuValue {
  const value = useContext(MenuContext);
  if (!value) throw new Error(`<SuggestionMenu.${part}> must be inside <SuggestionMenu.Root>.`);
  return value;
}

export interface RootProps<T> extends UseSuggestionMenuOptions<T> {
  children?: ReactNode;
}

/**
 * A menu a trigger opens, as Notion's `/` and Slack's `@`. Unstyled: style the parts by their
 * `data-*` attributes. Needs `defineTrigger` in the editor's extensions.
 */
export function Root<T>({ children, ...options }: RootProps<T>) {
  const menu = useSuggestionMenu(options);
  return <MenuContext.Provider value={menu as MenuValue}>{children}</MenuContext.Provider>;
}

// biome-ignore lint/suspicious/noExplicitAny: the items' type is the Root's, which JSX can't pass down.
export interface PopupProps<T = any> extends Omit<ComponentPropsWithoutRef<"div">, "children"> {
  /** The items, or a function of what the query matched: `{(items) => items.map(…)}`. */
  children?: ReactNode | ((items: T[]) => ReactNode);
}

/** The floating list under the trigger, while it is open. `role="listbox"`; `data-side` says where it went. */
// biome-ignore lint/suspicious/noExplicitAny: see PopupProps.
export function Popup<T = any>({ children, style, ...props }: PopupProps<T>) {
  const menu = useMenu("Popup");
  const { open, editor } = menu;
  const floating = useFloatingAt(() => (open && editor.view ? rectOf(editor.view, open.from) : null), !!open, "bottom-start", open?.from);
  if (!open) return null;
  return (
    <div
      {...props}
      ref={floating.ref}
      id={menu.listId}
      role="listbox"
      data-slot="suggestion-menu-popup"
      data-side={floating.side}
      data-empty={menu.items.length === 0 || undefined}
      style={{ ...floating.style, ...style }}
      onMouseDown={(e) => {
        // Clicks keep the editor's focus and selection.
        e.preventDefault();
        props.onMouseDown?.(e);
      }}
    >
      {typeof children === "function" ? children(menu.items as T[]) : children}
    </div>
  );
}

export interface ItemProps<T = unknown> extends ComponentPropsWithoutRef<"div"> {
  item: T;
}

/** One option. `data-highlighted` while the arrows or the pointer are on it; a click picks it. */
export function Item<T>({ item, onClick, onPointerMove, ...props }: ItemProps<T>) {
  const menu = useMenu("Item");
  const index = menu.items.indexOf(item);
  const on = index === menu.highlighted;
  return (
    <div
      {...props}
      id={menu.itemId(index)}
      role="option"
      aria-selected={on}
      data-slot="suggestion-menu-item"
      data-highlighted={on || undefined}
      onPointerMove={(e) => {
        if (!on) menu.setHighlighted(index);
        onPointerMove?.(e);
      }}
      onClick={(e) => {
        menu.select(item);
        onClick?.(e);
      }}
    />
  );
}

/** Shown when nothing matches the query. */
export function Empty(props: ComponentPropsWithoutRef<"div">) {
  const menu = useMenu("Empty");
  if (menu.items.length) return null;
  return <div {...props} data-slot="suggestion-menu-empty" />;
}

/** What has been typed after the trigger, for a header ("People matching 'ad'"). */
export function useSuggestionQuery(): string {
  return useMenu("Query").query;
}
