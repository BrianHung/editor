# Docs style guide

How the site's pages (`apps/site/content`) and the package READMEs are written. The model is Apple's
developer documentation: neutral, plain and short. `scripts/check-docs-voice.mjs` enforces the word
list below on the site's pages.

## Voice

- Open each page with one sentence that says what the thing is or does. Then the task, the code and
  the reference.
- Present tense, active voice. Address the reader rarely, as "you". Never "we", "our" or "us".
- Keep sentences short, about 20 words at most. One idea per sentence.
- No hype: "powerful", "blazing", "seamless", "beautiful". No filler: "simply", "just", "easily",
  "of course", "note that". No exclamation marks or emoji.
- Use a precise term only when the reader needs it. Define it once, at first use, and link to its
  section in [Concepts](/docs/concepts/). Otherwise use plain words: "the editor's state", not "the
  EditorState instance graph".
- Name behavior, not products: "Enter sends", not "the Slack preset". Product names appear only in
  the Gallery, the recipes and pages about a product's look.
- Bullets only for real lists. Headings in sentence case, except the fixed component headings below.
- Comment code only where it isn't obvious.

## Structure

- **Component pages** keep the shadcn layout: Installation, Usage, Composition, Examples, API
  Reference.
- **Guides** keep the "What's in it" table.
- **Extension pages and READMEs**: what it is, how to add it, its options and commands, then details.
- Cut what a reader doesn't need to use the thing: history, internals, comparisons that change
  nothing about how to use it.

## Glossary

One word per concept, on every page.

| Use | For | Not |
| --- | --- | --- |
| extension | A value that configures an editor: nodes, marks, keys, plugins. `table()`, `basicSetup()`. | feature, plugin, module |
| plugin | A ProseMirror plugin, and only that. | extension |
| part | An unstyled React piece from a package: `Find.Root`, `Editor.Content`. It renders no classes and shows its state in `data-*` and ARIA attributes. | headless part, primitive, component |
| component | A styled file from the registry that you copy into your project: `FindBar`, `SlashMenu`. | block (for a component), widget |
| registry | The shadcn/ui registry the components install from (`@editor/…`). | |
| block | A top-level piece of a document: a paragraph, a heading, an image. | |
| block type | An entry the `/` menu and Turn into offer (`blockType` facet). | |
| node, mark | ProseMirror's document pieces: a node is an element, a mark is formatting on text. | |
| schema | The set of nodes and marks a document may contain. | |
| state | The editor's state: document, selection and each plugin's state. | EditorState instance |
| transaction | A change to the state. Applying one gives the next state. | |
| command | A function that applies a change, or reports whether it can. | action |
| facet | A named slot that extensions add values to. | extension point |
| compartment | A part of the configuration that can change while the editor runs. | slot |
| effect | A typed value a transaction carries to a plugin. | meta |
| mode | What people may do: edit, suggest, comment or view. | |
| phrases | The editor's interface text, which you translate. | strings, messages |
| CSS variable | A custom property such as `--primary`. | |
| token | One of the editor's own CSS variables, `--editor-*`. | |
| theme | Values for the shadcn/ui color variables. | |
| look | A stylesheet that sets tokens and rules for one design. | style (as a noun), skin |
| people | Those who use the editor in an app. | the user, users |
| you | The developer reading the docs. | we, our |
| keys | Keyboard shortcuts, as written in a keymap (`Mod-b`). | keybindings, shortcuts |
| behavior, color | American spelling throughout. | behaviour, colour |

## Words to avoid

The check fails on these outside code: headless, powerful, blazing, seamless, seamlessly, beautiful,
beautifully, simply, just, easily, "of course", "note that", we, our, us, and an exclamation mark
ending a sentence.
