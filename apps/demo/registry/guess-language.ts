/**
 * What code looks like, for highlighting a fence that names no language (`defineCodeHighlights`'s
 * `guessLanguage`): the first pattern that matches, or null for plain text. A fence's own word
 * (```js) left in the code is a hint too.
 */
const patterns: [string, RegExp][] = [
  ["json", /^\s*[[{]\s*"[^"]*"\s*:/],
  ["html", /^\s*<(!doctype|html|div|span|p|a|ul|li|head|body|script|style|section|button)\b/i],
  ["python", /^\s*(py|python)\s*$|^\s*(def \w+\(|class \w+[(:]|from [\w.]+ import |import \w+\s*$|print\()|:\s*\n\s{4}\S/m],
  ["bash", /^\s*(bash|sh|shell|zsh)\s*$|^\s*(\$ |npm |npx |pnpm |yarn |git |cd |ls |echo |sudo |curl |brew )/m],
  ["sql", /^\s*(sql\s*$|select\s.+\sfrom\s|insert into |create table |update \w+ set )/im],
  ["rust", /^\s*(rs|rust)\s*$|\bfn \w+\(|\blet mut \b|\bimpl\b.*\{/m],
  ["go", /^\s*go\s*$|^\s*package \w+\s*$|\bfunc (\(\w+ \*?\w+\) )?\w+\(/m],
  ["cpp", /^\s*(c\+\+|cpp)\s*$|#include\s*<|\bstd::/m],
  ["java", /^\s*java\s*$|\bpublic (static )?(class|void|final)\b|System\.out\.println/m],
  ["css", /^\s*css\s*$|^\s*[.#]?[\w-]+(\s*[,>]\s*[.#]?[\w-]+)*\s*\{\s*[\w-]+\s*:/m],
  ["typescript", /^\s*(ts|tsx|typescript)\s*$|\b(interface|type) \w+\s*[={<]|:\s*(string|number|boolean)\b/m],
  ["javascript", /^\s*(js|jsx|javascript)\s*$|\b(const|let|var|function|return|import|export)\b|=>|console\.\w+\(/m],
];

/** The language `code` looks like, or null for plain text. */
export function guessLanguage(code: string): string | null {
  for (const [language, pattern] of patterns) if (pattern.test(code)) return language;
  return null;
}
