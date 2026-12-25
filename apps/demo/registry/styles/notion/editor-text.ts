// Notion's text: its copy of registry/editor-text.ts.
import { markAttributes, nodeAttributes, nodeContext, plugin, union } from "@editor-components/core";
import type { Mark, Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { cn } from "@/lib/utils";

// The text's look: the document's classes, then each node's and mark's, and the parts node views
// draw, by their data-slot. `nodeContext()` says where each block sits, for `data-*` variants:
// `data-in` names the nodes around it, nearest first, `data-after` the block before it, `data-depth`
// how many lists of its own kind it is in, and `data-first` and `data-last` mark a parent's ends.
// Tailwind reads `_` as a space, so a name with one is matched by its start: `data-[in^=toggle]`.

/** Each name's classes as its attributes: a string, or a function of the node or mark. */
function classes<T extends Node | Mark>(byName: Record<string, string | ((value: T) => string)>) {
  const attributes = (c: string | ((value: T) => string)) =>
    typeof c === "string" ? { class: c } : (value: T) => ({ class: c(value) });
  return Object.fromEntries(Object.entries(byName).map(([name, c]) => [name, attributes(c)]));
}

// The document's own rules wear `editor:` (theme.css), a layer under Tailwind's utilities, so a
// class given to Editor.Content wins over them, and so does each block's own margin.
const document = cn(
  "editor:min-h-lh editor:font-sans editor:text-(length:--editor-font-size) editor:leading-editor editor:font-normal",
  "editor:tracking-normal editor:text-foreground editor:outline-none",
  "editor:[&>*+*]:mt-editor-block [&>:first-child]:mt-0",
  "editor:[&.ProseMirror-hideselection]:caret-transparent",
  "editor:[&.ProseMirror-hideselection_*]:selection:bg-transparent",
  "editor:[&.resize-cursor]:cursor-col-resize",
  "editor:data-focus-mode:*:not-data-focused:opacity-30 editor:data-focus-mode:*:transition-opacity",
  // a page's typeface and text size (`pageAttrs`); editor.css lays out its grid
  "editor:data-[font=serif]:[--font-sans:Lyon-Text,Georgia,ui-serif,serif]",
  "editor:data-[font=mono]:[--font-sans:iawriter-mono,Nitti,Menlo,Courier,monospace]",
  // a page's blocks are apart by their own padding, as Notion's are
  "editor:data-page:[--editor-block-gap:0px]",
  // and the text's blocks inset by 2px, but those that draw a box, which keep it as a margin
  "editor:[&>:not(pre,blockquote,hr,aside,figure,:has(>table),:has(>:only-child>table),[data-node$=block])]:px-0.5",
  "editor:in-data-[slot=comment-popover]:*:px-0",
  "editor:selection:bg-primary/28",
  "editor:data-small-text:[--editor-font-size:0.875rem]",
  // in a message every block is a gap under the one before, whatever its own margin
  "in-data-[slot=message]:[&>*+*]:mt-editor-block",
);

// What plugins draw over the text, by the attribute each puts on its decoration.
const decorations = cn(
  "editor:[&_[data-placeholder]]:before:pointer-events-none editor:[&_[data-placeholder]]:before:float-start",
  "editor:[&_[data-placeholder]]:before:h-0 editor:[&_[data-placeholder]]:before:text-yellow-950/31.5",
  "editor:dark:[&_[data-placeholder]]:before:text-amber-50/30.5",
  "editor:[&_[data-placeholder]]:before:content-[attr(data-placeholder)]",
  "editor:[&_[data-inactive-selection]]:bg-editor-selection",
  // a comment, and the text being commented on, underlined in yellow
  "editor:[&_[data-comment]]:bg-yellow-400/13 editor:[&_[data-comment]]:border-b-2 editor:[&_[data-comment]]:pb-px",
  "editor:[&_[data-comment]]:border-yellow-300/65 editor:dark:[&_[data-comment]]:border-yellow-400/35.5",
  "editor:[&_[data-comment][data-active]]:bg-yellow-400/26.5",
  "editor:data-commenting:[&_[data-inactive-selection]]:bg-yellow-400/13",
  "editor:data-commenting:[&_[data-inactive-selection]]:border-b-2",
  "editor:data-commenting:[&_[data-inactive-selection]]:pb-px",
  "editor:data-commenting:[&_[data-inactive-selection]]:border-yellow-300/65",
  "editor:dark:data-commenting:[&_[data-inactive-selection]]:border-yellow-400/35.5",
  // a selected block's tint reaches 4px past its sides, and stops 2px short of its neighbours
  "editor:[&_[data-block-selected]]:rounded-[4px]",
  "editor:[&_[data-block-selected]]:[clip-path:inset(2px_-4px_round_4px)]",
  "editor:[&_[data-block-selected]]:shadow-[inset_0_0_0_100vmax_var(--editor-selected),0_0_0_4px_var(--editor-selected)]",
  "editor:[&_[data-toc-target]]:scroll-mt-16 editor:[&_[data-toc-target]]:rounded-[4px]",
  "editor:[&_[data-toc-target]]:bg-editor-selection",
  "editor:[&_mark]:text-inherit editor:[&_mark]:rounded-[max(0px,calc(var(--radius)-7px))]",
  "editor:[&_mark]:box-decoration-clone",
  "editor:[&_:not(span,mark)[data-background]]:rounded-[6px]",
  "editor:[&_span:has(>[data-slot=toggle-placeholder])]:contents",
  // a search's text and the completion after it, as one chip
  "editor:[&_[data-autocomplete-query]]:-mx-[5.5px] editor:[&_[data-autocomplete-query]]:p-[5.5px]",
  "editor:[&_[data-autocomplete-query]]:rounded-[6px] editor:[&_[data-autocomplete-query]]:bg-border/22.5",
  "editor:[&_[data-autocomplete-query]]:box-decoration-clone",
  "editor:[&_[data-autocomplete-query]:has(+.autocomplete-placeholder,+*>.autocomplete-placeholder)]:me-0",
  "editor:[&_[data-autocomplete-query]:has(+.autocomplete-placeholder,+*>.autocomplete-placeholder)]:pe-0",
  "editor:[&_[data-autocomplete-query]:has(+.autocomplete-placeholder,+*>.autocomplete-placeholder)]:rounded-e-none",
  // where a block dragged beside a column lands
  "editor:[&_[data-column-drop]]:relative editor:[&_[data-column-drop]]:after:pointer-events-none",
  "editor:[&_[data-column-drop]]:after:absolute editor:[&_[data-column-drop]]:after:inset-y-0",
  "editor:[&_[data-column-drop]]:after:w-0.5 editor:[&_[data-column-drop]]:after:bg-primary",
  "editor:[&_[data-column-drop]]:after:content-['']",
  "editor:[&_[data-column-drop=left]]:after:-start-1 editor:[&_[data-column-drop=right]]:after:-end-1",
);

// Another person's caret and selection, in their color.
const collaborators = cn(
  "editor:[&_[data-collaborator-selection]]:bg-(--editor-collab-color)/25",
  "editor:[&_[data-slot=collaborator-caret]]:relative editor:[&_[data-slot=collaborator-caret]]:-mx-px",
  "editor:[&_[data-slot=collaborator-caret]]:border-s-2",
  "editor:[&_[data-slot=collaborator-caret]]:border-(--editor-collab-color)",
  "editor:[&_[data-slot=collaborator-caret]]:before:absolute",
  "editor:[&_[data-slot=collaborator-caret]]:before:inset-y-0",
  "editor:[&_[data-slot=collaborator-caret]]:before:-inset-x-1",
  "editor:[&_[data-slot=collaborator-caret]]:before:content-['']",
  "editor:[&_[data-slot=collaborator-caret]]:before:pointer-events-auto",
  "editor:[&_[data-slot=collaborator-label]]:absolute editor:[&_[data-slot=collaborator-label]]:bottom-full",
  "editor:[&_[data-slot=collaborator-label]]:-start-0.5 editor:[&_[data-slot=collaborator-label]]:px-1",
  "editor:[&_[data-slot=collaborator-label]]:rounded-[3px] editor:[&_[data-slot=collaborator-label]]:rounded-es-none",
  "editor:[&_[data-slot=collaborator-label]]:bg-(--editor-collab-color)",
  "editor:[&_[data-slot=collaborator-label]]:text-primary-foreground",
  "editor:[&_[data-slot=collaborator-label]]:font-sans editor:[&_[data-slot=collaborator-label]]:text-[11px]",
  "editor:[&_[data-slot=collaborator-label]]:not-italic editor:[&_[data-slot=collaborator-label]]:font-medium",
  "editor:[&_[data-slot=collaborator-label]]:leading-4 editor:[&_[data-slot=collaborator-label]]:transition-opacity",
  "editor:motion-reduce:[&_[data-slot=collaborator-label]]:transition-none",
  "editor:[&_[data-slot=collaborator-caret][data-idle]:not(:hover)_[data-slot=collaborator-label]]:opacity-0",
);

/** Each heading level's classes. */
// A block's room is its padding, as Notion's is: 8px above and below one at the top, 3px in a list.
const padding = cn("not-data-in:py-2 in-data-[slot=comment-popover]:not-data-in:py-0 data-[in^=list]:py-0.75");
const headings: Record<number, string> = {
  1: cn("mt-0 text-[1.875em] font-semibold leading-[1.3]", padding, "not-data-in:pt-8 data-[in^=toggle]:mt-8"),
  2: cn("mt-0 text-[1.5em] font-semibold leading-[1.3]", padding, "not-data-in:pt-7"),
  3: cn("mt-0 text-[1.25em] font-semibold leading-[1.3]", padding, "not-data-in:pt-6 data-[in^=toggle]:mt-6"),
  4: cn("mt-[1em] text-[1.125em] font-semibold leading-[1.3]", padding),
  5: cn("mt-[1em] text-[1em] font-semibold leading-[1.3]", padding, "not-data-in:pt-0"),
  6: cn("mt-[1em] text-[0.875em] font-semibold leading-[1.3]", padding, "not-data-in:pt-0"),
};
/** A block that draws a box: in from the text's sides by 2px, and 8px from its neighbours. */
const boxed = cn(
  "not-data-in:mx-0.5 in-data-[slot=comment-popover]:not-data-in:mx-0",
  "not-data-in:mt-[calc(var(--editor-block-gap)+8px)] not-data-in:mb-2",
);

/** A list's markers, as lists in lists turn theirs. */
// Each item draws its own: a bullet or a number before it, by the list's depth.
const bullets = cn(
  "list-disc data-[depth=1]:list-[circle] data-[depth=2]:list-[editor-small-square]",
  "data-[depth=4]:list-[circle] data-[depth=5]:list-[editor-small-square]",
  "[--list-bullet:disc] data-[depth=1]:[--list-bullet:circle] data-[depth=2]:[--list-bullet:editor-small-square]",
  "data-[depth=4]:[--list-bullet:circle] data-[depth=5]:[--list-bullet:editor-small-square]",
);
const numbers = cn(
  "list-decimal data-[depth=1]:list-[lower-alpha] data-[depth=2]:list-[lower-roman]",
  "data-[depth=4]:list-[lower-alpha] data-[depth=5]:list-[lower-roman]",
  "[--list-number:decimal] data-[depth=1]:[--list-number:lower-alpha] data-[depth=2]:[--list-number:lower-roman]",
  "data-[depth=4]:[--list-number:lower-alpha] data-[depth=5]:[--list-number:lower-roman]",
);
/** A top-level list's room above and below: 5px, where it meets no other list. */
const listRoom = cn(
  "not-data-in:[&:not([data-after^=bullet],[data-after^=ordered],[data-after^=checklist])>:first-child]:pt-1.25",
  "not-data-in:[&:not(:has(+:is(ul,ol,[data-node^=checklist])))>:last-child]:pb-1.25",
);

/** A to-do's box, in a checklist item or a flat list's task. */
const checkbox = cn(
  "**:data-[slot=checklist-box]:relative **:data-[slot=checklist-box]:box-border",
  "**:data-[slot=checklist-box]:size-4",
  "**:data-[slot=checklist-box]:flex-none **:data-[slot=checklist-box]:mt-[calc((1lh-16px)/2)]",
  "**:data-[slot=checklist-box]:rounded-[1.5px] **:data-[slot=checklist-box]:border-[1.5px]",
  "**:data-[slot=checklist-box]:border-foreground/94.5 dark:**:data-[slot=checklist-box]:border-foreground/95.5",
  "**:data-[slot=checklist-box]:cursor-pointer",
);
/** A media block: an image, a video, a file or an embed, in a frame. */
const media = cn(
  "not-data-in:mx-0.5 in-data-[slot=comment-popover]:not-data-in:mx-0",
  "my-1 grid grid-cols-[minmax(0,var(--editor-media-width,max-content))] justify-center",
  "data-fill:grid-cols-[minmax(0,var(--editor-media-width,100%))] data-layout:grid-cols-[100%]",
  "data-empty:grid-cols-[100%]",
  "data-[align=start]:justify-start data-[align=end]:justify-end",
  "has-data-[slot=media-error]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-selected:**:data-inactive-selection:bg-transparent data-selected:**:selection:bg-transparent",
  "**:[figcaption]:w-0 **:[figcaption]:min-w-full **:[figcaption]:pt-1.5 **:[figcaption]:pb-1.5 **:[figcaption]:ps-0.5",
  "**:[figcaption]:text-[0.875em] **:[figcaption]:leading-[1.4] **:[figcaption]:text-foreground/66",
  "**:data-[slot=media-error-source]:text-foreground/54.5 **:data-[slot=media-error-source]:text-[0.75rem]",
  // the buttons to retry an upload or remove it, which read as links
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:px-1 **:[[data-slot$=-retry],[data-slot$=-remove]]:py-0",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:border-0 **:[[data-slot$=-retry],[data-slot$=-remove]]:bg-transparent",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:rounded-[4px]",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:text-inherit **:[[data-slot$=-retry],[data-slot$=-remove]]:underline",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:cursor-pointer",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:focus-visible:outline-2",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:focus-visible:outline-primary",
);
/** An image, a video or an embed uploading, or failed, with nothing to show yet: as wide as it can be. */
const uploading = cn(
  "group/media",
  "data-[status=uploading]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-[status=failed]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-[status=stale]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
);

export const editorText = union(
  nodeContext(),
  plugin.of(new Plugin({ props: { attributes: { class: cn(document, decorations, collaborators) } } })),
  nodeAttributes.of(
    classes<Node>({
      heading: ({ attrs }) => headings[attrs.level] ?? "",
      // a page's title, at its top; anywhere else, a first heading
      title: cn(
        "mt-0 text-[1.875em] font-semibold leading-[1.3]",
        padding,
        "not-data-in:pt-0 not-data-in:text-[2.5rem] not-data-in:font-bold not-data-in:leading-[1.2]",
        "data-[in^=toggle]:mt-8",
      ),
      blockquote: cn(boxed, "border-s-3 border-current py-0 pe-0 ps-5.5"),
      callout: cn(
        boxed,
        "flex gap-0 rounded-[10px] border border-transparent bg-border/85 p-3",
        "*:data-[slot=callout-icon]:flex *:data-[slot=callout-icon]:flex-none *:data-[slot=callout-icon]:self-start",
        "*:data-[slot=callout-icon]:items-center *:data-[slot=callout-icon]:justify-center",
        "*:data-[slot=callout-icon]:size-6 *:data-[slot=callout-icon]:mt-2 *:data-[slot=callout-icon]:text-[21.6px]",
        "*:data-[slot=callout-body]:flex-1 *:data-[slot=callout-body]:min-w-0 *:data-[slot=callout-body]:p-2",
      ),
      bullet_list: cn("ps-0.5 not-data-in:pe-0 in-data-[slot=comment-popover]:ps-0", bullets, listRoom),
      ordered_list: cn("ps-0 not-data-in:pe-0", numbers, listRoom),
      toggle_list: cn("ps-0.5 list-none not-data-in:pe-0 in-data-[slot=comment-popover]:ps-0", listRoom),
      list_item: cn(
        "mt-editor-block marker:[font:inherit] marker:tabular-nums",
        // a page's list starts where its first item does
        "[[data-page]>*>&]:first:mt-0",
        // a bullet or a number, drawn before the item
        "not-data-[in^=toggle]:relative list-none ps-[30px] in-data-[slot=comment-popover]:ps-8",
        "not-data-[in^=toggle]:before:absolute not-data-[in^=toggle]:before:start-0 not-data-[in^=toggle]:before:w-6",
        "not-data-[in^=toggle]:before:text-center",
        "data-[in^=bullet]:before:content-[counter(list-item,var(--list-bullet))] data-[in^=bullet]:before:mt-[2.5px]",
        "data-[in^=bullet]:before:[font:24px/1_Arial,sans-serif]",
        "data-[in^=ordered]:before:content-[counter(list-item,var(--list-number))_'.']",
        "data-[in^=ordered]:before:mt-0.75 data-[in^=ordered]:before:tabular-nums",
        // a toggle's summary, which its button sits beside, and the blocks it folds, right under it
        "data-[in^=toggle]:*:first:relative data-[in^=toggle]:[&>:first-child+*]:-mt-px",
        "data-[in^=toggle]:[&>:is(p,h1,h2,h3,h4,h5,h6):not(:first-child)]:py-2",
        "data-[in^=toggle]:[&>:is(p,h1,h2,h3,h4,h5,h6):not(:first-child)]:ps-0.5",
        "in-data-[slot=message-composer]:mt-0.5",
      ),
      checklist_item: cn(
        "flex items-start gap-0 ps-0 not-data-in:pe-0 not-data-in:py-0.75",
        // 8px above and below, where it meets no other list
        "not-data-in:[&:not([data-after^=bullet],[data-after^=ordered],[data-after^=checklist])]:pt-2",
        "not-data-in:[&:not(:has(+:is(ul,ol,[data-node^=checklist])))]:pb-2",
        checkbox,
        "*:data-[slot=checklist-box]:ms-1 *:data-[slot=checklist-box]:me-2.5",
        "in-data-[slot=comment-popover]:*:data-[slot=checklist-box]:me-3",
        "data-[checked=true]:**:data-[slot=checklist-box]:border-primary",
        "data-[checked=true]:**:data-[slot=checklist-box]:bg-primary",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:absolute",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:inset-0",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:block",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:content-['']",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:bg-primary-foreground",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M11.62%203.18a.876.876%200%200%201%201.5.9l-5.244%208.74a.876.876%200%200%201-1.414.12L2.966%208.86a.875.875%200%201%201%201.328-1.138L7%2010.879z%27/%3E%3C/svg%3E')_center/14px_no-repeat]",
        "*:data-[slot=checklist-text]:flex-1 *:data-[slot=checklist-text]:min-w-0",
        "data-[checked=true]:*:data-[slot=checklist-text]:text-current",
        "data-[checked=true]:*:data-[slot=checklist-text]:opacity-70",
        "data-[checked=true]:*:data-[slot=checklist-text]:line-through",
        "data-[checked=true]:*:data-[slot=checklist-text]:decoration-current/50",
      ),
      // A flat list's item (`flatList`): its marker, then its blocks.
      list: cn(
        "relative ps-8 [--list-number:decimal] not-data-in:pe-0",
        // a list in a list, or after one, a block gap under what is before it
        "[.list-content>&]:mt-editor-block [.prosemirror-flat-list+&]:mt-editor-block",
        "in-data-[slot=message-composer]:[.list-content>&]:mt-0.5",
        "in-data-[slot=message-composer]:[.prosemirror-flat-list+&]:mt-0.5",
        // 5px above and below a run of them at the top, where it meets no other list
        "not-data-in:[&:not([data-after=list])]:pt-1.25 not-data-in:[&:not(:has(+.prosemirror-flat-list))]:pb-1.25",
        "*:[.list-marker]:absolute *:[.list-marker]:start-0 *:[.list-marker]:flex *:[.list-marker]:justify-center",
        "*:[.list-marker]:w-6 *:[.list-marker]:py-0.75",
        "not-data-list-kind:*:[.list-marker]:hidden data-[list-kind=toggle]:*:[.list-marker]:hidden",
        "data-[list-kind=plain]:*:[.list-marker]:hidden data-[list-kind=plain]:ps-0",
        "data-[list-kind=plain]:[&>.list-content>:not(:first-child)]:ms-8",
        // a bullet or a number, drawn in the marker
        "data-[list-kind=bullet]:*:[.list-marker]:block data-[list-kind=bullet]:*:[.list-marker]:list-none",
        "data-[list-kind=bullet]:*:[.list-marker]:start-0.5",
        "data-[list-kind=ordered]:*:[.list-marker]:block data-[list-kind=ordered]:*:[.list-marker]:list-none",
        "data-[list-kind=ordered]:*:[.list-marker]:start-0.5",
        "in-data-[slot=comment-popover]:*:[.list-marker]:start-0",
        "data-[list-kind=bullet]:[--list-bullet:disc] data-[list-kind=bullet]:data-[depth=1]:[--list-bullet:circle]",
        "data-[list-kind=bullet]:data-[depth=2]:[--list-bullet:editor-small-square]",
        "data-[list-kind=bullet]:data-[depth=4]:[--list-bullet:circle]",
        "data-[list-kind=bullet]:data-[depth=5]:[--list-bullet:editor-small-square]",
        "data-[list-kind=bullet]:*:[.list-marker]:before:block",
        "data-[list-kind=bullet]:*:[.list-marker]:before:text-center",
        "data-[list-kind=bullet]:*:[.list-marker]:before:content-[counter(list-item,var(--list-bullet))]",
        "data-[list-kind=bullet]:*:[.list-marker]:before:-mt-[0.5px]",
        "data-[list-kind=bullet]:*:[.list-marker]:before:[font:24px/1_Arial,sans-serif]",
        "data-[list-kind=ordered]:*:[.list-marker]:before:block",
        "data-[list-kind=ordered]:*:[.list-marker]:before:text-center",
        "data-[list-kind=ordered]:*:[.list-marker]:before:content-[counter(editor-list,var(--list-number))_'.']",
        "data-[list-kind=ordered]:*:[.list-marker]:before:tabular-nums",
        // numbers count from the first of a run, or from the number it starts at
        "data-[list-kind=ordered]:[counter-increment:editor-list]",
        "data-[list-kind=ordered]:*:[.list-content]:[contain:style]",
        "data-[list-kind=ordered]:first:[counter-reset:editor-list]",
        "data-[list-kind=ordered]:[:not([data-list-kind=ordered])+&]:[counter-reset:editor-list]",
        "data-list-order:first:[counter-set:editor-list_var(--prosemirror-flat-list-order)]",
        "data-list-order:[:not([data-list-kind=ordered])+&]:[counter-set:editor-list_var(--prosemirror-flat-list-order)]",
        "data-[depth=1]:[--list-number:lower-alpha] data-[depth=2]:[--list-number:lower-roman]",
        "data-[depth=4]:[--list-number:lower-alpha] data-[depth=5]:[--list-number:lower-roman]",
        // a task's box, and its text faded and struck through once done
        "data-[list-kind=task]:ps-8 data-[list-kind=task]:*:[.list-marker]:start-0.5",
        "data-[list-kind=task]:*:[.list-marker]:justify-center",
        checkbox,
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:border-primary",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:bg-primary",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:absolute",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:inset-0",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:block",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:content-['']",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:bg-primary-foreground",
        "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M11.62%203.18a.876.876%200%200%201%201.5.9l-5.244%208.74a.876.876%200%200%201-1.414.12L2.966%208.86a.875.875%200%201%201%201.328-1.138L7%2010.879z%27/%3E%3C/svg%3E')_center/14px_no-repeat]",
        "data-list-checked:[&>.list-content>:first-child]:text-current",
        "data-list-checked:[&>.list-content>:first-child]:opacity-70",
        "data-list-checked:[&>.list-content>:first-child]:line-through",
        "data-list-checked:[&>.list-content>:first-child]:decoration-current/50",
        // a toggle's summary, and the blocks it folds right under it
        "data-[list-kind=toggle]:[&>.list-content>:first-child]:relative",
        "data-[list-kind=toggle]:[&>.list-content>:first-child+*]:-mt-px",
        "data-[list-kind=toggle]:[&>.list-content>:is(p,h1,h2,h3,h4,h5,h6):not(:first-child)]:py-2",
        "data-[list-kind=toggle]:[&>.list-content>:is(p,h1,h2,h3,h4,h5,h6):not(:first-child)]:ps-0.5",
      ),
      toggle_heading:
        "ps-7 *:first:relative [&>:not(:first-child)]:ms-1.5 not-data-in:data-first:*:first:mt-0 *:first:pb-2",
      code_block: cn(
        boxed,
        "rounded-[10px] border-0 bg-muted-foreground/9.5 px-5.5 py-9 font-mono text-[0.85em] [tab-size:2]",
        "[contain:inline-size]",
        "has-[>[data-slot=code-header]]:relative",
        "*:[code]:rounded-[4px] *:[code]:font-mono *:[code]:leading-[inherit] *:[code]:text-inherit",
        "*:[code]:[direction:ltr] *:[code]:[unicode-bidi:isolate]",
        "not-data-wrap:overflow-x-auto not-data-wrap:*:[code]:block not-data-wrap:*:[code]:w-fit",
        "not-data-wrap:*:[code]:min-w-full",
        "data-line-numbers:grid data-line-numbers:grid-cols-[auto_minmax(0,1fr)]",
        "data-line-numbers:*:[code]:[grid-area:1/2]",
        "data-[in^=code]:m-0",
      ),
      code_figure: cn(
        boxed,
        "*:[figcaption]:pt-1.5 *:[figcaption]:pb-1.5 *:[figcaption]:ps-0.5 *:[figcaption]:font-sans",
        "*:[figcaption]:text-[0.875em] *:[figcaption]:leading-[1.4]",
        "*:[figcaption]:text-muted-foreground/95.5 dark:*:[figcaption]:text-foreground/67.5",
      ),
      horizontal_rule: cn(
        "not-data-in:mx-0.5 in-data-[slot=comment-popover]:not-data-in:mx-0",
        "my-1.5 border-0 border-t border-destructive/13 dark:border-yellow-50/10",
      ),
      column_list: "flex gap-11.5 max-sm:flex-col max-sm:gap-0",
      column: cn(
        "flex-[var(--editor-column-preview-width,var(--editor-column-width,1))_1_0] min-w-0 py-3",
        "[&>*+*]:mt-editor-block",
        "max-sm:flex-none max-sm:py-0 max-sm:data-[after=column]:mt-editor-block",
        "data-[column-drop=left]:after:-start-6 data-[column-drop=right]:after:-end-6",
      ),
      // A table's view: its wrapper, which scrolls it, then the table.
      table: cn(
        "not-data-in:mb-5 not-data-in:py-2",
        // on a page, a table spans the page, its text where the page's text is
        "[[data-page]>&]:col-[full-start/full-end]",
        "[[data-page]>&]:*:data-[node=table]:ps-[calc(var(--editor-page-inset)+8px)]",
        "[[data-page]>&]:*:data-[node=table]:pe-(--editor-page-inset)",
        "*:data-[node=table]:overflow-x-auto *:data-[node=table]:overflow-y-hidden",
        "*:data-[node=table]:[scrollbar-color:auto]",
        "**:[table]:w-0 **:[table]:border-collapse **:[table]:table-fixed **:[col]:w-30",
        "**:[.column-resize-handle]:absolute **:[.column-resize-handle]:-inset-y-px",
        "**:[.column-resize-handle]:-right-0.5",
        "**:[.column-resize-handle]:z-1 **:[.column-resize-handle]:w-0.75 **:[.column-resize-handle]:bg-primary",
        "**:[.column-resize-handle]:pointer-events-none",
        "[&_tbody>:not(tr,td,th):has(>[data-table-preview])]:contents",
        // the cells selected, outlined in the selection's color at the selection's edges
        "**:[.selectedCell]:after:pointer-events-none **:[.selectedCell]:after:absolute",
        "**:[.selectedCell]:after:inset-0",
        "**:[.selectedCell]:after:border-0 **:[.selectedCell]:after:border-solid",
        "**:[.selectedCell]:after:border-primary",
        "**:[.selectedCell]:after:bg-transparent **:[.selectedCell]:after:content-['']",
        "**:[.selectedCell[data-selection-edge~=top]]:after:border-t-2",
        "**:[.selectedCell[data-selection-edge~=bottom]]:after:border-b-2",
        "**:[.selectedCell[data-selection-edge~=left]]:after:border-l-2",
        "**:[.selectedCell[data-selection-edge~=right]]:after:border-r-2",
      ),
      table_row: "[&>:not(tr,td,th):has(>[data-table-preview])]:contents",
      table_cell: "relative border border-border px-2.25 py-1.75 align-top text-start text-[14px] leading-5",
      table_header: cn(
        "relative border border-border bg-muted-foreground/9.5 px-2.25 py-1.75 align-top text-start text-[14px]",
        "leading-5",
        "font-medium",
        // the header row stays in view as the table scrolls under it
        "[tr:first-child>&]:z-2 [tr:first-child>&]:[transform:translateY(var(--editor-table-header-offset,0px))]",
        "[[data-stuck]>tbody>tr:first-child>&]:[box-shadow:0_1px_0_var(--border)]",
      ),
      math_block: cn(
        "my-2 cursor-pointer overflow-x-auto px-2 py-1 text-center",
        "data-editing:bg-editor-selection [&.ProseMirror-selectednode]:bg-editor-selection pointer-fine:hover:bg-muted",
        "**:data-[slot=math-render]:[direction:ltr] **:data-[slot=math-render]:[unicode-bidi:isolate]",
        "rounded-[10px] data-invalid:bg-destructive/8.5 data-invalid:text-destructive/76.5 data-invalid:text-start",
        "dark:data-invalid:bg-destructive/23.5 dark:data-invalid:text-destructive/90",
        // with nothing in it, a button to write an equation
        "[&[data-empty]:not([data-editing=in-place])]:flex [&[data-empty]:not([data-editing=in-place])]:items-center",
        "[&[data-empty]:not([data-editing=in-place])]:py-3 [&[data-empty]:not([data-editing=in-place])]:ps-3",
        "[&[data-empty]:not([data-editing=in-place])]:pe-9",
        "[&[data-empty]:not([data-editing=in-place])]:bg-destructive/9",
        "dark:[&[data-empty]:not([data-editing=in-place])]:bg-border",
        "[&[data-empty]:not([data-editing=in-place])]:text-foreground/66",
        "[&[data-empty]:not([data-editing=in-place])]:text-[0.875rem]",
        "[&[data-empty]:not([data-editing=in-place])]:text-start",
        "[&[data-empty]:not([data-editing=in-place])]:before:size-6.25",
        "[&[data-empty]:not([data-editing=in-place])]:before:me-3",
        "[&[data-empty]:not([data-editing=in-place])]:before:flex-none",
        "[&[data-empty]:not([data-editing=in-place])]:before:bg-current",
        "[&[data-empty]:not([data-editing=in-place])]:before:content-['']",
        "[&[data-empty]:not([data-editing=in-place])]:before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M18%207V5a1%201%200%200%200-1-1H6.5a.5.5%200%200%200-.4.8l4.5%206a2%202%200%200%201%200%202.4l-4.5%206a.5.5%200%200%200%20.4.8H17a1%201%200%200%200%201-1v-2%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      math_inline: cn(
        "cursor-pointer rounded-[max(0px,calc(var(--radius)-6px))] px-[0.25em]",
        "data-editing:bg-editor-selection [&.ProseMirror-selectednode]:bg-editor-selection pointer-fine:hover:bg-muted",
        "**:data-[slot=math-render]:[direction:ltr] **:data-[slot=math-render]:[unicode-bidi:isolate]",
        "data-invalid:bg-destructive/8.5 data-invalid:text-destructive/76.5",
        "dark:data-invalid:bg-destructive/23.5 dark:data-invalid:text-destructive/90",
        // with nothing in it, or nothing it can draw, an icon before it
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:inline-flex",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:items-center",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:bg-destructive/9",
        "dark:[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:bg-border",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:text-foreground/66",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:size-[1.1em]",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:me-[0.2em]",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:bg-current",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:content-['']",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%272%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M3%2012h3.28a1%201%200%200%201%20.948.684l2.298%207.934a.5.5%200%200%200%20.96-.044L13.82%204.771A1%201%200%200%201%2014.792%204H21%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      mention: cn(
        "mx-0 inline-block max-w-full overflow-hidden text-ellipsis align-bottom",
        "rounded-none bg-transparent p-0 font-medium text-foreground/62 box-decoration-clone",
        "dark:text-primary-foreground/46",
        "data-selected:bg-editor-selection [&.ProseMirror-selectednode]:bg-editor-selection",
        "data-loading:text-muted-foreground",
        "data-[kind=link]:cursor-pointer data-[kind=page]:text-foreground dark:data-[kind=page]:text-foreground",
        "data-[kind=date]:font-normal",
      ),
      image: cn(
        media,
        uploading,
        "*:[img]:mx-auto *:[img]:block *:[img]:max-w-full *:[img]:rounded-[max(0px,calc(var(--radius)-8px))]",
      ),
      video: cn(
        media,
        uploading,
        "*:[video]:mx-auto *:[video]:block *:[video]:max-w-full",
        "*:[video]:rounded-[max(0px,calc(var(--radius)-8px))]",
      ),
      image_inline: cn(
        "inline h-[1.2em] w-auto align-[-0.2em] rounded-[2px]",
        "[&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-primary",
      ),
      embed: cn(
        media,
        uploading,
        "**:[iframe]:block **:[iframe]:size-full **:[iframe]:border-0 **:[iframe]:rounded-[inherit]",
        // a provider's page paints its own light card; any other page takes the editor's scheme once loaded
        "not-data-[provider=iframe]:**:[iframe]:scheme-light data-loading:**:[iframe]:scheme-light",
      ),
      file: cn(
        media,
        "my-px not-data-in:mx-0 not-data-empty:p-1.5 data-[status=uploading]:**:data-[slot=file-link]:cursor-default",
        "**:data-[slot=file-link]:flex **:data-[slot=file-link]:flex-1 **:data-[slot=file-link]:items-center",
        "**:data-[slot=file-link]:gap-0.75 **:data-[slot=file-link]:min-w-0 **:data-[slot=file-link]:min-h-7",
        "**:data-[slot=file-link]:p-0.5 **:data-[slot=file-link]:text-inherit **:data-[slot=file-link]:no-underline",
        "**:data-[slot=file-link]:cursor-pointer **:data-[slot=file-link]:before:size-5",
        "**:data-[slot=file-link]:before:flex-none",
        "**:data-[slot=file-link]:before:bg-current **:data-[slot=file-link]:before:content-['']",
        "**:data-[slot=file-link]:before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M15%202H6a2%202%200%200%200-2%202v16a2%202%200%200%200%202%202h12a2%202%200%200%200%202-2V7Z%27/%3E%3Cpath%20d=%27M14%202v4a2%202%200%200%200%202%202h4%27/%3E%3Cpath%20d=%27M12%2012v6%27/%3E%3Cpath%20d=%27m15%2015-3-3-3%203%27/%3E%3C/svg%3E')_center/80%_no-repeat]",
        "**:data-[slot=file-progress]:h-1 **:data-[slot=file-progress]:w-16 **:data-[slot=file-progress]:flex-none",
        "**:data-[slot=file-progress]:ms-1.5 **:data-[slot=file-progress]:overflow-hidden",
        "**:data-[slot=file-progress]:border-0",
        "**:data-[slot=file-progress]:rounded-[2px] **:data-[slot=file-progress]:appearance-none",
        "**:data-[slot=file-progress]:bg-border/67.5 **:data-[slot=file-progress]:text-primary",
        "[&_[data-slot=file-progress]::-webkit-progress-bar]:bg-transparent",
        "[&_[data-slot=file-progress]::-webkit-progress-value]:bg-primary",
        "[&_[data-slot=file-progress]::-moz-progress-bar]:bg-primary",
        "**:data-[slot=file-error]:ms-1.5 **:data-[slot=file-error]:flex-none **:data-[slot=file-error]:text-[12px]",
        "**:data-[slot=file-error]:text-destructive/83.5 dark:**:data-[slot=file-error]:text-destructive/88.5",
        "**:data-[slot=file-retry]:ms-1 **:data-[slot=file-retry]:flex-none **:data-[slot=file-retry]:text-[12px]",
        "**:data-[slot=file-remove]:ms-1 **:data-[slot=file-remove]:flex-none **:data-[slot=file-remove]:text-[12px]",
      ),
      "bookmark-card": cn(
        "flex min-h-27 overflow-hidden rounded-[10px] border border-muted-foreground/32 dark:border-yellow-50/10",
        "select-none text-inherit no-underline pointer-fine:hover:bg-border/22.5",
      ),
      "bookmark-description": "line-clamp-2 text-xs leading-4 text-muted-foreground",
      "bookmark-icon": "size-4 flex-none",
      "bookmark-image": "max-w-62.5 min-h-full flex-[1_1_180px] object-cover",
      "bookmark-text": "flex min-w-0 flex-[4_1_180px] flex-col gap-1 px-3.5 pt-3 pb-3.5",
      "bookmark-title":
        "overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-5 in-data-loading:text-muted-foreground",
      "bookmark-url": cn(
        "mt-auto flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs leading-4",
        "*:[span]:overflow-hidden *:[span]:text-ellipsis",
      ),
      "code-header": cn(
        "pointer-events-none absolute start-auto end-1.5 top-1.5 flex items-center justify-between gap-2.25",
        "whitespace-normal select-none rounded-none border-0 bg-transparent",
        "font-sans text-xs leading-6 transition-opacity duration-120 ease-[cubic-bezier(0.23,1,0.32,1)]",
        "**:[button]:inline-flex **:[button]:h-6 **:[button]:items-center **:[button]:justify-center",
        "**:[button]:px-1.5 **:[button]:py-0 **:[button]:rounded-[4px] **:[button]:border-0",
        "**:[button]:bg-transparent **:[button]:text-foreground/54 **:[button]:cursor-pointer",
        "**:[button]:opacity-0 **:[button]:transition-opacity **:[button]:duration-120",
        "**:[button]:ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:**:[button]:transition-none",
        "**:[button[aria-pressed=true]]:text-foreground/54",
        "pointer-fine:**:[button]:hover:bg-muted pointer-fine:**:[button]:hover:text-foreground/54",
        // its buttons show while the block is pointed at, focused or has its menu open, and always on touch
        "[pre:hover>&]:**:[button]:opacity-100 [pre:focus-within>&]:**:[button]:opacity-100",
        "[pre[data-menu-open]>&]:**:[button]:opacity-100 **:[button]:focus-visible:opacity-100",
        "**:data-copied:opacity-100 [@media(hover:none)]:**:[button]:opacity-100",
        "**:data-[slot=code-actions]:ms-auto **:data-[slot=code-actions]:flex",
        "**:data-[slot=code-actions]:**:[button]:w-6 **:data-[slot=code-actions]:**:[button]:p-0",
        "**:data-[slot=page-code-header-delete]:hidden **:data-[slot=page-code-header-delete]:items-center",
        "**:data-[slot=page-code-header-delete]:before:mx-0.5 **:data-[slot=page-code-header-delete]:before:h-4",
        "**:data-[slot=page-code-header-delete]:before:w-px **:data-[slot=page-code-header-delete]:before:bg-border",
        "**:data-[slot=page-code-header-delete]:before:content-['']",
      ),
      "code-language": "in-data-[slot=code-header]:px-1.5",
      "code-gutter": "hidden [grid-area:1/1] box-content min-w-[2ch] pe-4 text-end text-muted-foreground",
      "code-preview": "sticky start-0 font-sans empty:hidden in-data-line-numbers:col-span-full",
      "editor-drop-indicator": cn(
        "absolute z-50 -mt-0.5 h-0.75 rounded-full bg-primary",
        "[:has([data-column-drop])>&]:hidden",
      ),
      "editor-invisible-character": cn(
        "text-yellow-950/31.5 data-[kind=space]:relative dark:text-amber-50/30.5",
        "data-[kind=space]:before:absolute data-[kind=space]:before:inset-0 data-[kind=space]:before:text-center",
        "data-[kind=space]:before:content-['·'] data-[kind=break]:before:content-['¬']",
        "data-[kind=paragraph]:before:content-['¶']",
      ),
      "editor-markdown-mark": "select-none text-muted-foreground",
      "embed-unsupported": cn(
        "flex min-h-12 flex-col items-start gap-0.5 rounded-[10px] bg-accent/55 px-3.5 py-3",
        "text-[0.875rem] text-foreground/65 *:[a]:text-foreground *:[a]:underline",
      ),
      "file-name": "min-w-0 overflow-hidden text-ellipsis whitespace-pre in-data-[status=uploading]:opacity-60",
      "file-row": "flex min-w-0 flex-1 items-center",
      "file-size": "ms-0.75 flex-none whitespace-pre text-[12px] leading-4 text-foreground/66",
      "math-render": cn(
        "in-[[data-node=math_block][data-editing=in-place]]:mt-1",
        "in-[[data-node=math_block][data-editing=in-place]]:pt-1",
        "in-[[data-node=math_block][data-editing=in-place]]:border-t",
        "in-[[data-node=math_block][data-editing=in-place]]:border-destructive/9",
        "dark:in-[[data-node=math_block][data-editing=in-place]]:border-border",
        "in-data-loading:font-mono in-data-loading:text-[0.875em]",
      ),
      "math-source": cn(
        "cursor-text font-mono text-[0.875em]",
        "in-data-[node=math_inline]:empty:not-[[hidden]]:inline-block",
        "in-data-[node=math_inline]:empty:not-[[hidden]]:min-w-[1ch]",
        "in-data-[node=math_block]:not-[[hidden]]:block in-data-[node=math_block]:not-[[hidden]]:py-1",
        "in-data-[node=math_block]:not-[[hidden]]:text-start",
      ),
      "media-error": cn(
        "flex min-h-60 flex-col items-center justify-center gap-1 aspect-(--editor-media-aspect,auto) p-4",
        "rounded-[max(0px,calc(var(--radius)-8px))] bg-foreground/3.5 text-center text-sm leading-normal",
        "text-foreground/76.5 before:mb-1 before:size-8 before:bg-foreground/54.5 before:content-['']",
        "before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M21%2012V5a2%202%200%200%200-2-2H5a2%202%200%200%200-2%202v14a2%202%200%200%200%202%202h7%27/%3E%3Ccircle%20cx=%279%27%20cy=%279%27%20r=%272%27/%3E%3Cpath%20d=%27m21%2015-3.086-3.086a2%202%200%200%200-2.828%200L6%2021%27/%3E%3Cpath%20d=%27M19%2016v3%27/%3E%3Cpath%20d=%27M19%2022h.01%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      "media-frame": cn(
        "relative min-w-0 cursor-default after:pointer-events-none",
        "*:[img,video]:block *:[img,video]:h-auto *:[img,video]:w-full",
        "*:[img,video]:aspect-(--editor-media-aspect,auto)",
        "*:[img,video]:rounded-[max(0px,calc(var(--radius)-8px))] *:[video]:bg-foreground/3.5 *:[video]:object-contain",
        "in-data-[status=uploading]:*:[img,video]:opacity-50",
        // a selected block's tint, over the frame
        "in-[[data-selected]:not([data-empty])]:after:absolute in-[[data-selected]:not([data-empty])]:after:-inset-1.5",
        "in-[[data-selected]:not([data-empty])]:after:z-2 in-[[data-selected]:not([data-empty])]:after:rounded-[4px]",
        "in-[[data-selected]:not([data-empty])]:after:bg-editor-selection",
        "in-[[data-selected]:not([data-empty])]:after:content-['']",
        // an image or a video uploading, or failed, with nothing to show yet: a box of its shape
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:grid",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:place-items-center",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:min-h-16",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:bg-accent/55",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:aspect-(--editor-media-aspect,16/9)",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:rounded-[2px]",
        // a file's row
        "in-data-[node=file]:flex in-data-[node=file]:items-center",
        "in-data-[node=file]:rounded-[max(0px,calc(var(--radius)-6px))]",
        "in-data-[node=file]:transition-colors in-data-[node=file]:duration-20 in-data-[node=file]:ease-in",
        "pointer-fine:in-[[data-node=file]:not([data-empty])]:hover:bg-foreground/6",
        // an embed's frame, or none while it has nothing to show
        "in-data-[node=embed]:h-(--editor-media-height,auto) in-data-[node=embed]:aspect-(--editor-media-aspect,auto)",
        "in-data-[node=embed]:rounded-[max(0px,calc(var(--radius)-8px))] in-data-[node=embed]:bg-foreground/3.5",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:h-auto",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:aspect-auto",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:bg-transparent",
        // and a spinner in its middle while it loads
        "in-[[data-node=embed][data-loading]]:before:absolute in-[[data-node=embed][data-loading]]:before:top-1/2",
        "in-[[data-node=embed][data-loading]]:before:start-1/2 in-[[data-node=embed][data-loading]]:before:-m-2",
        "in-[[data-node=embed][data-loading]]:before:size-4 in-[[data-node=embed][data-loading]]:before:rounded-full",
        "in-[[data-node=embed][data-loading]]:before:border-2",
        "in-[[data-node=embed][data-loading]]:before:border-foreground/63",
        "dark:in-[[data-node=embed][data-loading]]:before:border-foreground/67.5",
        "in-[[data-node=embed][data-loading]]:before:border-e-transparent",
        "in-[[data-node=embed][data-loading]]:before:content-['']",
        "in-[[data-node=embed][data-loading]]:before:animate-[editor-embed-spin_0.8s_linear_infinite]",
        "motion-reduce:in-[[data-node=embed][data-loading]]:before:[animation-duration:2.4s]",
      ),
      "media-placeholder": cn(
        "flex w-full cursor-pointer items-center rounded-[10px] border-0 bg-accent/55 py-3 ps-3 pe-9",
        "text-start text-sm leading-normal text-foreground/65 hover:bg-accent/55 aria-expanded:bg-accent/55",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "before:me-3 before:size-5 before:flex-none before:bg-foreground/55 before:content-['']",
        "dark:before:bg-foreground/67.5",
        "before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Crect%20width=%2718%27%20height=%2718%27%20x=%273%27%20y=%273%27%20rx=%272%27%20ry=%272%27/%3E%3Ccircle%20cx=%279%27%20cy=%279%27%20r=%272%27/%3E%3Cpath%20d=%27m21%2015-3.086-3.086a2%202%200%200%200-2.828%200L6%2021%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
        "in-data-[node=video]:before:mask-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Crect%20width=%2718%27%20height=%2718%27%20x=%273%27%20y=%273%27%20rx=%272%27/%3E%3Cpath%20d=%27m10%208.5%205%203.5-5%203.5z%27/%3E%3C/svg%3E')]",
        "in-data-[node=file]:before:mask-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M15%202H6a2%202%200%200%200-2%202v16a2%202%200%200%200%202%202h12a2%202%200%200%200%202-2V7Z%27/%3E%3Cpath%20d=%27M14%202v4a2%202%200%200%200%202%202h4%27/%3E%3Cpath%20d=%27M12%2012v6%27/%3E%3Cpath%20d=%27m15%2015-3-3-3%203%27/%3E%3C/svg%3E')]",
        "in-data-[node=embed]:before:mask-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Ccircle%20cx=%2712%27%20cy=%2712%27%20r=%279%27/%3E%3Cpath%20d=%27M3%2012h18M12%203a14%2014%200%200%201%200%2018M12%203a14%2014%200%200%200%200%2018%27/%3E%3C/svg%3E')]",
      ),
      "media-resize": cn(
        "absolute z-3 flex items-center justify-center focus-visible:outline-none",
        "data-[side=left]:inset-y-0 data-[side=left]:left-0.75 data-[side=left]:w-3.75",
        "data-[side=left]:cursor-col-resize",
        "data-[side=right]:inset-y-0 data-[side=right]:right-0.75 data-[side=right]:w-3.75",
        "data-[side=right]:cursor-col-resize",
        "data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-3.75",
        "data-[side=bottom]:cursor-row-resize",
        "after:h-12 after:max-h-1/2 after:w-1.5 after:rounded-full after:border after:border-primary-foreground/90",
        "after:bg-neutral-950/57.5 after:[box-shadow:0_0_0_1px_--alpha(var(--color-neutral-950)/10%)]",
        "dark:after:[box-shadow:0_0_0_1px_--alpha(var(--background)/10%)]",
        "after:opacity-0 after:transition-opacity after:duration-150 after:ease-out after:content-['']",
        "data-[side=bottom]:after:h-1.5 data-[side=bottom]:after:w-12 data-[side=bottom]:after:max-w-1/2",
        "in-data-selected:after:opacity-100 in-data-resizing:after:opacity-100",
        "pointer-fine:in-[[data-slot=media-frame]:hover]:after:opacity-100",
        "focus-visible:after:opacity-100 focus-visible:after:outline-2 focus-visible:after:outline-offset-2",
        "focus-visible:after:outline-primary",
      ),
      "media-shield": "absolute inset-0 z-1 cursor-default",
      "media-status": cn(
        "flex items-center gap-1.5 text-[0.875rem] text-foreground/65",
        "data-[state=failed]:text-destructive/83.5 data-[state=stale]:text-destructive/83.5",
        "dark:data-[state=failed]:text-destructive/88.5 dark:data-[state=stale]:text-destructive/88.5",
        // over an image or a video, along its foot
        "[[data-slot=media-frame]:has(>img,>video)>&]:absolute [[data-slot=media-frame]:has(>img,>video)>&]:inset-x-0",
        "[[data-slot=media-frame]:has(>img,>video)>&]:bottom-2",
        "[[data-slot=media-frame]:has(>img,>video)>&]:justify-center",
        "**:[progress]:h-1 **:[progress]:w-24 **:[progress]:overflow-hidden **:[progress]:rounded-[2px]",
        "**:[progress]:border-0 **:[progress]:appearance-none **:[progress]:bg-border/67.5 **:[progress]:text-primary",
        "[&_progress::-webkit-progress-bar]:bg-transparent [&_progress::-webkit-progress-value]:bg-primary",
        "[&_progress::-moz-progress-bar]:bg-primary",
      ),
      "media-upload-name": "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-foreground",
      "mention-icon": cn(
        "me-[0.2em] inline-block w-[1.1em] text-center leading-none align-[-0.125em]",
        "*:[img]:size-[1.1em] *:[img]:rounded-[4px] *:[img]:object-cover",
        "in-data-[kind=page]:w-[1.2em] in-data-[kind=page]:me-[0.15em] in-data-[kind=page]:*:[img]:size-[1.2em]",
      ),
      "mention-identifier": "text-muted-foreground",
      "mention-label": cn(
        "in-data-[kind=page]:underline in-data-[kind=page]:decoration-muted-foreground/48.5",
        "in-data-[kind=page]:decoration-[0.8px] in-data-[kind=page]:underline-offset-[0.1em]",
      ),
      "mention-prefix": "opacity-60",
      mermaid: "flex min-h-8 justify-center overflow-x-auto pt-4 data-[mode=preview]:pt-0",
      "mermaid-diagram": "*:[svg]:block *:[svg]:h-auto *:[svg]:max-w-full",
      "mermaid-error": "text-[0.875em] text-destructive",
      "toggle-button": cn(
        "absolute end-full top-[calc((1lh-24px)/2)] flex size-6 items-center justify-center",
        "cursor-pointer rounded-[max(0px,calc(var(--radius)-6px))] transition-[background] duration-20 ease-in",
        "hover:bg-muted *:[svg]:size-[12.8px]",
        "data-empty:text-yellow-950/31.5 dark:data-empty:text-amber-50/30.5",
        // beside a toggle item's summary, which has its padding above it
        "in-[li>:first-child,.list-content>:first-child]:top-[calc((1lh-24px)/2+3px)]",
        "in-[li>:first-child,.list-content>:first-child]:end-[calc(100%+4px)]",
      ),
      "toggle-placeholder": cn(
        "cursor-pointer select-none py-2 ps-2 pe-0.5 text-yellow-950/31.5 dark:text-amber-50/30.5",
        "before:content-['Empty_toggle._Click_or_drop_blocks_inside.']",
      ),
      "autocomplete-placeholder": cn(
        "-mx-[5.5px] rounded-[6px] border-0 bg-border/22.5 p-[5.5px] text-foreground/46.5 box-decoration-clone",
        "[[data-autocomplete-query]+&]:ms-0 [[data-autocomplete-query]+&]:ps-0",
        "[[data-autocomplete-query]+&]:rounded-s-none",
        "[[data-autocomplete-query]+*>&]:ms-0 [[data-autocomplete-query]+*>&]:ps-0",
        "[[data-autocomplete-query]+*>&]:rounded-s-none",
      ),
      paragraph: padding,
    }),
  ),
  markAttributes.of(
    classes<Mark>({
      link: cn(
        "underline decoration-muted-foreground/80 decoration-[0.05em] underline-offset-[10%] opacity-70",
        "dark:decoration-muted-foreground",
      ),
      code: cn(
        "rounded-[4px] border-0 bg-muted px-[0.4em] py-[0.2em] font-mono text-[0.85em] leading-[normal]",
        "text-destructive/83",
        "box-decoration-slice",
      ),
      strong: "[font-weight:bolder]",
      subscript: "text-[0.75em] leading-0",
      superscript: "text-[0.75em] leading-0",
      insertion: "data-id:bg-emerald-400/12 data-id:text-green-700 data-id:underline dark:data-id:text-green-400",
      deletion: "data-id:text-destructive data-id:line-through",
    }),
  ),
);
