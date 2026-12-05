# @editor-components/mentions

Inline mentions of people and pages for `@editor-components/core`. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps pointing at the same person or page when the text around it changes.

## Installation

```bash
npm i @editor-components/mentions
```

## Usage

```tsx
import { type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMentions, insertMention } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";

const people: CompletionSource = (ctx) => {
  const at = ctx.trigger("@", { spaced: true });
  if (!at) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    options: PEOPLE.map((person) => ({
      label: person.name,
      apply: (view, _, from, to) => insertMention({ id: person.id, kind: "person", label: person.name }, { from, to })(view.state, view.dispatch),
    })),
  };
};

const extension = union(
  defineBasicExtension(),
  defineAutocomplete({ sources: [people] }),
  defineMentions({ resolvePage: (title) => findPage(title) }),
  defineMentionViews(),
);
```

| Input | Result |
|---|---|
| `@` and a pick from the list | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character |

## The node

`mention`, with `attrs.id`, `attrs.kind` (`"person"` by default, `"page"`, or a kind of your own) and `attrs.label`.

In HTML it is `<span data-mention data-kind="person" data-id="u1">@Ada</span>`, and it reads back from the same. As plain text, such as `getText` or copied text, a person reads as `@Ada` and a page as its title. Change the prefixes, or add kinds, with `defineMentions({ kinds: { issue: { prefix: "#" } } })`.

## Commands

- `insertMention(attrs, range?)` puts a mention in, followed by a space. It replaces `range` if given (a completion's trigger and query), otherwise the selection.
- `deleteMentionBefore()`, `selectMentionBefore()` and `mentionToText()` are what Backspace does after a mention with `backspace` set to `"delete"` (the default), `"select"` and `"text"`. `mentionToText` turns the mention back into text; run autocomplete's `startCompletion` after it to open the list on that text.

For an editor not built with `@editor-components/core`, `mentionSpec(kinds)` is the `NodeSpec` and `pageLinkRule(schema, resolvePage)` the input rule.

## React

`defineMentionViews()` draws each mention with `MentionView`: a `[data-mention]` span that reads as its plain text, `@Ada`, with `data-kind`, `data-id`, and `data-selected` while it is the selected node. The prefix is its own `[data-mention-prefix]` span. It has no classes; style it by those attributes, or with the `--editor-mention-*` tokens in `@editor-components/react`'s `content.css`.

## License

MIT.
