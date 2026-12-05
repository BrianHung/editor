# @editor-components/mentions

Inline mentions of people and pages for `@editor-components/core`. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps pointing at the same person or page when the text around it changes.

## Installation

```bash
npm i @editor-components/mentions
```

## Usage

```tsx
import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { defineMentions, insertMention } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { useSuggestionMenu } from "@editor-components/react";

const extension = union(
  defineBasicExtension(),
  withPriority(defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] }), Priority.high),
  defineMentions({ resolvePage: (title) => findPage(title) }),
  defineMentionViews(),
);

function PeopleMenu({ people }: { people: Person[] }) {
  const menu = useSuggestionMenu({
    kind: "mention",
    items: people,
    itemToString: (person) => person.name,
    onSelect: (person, view) => insertMention({ id: person.id, kind: "person", label: person.name })(view.state, view.dispatch),
  });
  // Put menu's list in a popover anchored to menu.anchor.
}
```

| Input | Result |
|---|---|
| `@` and a pick from the menu | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character and reopens its menu |

## The node

`mention`, with `attrs.id`, `attrs.kind` (`"person"` by default, `"page"`, or a kind of your own) and `attrs.label`.

In HTML it is `<span data-mention data-kind="person" data-id="u1">@Ada</span>`, and it reads back from the same. As plain text, such as `getText` or copied text, a person reads as `@Ada` and a page as its title. Change the prefixes, or add kinds, with `defineMentions({ kinds: { issue: { prefix: "#" } } })`.

## Commands

- `insertMention(attrs, range?)` puts a mention in, followed by a space, and closes the trigger menu. It replaces `range` if given, otherwise the open trigger and its query, otherwise the selection.
- `deleteMentionBefore()`, `selectMentionBefore()` and `mentionToText()` are what Backspace does after a mention with `backspace` set to `"delete"` (the default), `"select"` and `"text"`. `mentionToText` turns the mention back into text and reopens its trigger's menu.

For an editor not built with `@editor-components/core`, `mentionSpec(kinds)` is the `NodeSpec` and `pageLinkRule(schema, resolvePage)` the input rule.

## React

`defineMentionViews()` draws each mention with `MentionView`: a `[data-mention]` span that reads as its plain text, `@Ada`, with `data-kind`, `data-id`, and `data-selected` while it is the selected node. The prefix is its own `[data-mention-prefix]` span. It has no classes; style it by those attributes, or with the `--editor-mention-*` tokens in `@editor-components/react`'s `content.css`.

## License

MIT.
