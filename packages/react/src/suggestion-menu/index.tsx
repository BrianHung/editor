import { type ComponentPropsWithoutRef, type ReactNode, createContext, useContext } from "react";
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
 *
 * It doesn't float: put `List` in a popover of your own, open while there is a trigger and
 * anchored to it. To have those in hand, call `useSuggestionMenu` and pass it to `Provider`.
 */
export function Root<T>({ children, ...options }: RootProps<T>) {
  const menu = useSuggestionMenu(options);
  return <MenuContext.Provider value={menu as MenuValue}>{children}</MenuContext.Provider>;
}

/** Gives the parts a menu from `useSuggestionMenu`, so the component that made it can position it. */
export function Provider<T>({ value, children }: { value: ReturnType<typeof useSuggestionMenu<T>>; children?: ReactNode }) {
  return <MenuContext.Provider value={value as MenuValue}>{children}</MenuContext.Provider>;
}

// biome-ignore lint/suspicious/noExplicitAny: the items' type is the Root's, which JSX can't pass down.
export interface ListProps<T = any> extends Omit<ComponentPropsWithoutRef<"div">, "children"> {
  /** The items, or a function of what the query matched: `{(items) => items.map(…)}`. */
  children?: ReactNode | ((items: T[]) => ReactNode);
}

/**
 * The options, while the menu is open: `role="listbox"`, the one the text's
 * `aria-activedescendant` points into. Focus stays in the text, so clicks here don't take it.
 */
// biome-ignore lint/suspicious/noExplicitAny: see ListProps.
export function List<T = any>({ children, ...props }: ListProps<T>) {
  const menu = useMenu("List");
  if (!menu.open) return null;
  return (
    <div
      {...props}
      id={menu.listId}
      role="listbox"
      data-slot="suggestion-menu-list"
      data-empty={menu.items.length === 0 || undefined}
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
