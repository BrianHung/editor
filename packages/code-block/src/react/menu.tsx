import { useEditorState, useEditorView, useFloatingAt } from "@editor-components/react";
import { CODE_LANGUAGES, closeCodeLanguageMenu, codeLanguageMenu, languageLabel, setCodeLanguage } from "@editor-components/code-block";
import { type ComponentPropsWithoutRef, createContext, type KeyboardEvent, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

export interface CodeLanguage {
  id: string;
  label: string;
}

/** The open language menu: its block's language, the search, and what can be picked. */
export interface UseCodeLanguageMenu {
  open: boolean;
  /** The block's language. */
  language: string;
  query: string;
  setQuery: (query: string) => void;
  /** The languages the query finds, the block's own first if the list lacks it. */
  results: readonly CodeLanguage[];
  /** The index of the highlighted result, moved by the arrow keys. */
  highlighted: number;
  setHighlighted: (index: number) => void;
  /** Set the block's language, remember it for `onPick`, and close the menu. */
  pick: (language: string) => void;
  close: () => void;
}

/**
 * The language menu open in the nearest `<Editor.Root>`. `languages` is what it offers
 * (`CODE_LANGUAGES` by default); `onPick` hears each choice, to start the next block in it.
 */
export function useCodeLanguageMenu({
  languages = CODE_LANGUAGES,
  onPick,
}: {
  languages?: readonly CodeLanguage[];
  onPick?: (language: string) => void;
} = {}): UseCodeLanguageMenu {
  const view = useEditorView();
  const open = useEditorState(
    (state) => {
      const pos = codeLanguageMenu(state);
      return pos === null ? null : { pos, language: state.doc.nodeAt(pos)?.attrs.language as string };
    },
    (a, b) => a?.pos === b?.pos && a?.language === b?.language,
  );
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  // A fresh search each time it opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the open block changes.
  useEffect(() => {
    setQuery("");
    setHighlighted(0);
  }, [open?.pos]);
  const language = open?.language ?? "";
  const results = useMemo(() => {
    // One the list lacks (pasted, or set by an agent) still shows, at the top.
    const all = language && !languages.some((l) => l.id === language) ? [{ id: language, label: languageLabel(language) }, ...languages] : languages;
    const q = query.trim().toLowerCase();
    return q ? all.filter((l) => l.label.toLowerCase().includes(q) || l.id.includes(q)) : all;
  }, [languages, language, query]);
  const close = () => {
    if (!view) return;
    closeCodeLanguageMenu()(view.state, view.dispatch);
    view.focus();
  };
  const pick = (id: string) => {
    if (!view || !open) return;
    const { state } = view;
    setCodeLanguage(open.pos, id)(state, (tr) => view.dispatch(tr));
    closeCodeLanguageMenu()(view.state, view.dispatch);
    onPick?.(id);
    view.focus();
  };
  return {
    open: !!open,
    language,
    query,
    setQuery: (q) => {
      setQuery(q);
      setHighlighted(0);
    },
    results,
    highlighted: Math.min(highlighted, Math.max(results.length - 1, 0)),
    setHighlighted,
    pick,
    close,
  };
}

const Context = createContext<(UseCodeLanguageMenu & { listId: string }) | null>(null);

function useMenu(part: string) {
  const context = useContext(Context);
  if (!context) throw new Error(`<CodeLanguageMenu.${part}> must be inside <CodeLanguageMenu.Root>.`);
  return context;
}

let ids = 0;

/**
 * A searchable list of languages, hanging from the open block's language button. Renders only while
 * a menu is open. Put `Input`, `List` and `Empty` inside.
 */
export function Root({
  languages,
  onPick,
  style,
  children,
  ...props
}: { languages?: readonly CodeLanguage[]; onPick?: (language: string) => void } & ComponentPropsWithoutRef<"div">) {
  const view = useEditorView();
  const menu = useCodeLanguageMenu({ languages, onPick });
  const pos = useEditorState(codeLanguageMenu);
  const [listId] = useState(() => `code-languages-${++ids}`);
  const floating = useFloatingAt(
    () => {
      const dom = pos === null ? null : view?.nodeDOM(pos);
      const button = dom instanceof Element ? dom.querySelector("[data-slot=code-language]") : null;
      return button?.getBoundingClientRect() ?? null;
    },
    menu.open,
    "bottom-start",
    pos,
  );
  if (!menu.open) return null;
  return (
    <Context.Provider value={{ ...menu, listId }}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a container; onBlur only tracks whether focus left it. */}
      <div
        {...props}
        ref={floating.ref}
        data-slot="code-language-menu"
        data-side={floating.side}
        style={{ ...floating.style, ...style }}
        onBlur={(e) => {
          props.onBlur?.(e);
          if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) menu.close();
        }}
      >
        {children}
      </div>
    </Context.Provider>
  );
}

/** The search field, focused when the menu opens. Arrows move the highlight, Enter picks, Escape closes. */
export function Input({ onKeyDown, ...props }: ComponentPropsWithoutRef<"input">) {
  const { query, setQuery, results, highlighted, setHighlighted, pick, close, listId } = useMenu("Input");
  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const n = results.length;
    if (e.key === "ArrowDown" && n) setHighlighted((highlighted + 1) % n);
    else if (e.key === "ArrowUp" && n) setHighlighted((highlighted - 1 + n) % n);
    else if (e.key === "Enter" && results[highlighted]) pick(results[highlighted].id);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  };
  return (
    <input
      // biome-ignore lint/a11y/noAutofocus: the menu opens to search, as a combobox does.
      autoFocus
      role="combobox"
      aria-label="Search languages"
      aria-expanded
      aria-controls={listId}
      aria-activedescendant={results[highlighted] ? `${listId}-${highlighted}` : undefined}
      autoComplete="off"
      spellCheck={false}
      {...props}
      data-slot="code-language-input"
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      onKeyDown={keyDown}
    />
  );
}

/** The languages found; draw each with `children(language, state)`. */
export function List({
  children,
  ...props
}: Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  children: (language: CodeLanguage, state: { highlighted: boolean; selected: boolean }) => ReactNode;
}) {
  const { results, highlighted, setHighlighted, language, pick, listId } = useMenu("List");
  return (
    <div role="listbox" aria-label="Languages" {...props} id={listId} data-slot="code-language-list">
      {results.map((l, i) => (
        <div
          key={l.id || "plain"}
          id={`${listId}-${i}`}
          role="option"
          aria-selected={l.id === language}
          data-slot="code-language-option"
          data-highlighted={i === highlighted ? "" : undefined}
          data-selected={l.id === language ? "" : undefined}
          onMouseDown={(e) => e.preventDefault()}
          onMouseMove={() => i !== highlighted && setHighlighted(i)}
          onClick={() => pick(l.id)}
        >
          {children(l, { highlighted: i === highlighted, selected: l.id === language })}
        </div>
      ))}
    </div>
  );
}

/** Shown when the search finds nothing. */
export function Empty(props: ComponentPropsWithoutRef<"div">) {
  const { results } = useMenu("Empty");
  if (results.length) return null;
  return <div role="status" {...props} data-slot="code-language-empty" />;
}
