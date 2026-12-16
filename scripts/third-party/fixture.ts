// Each extension point a package outside this repo uses, through the published entries only: typed by
// declaration merging (each `@ts-expect-error` fails the type-check if the merge didn't reach the
// type), then dispatched once in an editor, failing unless it took effect.
import { autocompleteOf, closeCompletion, type CompletionSource, completionSources, openCompletion } from "@editor-components/autocomplete";
import { defineBasicExtension } from "@editor-components/basic";
import { createState, dispatchTransaction, facets, resolveExtension, union } from "@editor-components/core";
import { defineEmbed, type EmbedProvider, embedProviders, insertEmbed } from "@editor-components/embed";
import { insertMedia } from "@editor-components/media";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { defineAudio } from "./audio";
import "./framework";
import { defineWikiPaste, WIKI } from "./paste-source";

const check = (ok: boolean, what: string) => {
  if (!ok) throw new Error(`third party: ${what}`);
};

const people: CompletionSource = (ctx) => {
  const at = ctx.trigger("@");
  return at && { from: at.from, queryFrom: at.queryFrom, options: [{ label: "Ada" }, { label: "Grace" }] };
};
const clips: EmbedProvider = {
  name: "clip-site",
  title: "Clip Site",
  match: (url) => (url.hostname === "clips.example" ? { src: `https://clips.example/frame${url.pathname}`, aspectRatio: 16 / 9 } : null),
  sandbox: ["allow-scripts"],
};
const extension = union(
  defineBasicExtension(),
  defineAudio(),
  defineEmbed(),
  embedProviders.of(clips),
  completionSources.of(people),
  defineWikiPaste(),
  facets.nodeComponents.of({ name: "audio", component: (node, doc) => Object.assign(doc.createElement("audio"), { src: node.attrs.src }) }),
);

const view = new EditorView(document.body.appendChild(document.createElement("div")), {
  state: createState(extension, { content: "<p></p>" }),
  dispatchTransaction,
});
const run = (command: Command) => command(view.state, view.dispatch, view);
const selected = () => (view.state.selection instanceof NodeSelection ? view.state.selection.node : null);

// MediaBlockAttrs
// @ts-expect-error `loop` is the audio block's boolean.
insertMedia("audio", { loop: "yes" });
check(run(insertMedia("audio", { src: "https://example.com/a.mp3", loop: true })), "insertMedia didn't put in the audio block");
check(selected()?.type.name === "audio" && selected()?.attrs.loop === true, "the audio block isn't in, selected, with its attributes");

// Embed providers
check(run(insertEmbed("https://clips.example/42")), "the provider didn't take its link");
check(selected()?.attrs.url === "https://clips.example/42", "the embed isn't in");

// Completion sources
const end = view.state.doc.content.size - 1;
const typed = view.state.tr.insertText("@", end);
view.dispatch(typed.setSelection(TextSelection.create(typed.doc, end + 1)));
run(openCompletion);
await new Promise((resolve) => setTimeout(resolve));
const labels = autocompleteOf(view.state)?.options.map((option) => option.completion.label);
check(labels?.join() === "Ada,Grace", `the source's options aren't listed: ${labels}`);

// Paste sources
run(closeCompletion);
view.dispatch(view.state.tr.delete(end, end + 1));
const before = view.state.doc.textContent;
const paste = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
  clipboardData: {
    types: [WIKI, "text/plain"],
    files: [],
    items: [],
    getData: (type: string) => ({ [WIKI]: "one\ntwo", "text/plain": "one two" })[type] ?? "",
  },
});
view.dom.dispatchEvent(paste);
check(view.state.doc.textContent === `${before}~one~two`, `the paste wasn't read by its source: ${view.state.doc.textContent}`);

// ComponentTypes
const { components } = resolveExtension(extension);
// @ts-expect-error a component is what the framework declared.
facets.nodeComponents.of({ name: "audio", component: "not a component" });
check(components.nodes.audio?.(view.state.doc, document).tagName === "AUDIO", "the framework's component isn't the audio block's");

view.destroy();
console.log("third party: every extension point took effect");
