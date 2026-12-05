import {
  type ComponentPropsWithRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { mergeRefs } from "react-aria";
import {
  Header,
  type HeaderProps,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  type ListBoxProps,
  ListBoxSection,
  SelectableCollectionContext,
  type ListBoxSectionProps,
  Separator as AriaSeparator,
  type SeparatorProps as AriaSeparatorProps,
} from "react-aria-components";
import { type UseSuggestionMenuOptions, useSuggestionMenu } from "./use-suggestion-menu";

export { type UseSuggestionMenuOptions, useSuggestionMenu } from "./use-suggestion-menu";

type MenuValue = ReturnType<typeof useSuggestionMenu<unknown>>;
const MenuContext = createContext<MenuValue | null>(null);

function useMenu(part: string): MenuValue {
  const value = useContext(MenuContext);
  if (!value) throw new Error(`<SuggestionMenu.${part}> must be inside <SuggestionMenu.Root>.`);
  return value;
}

/** Props for `SuggestionMenu.Root`: `useSuggestionMenu`'s options. */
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

const VIRTUAL_FOCUS = { shouldUseVirtualFocus: true, disallowTypeAhead: true };
/** `useListBox`'s option for the pointer moving the highlight, as in Notion's and Slack's menus; `ListBox` passes it on. */
const HOVER = { shouldFocusOnHover: true } as object;

/** Where `Empty` leaves what it shows, for the listbox's empty state. */
const EmptyContext = createContext<{ props: { current: EmptyProps | null }; setShown: (shown: boolean) => void } | null>(null);

/** Props for `SuggestionMenu.List`. */
// biome-ignore lint/suspicious/noExplicitAny: the items' type is the Root's, which JSX can't pass down.
export interface ListProps<T = any>
  extends Omit<
    ListBoxProps<T>,
    "children" | "items" | "renderEmptyState" | "selectionMode" | "onAction" | "shouldUseVirtualFocus" | "autoFocus" | "id" | "aria-label"
  > {
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** The items, or a function of what the query matched: `{(items) => items.map(…)}`. */
  children?: ReactNode | ((items: T[]) => ReactNode);
}

/**
 * The options, while the menu is open: React Aria's `ListBox`, with virtual focus, so focus stays
 * in the text and the text's `aria-activedescendant` points at the highlighted option. React Aria
 * gives the options their ids, `aria-setsize` and `aria-posinset`, labels the groups, moves the
 * highlight with the keys the text sends it and with the pointer, and scrolls it into view.
 */
// biome-ignore lint/suspicious/noExplicitAny: see ListProps.
export function List<T = any>({ children, onMouseDown, ...props }: ListProps<T>) {
  const menu = useMenu("List");
  // What `Empty` shows, written as it renders, and whether there is one.
  const emptyProps = useRef<EmptyProps | null>(null);
  const [hasEmpty, setHasEmpty] = useState(false);
  const [emptyContext] = useState(() => ({ props: emptyProps, setShown: setHasEmpty }));
  const { listRef, setActive } = menu;
  const [list, setList] = useState<HTMLDivElement | null>(null);

  // React Aria moves virtual focus with `focusin` events on the options, as it tells `useAutocomplete`.
  useEffect(() => {
    if (!list) return;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      const key = target.dataset.key;
      setActive(target === list || key === undefined ? null : { id: target.id, key });
    };
    list.addEventListener("focusin", onFocusIn);
    return () => list.removeEventListener("focusin", onFocusIn);
  }, [list, setActive]);

  if (!menu.open) return null;
  return (
    <EmptyContext.Provider value={emptyContext}>
      {/* As React Aria's `Autocomplete` gives its collection virtual focus. */}
      <SelectableCollectionContext.Provider value={VIRTUAL_FOCUS}>
        <ListBox
          data-slot="suggestion-menu-list"
          {...props}
          {...HOVER}
          ref={mergeRefs<HTMLDivElement>(listRef, (node: HTMLDivElement | null) => setList(node))}
          id={menu.listId}
          selectionMode="none"
          shouldFocusWrap
          autoFocus="first"
          onAction={menu.pick}
          renderEmptyState={() => (hasEmpty && emptyProps.current ? <div {...emptyProps.current} data-slot="suggestion-menu-empty" /> : null)}
          onMouseDown={(e) => {
            // Clicks keep the editor's focus and selection.
            e.preventDefault();
            onMouseDown?.(e);
          }}
        >
          {typeof children === "function" ? children(menu.items as T[]) : children}
        </ListBox>
      </SelectableCollectionContext.Provider>
    </EmptyContext.Provider>
  );
}

/** Props for `SuggestionMenu.Item`. */
export interface ItemProps<T = unknown> extends Omit<ListBoxItemProps, "id" | "value" | "textValue" | "render"> {
  item: T;
  /** The text a screen reader reads for it, when its content isn't plain text. Defaults to `itemToString`. */
  textValue?: string;
}

/**
 * One option: React Aria's `ListBoxItem`. `data-highlighted` (and React Aria's `data-focused`)
 * while the keys or the pointer are on it; a click or Enter picks it.
 */
export function Item<T>({ item, textValue, ...props }: ItemProps<T>) {
  const menu = useMenu("Item");
  return (
    <ListBoxItem
      data-slot="suggestion-menu-item"
      {...props}
      id={menu.keyOf(item)}
      textValue={textValue ?? menu.itemToString(item)}
      // No `href` here, so React Aria renders a div; it is given `data-highlighted` too.
      render={(dom, { isFocused }) => <div {...(dom as ComponentPropsWithRef<"div">)} data-highlighted={isFocused || undefined} />}
    />
  );
}

/** Props for `SuggestionMenu.Group`. */
export interface GroupProps extends Omit<ListBoxSectionProps<object>, "items" | "dependencies"> {}

/** Options under a heading (`GroupLabel`): `role="group"`, named by its label. */
export function Group(props: GroupProps) {
  return <ListBoxSection data-slot="suggestion-menu-group" {...props} />;
}

/** A group's heading, which names it for a screen reader. */
export function GroupLabel(props: HeaderProps) {
  return <Header data-slot="suggestion-menu-group-label" {...props} />;
}

/** A line between groups. */
export function Separator(props: Omit<AriaSeparatorProps, "elementType">) {
  return <AriaSeparator data-slot="suggestion-menu-separator" {...props} />;
}

/** Props for `SuggestionMenu.Empty`. */
export interface EmptyProps extends ComponentPropsWithoutRef<"div"> {}

/** Shown when nothing matches the query: the listbox's empty state. */
export function Empty(props: EmptyProps) {
  const empty = useContext(EmptyContext);
  if (!empty) throw new Error("<SuggestionMenu.Empty> must be inside <SuggestionMenu.List>.");
  // Rendered inside the list's collection, which keeps only options: the list shows it as React
  // Aria's empty state.
  empty.props.current = props;
  const { setShown } = empty;
  useLayoutEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, [setShown]);
  return null;
}

/** What has been typed after the trigger, for a header ("People matching 'ad'"). */
export function useSuggestionQuery(): string {
  return useMenu("Query").query;
}
