// Claude's text: its copy of registry/editor-text.ts.
import { markAttributes, nodeAttributes, nodeContext, plugin, union } from "@editor-components/core";
import type { Mark, Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { cn } from "@/lib/utils";

// The text's look: the document's classes, then each node's and mark's, and the parts node views
// draw, by their data-slot. `nodeContext()` says where each block sits, for `data-*` variants:
// `data-in` names the nodes around it, nearest first, `data-after` the block before it, and
// `data-first` and `data-last` mark a parent's ends.
// Names are kebab-case (`toggle-list`), so `data-[in^=toggle-list]` is "right inside a toggle list".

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
  "editor:data-[font=serif]:[--font-sans:ui-serif,Georgia,Cambria,serif]",
  "editor:data-[font=mono]:[--font-sans:var(--font-mono)]",
  "editor:data-small-text:[--editor-font-size:0.875rem]",
  // in a message every block is a gap under the one before, whatever its own margin
  "in-[[data-slot=message]:not([data-variant=bubble])]:[&>*+*]:mt-[11.25px]",
  "in-[[data-slot=message][data-variant=bubble]]:[&>*+*]:mt-editor-block",
  // a reply is set in the serif; what a person sends, in a bubble, keeps the sans
  "editor:in-[[data-slot=message]:not([data-variant=bubble])]:font-[380]",
  "editor:in-[[data-slot=message]:not([data-variant=bubble])]:tracking-[-0.02em]",
  "editor:in-[[data-slot=message]:not([data-variant=bubble])]:[font-family:'Noto_Serif','Noto_Serif_Fallback',Georgia,serif]",
);

// What plugins draw over the text, by the attribute each puts on its decoration.
const decorations = cn(
  "editor:[&_[data-placeholder]]:before:pointer-events-none editor:[&_[data-placeholder]]:before:float-start",
  "editor:[&_[data-placeholder]]:before:h-0 editor:[&_[data-placeholder]]:before:text-muted-foreground/85.5",
  "editor:[&_[data-placeholder]]:before:content-[attr(data-placeholder)]",
  "editor:[&_[data-inactive-selection]]:bg-editor-selection",
  "editor:data-commenting:[&_[data-inactive-selection]]:border-b-0",
  "editor:data-commenting:[&_[data-inactive-selection]]:pb-0",
  "editor:[&_[data-comment]]:bg-editor-comment/50 editor:[&_[data-comment]]:border-b-0 editor:[&_[data-comment]]:pb-0",
  "editor:[&_[data-comment][data-active]]:bg-editor-comment",
  "editor:[&_[data-block-selected]]:rounded-[max(0px,calc(var(--radius)-6px))]",
  "editor:[&_[data-block-selected]]:[clip-path:none]",
  "editor:[&_[data-block-selected]]:[box-shadow:inset_0_0_0_100vmax_var(--editor-selected)]",
  "editor:[&_[data-toc-target]]:scroll-mt-16 editor:[&_[data-toc-target]]:rounded-[4px]",
  "editor:[&_[data-toc-target]]:bg-primary/12",
  "editor:[&_mark]:text-inherit editor:[&_mark]:rounded-[max(0px,calc(var(--radius)-7px))]",
  "editor:[&_mark]:box-decoration-clone",
  "editor:[&_:not(span,mark)[data-background]]:rounded-[max(0px,calc(var(--radius)-4px))]",
  "editor:[&_span:has(>[data-slot=toggle-placeholder])]:contents",
  // a search's text, as typed, with no chip
  "editor:[&_[data-autocomplete-query]]:box-decoration-clone",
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
  "editor:[&_[data-slot=collaborator-label]]:text-white",
  "editor:[&_[data-slot=collaborator-label]]:font-sans editor:[&_[data-slot=collaborator-label]]:text-[11px]",
  "editor:[&_[data-slot=collaborator-label]]:not-italic editor:[&_[data-slot=collaborator-label]]:font-medium",
  "editor:[&_[data-slot=collaborator-label]]:leading-4 editor:[&_[data-slot=collaborator-label]]:transition-opacity",
  "editor:motion-reduce:[&_[data-slot=collaborator-label]]:transition-none",
  "editor:[&_[data-slot=collaborator-caret][data-idle]:not(:hover)_[data-slot=collaborator-label]]:opacity-0",
);

/** Each heading level's classes. */
const headings: Record<number, string> = {
  1: "mt-[1.4em] text-[1.875em] font-semibold leading-[1.3]",
  2: "mt-[1.2em] text-[1.5em] font-semibold leading-[1.3]",
  3: "mt-[1em] text-[1.25em] font-semibold leading-[1.3]",
  4: "mt-[1em] text-[1.125em] font-semibold leading-[1.3]",
  5: "mt-[1em] text-[1em] font-semibold leading-[1.3]",
  6: "mt-[1em] text-[0.875em] font-semibold leading-[1.3]",
};

/** A list's markers, as lists in lists turn theirs. */
// Markers go by level, the third for any deeper: a list takes the next of its parent's styles, which its
// items pass on (`--list-bullet-in-*`), and a list of the other kind in between leaves them be.
const bullets = cn(
  "[--list-bullet:var(--list-bullet-1)]",
  "[--list-bullet-1:var(--list-bullet-in-2,disc)] [--list-bullet-2:var(--list-bullet-in-3,circle)]",
  "[--list-bullet-3:var(--list-bullet-in-3,square)] *:[--list-bullet-in-1:var(--list-bullet-1)]",
  "*:[--list-bullet-in-2:var(--list-bullet-2)] *:[--list-bullet-in-3:var(--list-bullet-3)]",
);
const numbers = cn(
  "[--list-number:var(--list-number-1)]",
  "[--list-number-1:var(--list-number-in-2,decimal)] [--list-number-2:var(--list-number-in-3,lower-alpha)]",
  "[--list-number-3:var(--list-number-in-3,lower-roman)] *:[--list-number-in-1:var(--list-number-1)]",
  "*:[--list-number-in-2:var(--list-number-2)] *:[--list-number-in-3:var(--list-number-3)]",
);

/** A to-do's box, in a checklist item or a flat list's task. */
const checkbox = cn(
  "**:data-[slot=checklist-box]:relative **:data-[slot=checklist-box]:box-border",
  "**:data-[slot=checklist-box]:size-3.25",
  "**:data-[slot=checklist-box]:flex-none **:data-[slot=checklist-box]:mt-[calc((1lh-13px)/2)]",
  "**:data-[slot=checklist-box]:rounded-[2px] **:data-[slot=checklist-box]:border",
  "**:data-[slot=checklist-box]:border-muted-foreground **:data-[slot=checklist-box]:cursor-pointer",
);
/** A list right after a list, at the top: a little apart; in a message box, the box's own gap. */
const afterList = "not-in-data-[slot=message-composer]:not-data-in:[:is(ul,ol,[data-node^=checklist])+&]:mt-[0.25em]";
/** A media block: an image, a video, a file or an embed, in a frame. */
const media = cn(
  "my-1 grid grid-cols-[minmax(0,var(--editor-media-width,max-content))] justify-center",
  "data-fill:grid-cols-[minmax(0,var(--editor-media-width,100%))] data-layout:grid-cols-[100%]",
  "data-empty:grid-cols-[100%]",
  "data-[align=start]:justify-start data-[align=end]:justify-end",
  "has-data-[slot=media-error]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-selected:**:data-inactive-selection:bg-transparent data-selected:**:selection:bg-transparent",
  "**:[figcaption]:w-0 **:[figcaption]:min-w-full **:[figcaption]:pt-1.5 **:[figcaption]:pb-1.5 **:[figcaption]:ps-0.5",
  "**:[figcaption]:text-[0.875em] **:[figcaption]:leading-[1.4] **:[figcaption]:text-muted-foreground",
  "**:data-[slot=media-error-source]:text-inherit **:data-[slot=media-error-source]:text-[0.75rem]",
  // the buttons to retry an upload or remove it, which read as links
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:px-1 **:[[data-slot$=-retry],[data-slot$=-remove]]:py-0",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:border-0 **:[[data-slot$=-retry],[data-slot$=-remove]]:bg-transparent",
  "**:[[data-slot$=-retry],[data-slot$=-remove]]:rounded-[max(0px,calc(var(--radius)-6px))]",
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
        "mt-[1.4em] text-[1.875em] font-semibold leading-[1.3]",
        "not-data-in:text-[2.5rem] not-data-in:font-bold not-data-in:leading-[1.2]",
      ),
      blockquote: cn(
        "border-s-3 border-current py-0 pe-0 ps-[0.9em]",
        "in-data-[slot=message-composer]:border-s-4 in-data-[slot=message-composer]:border-s-border/83.5",
        "in-data-[slot=message-composer]:ps-4 in-data-[slot=message-composer]:text-foreground/62.5",
      ),
      callout: cn(
        "flex gap-2 rounded-[max(0px,calc(var(--radius)-2px))] border-0 bg-muted p-4",
        "*:data-[slot=callout-icon]:flex *:data-[slot=callout-icon]:flex-none *:data-[slot=callout-icon]:self-start",
        "*:data-[slot=callout-icon]:items-center *:data-[slot=callout-icon]:justify-center",
        "*:data-[slot=callout-icon]:size-auto *:data-[slot=callout-icon]:mt-0",
        "*:data-[slot=callout-body]:flex-1 *:data-[slot=callout-body]:min-w-0",
      ),
      bullet_list: cn("list-(--list-bullet) ps-[2.5em] in-data-[slot=message-composer]:ps-8", afterList, bullets),
      ordered_list: cn("list-(--list-number) ps-[2.5em] in-data-[slot=message-composer]:ps-8", afterList, numbers),
      toggle_list: cn("ps-[2.5em] list-none in-data-[slot=message-composer]:ps-8", afterList),
      list_item: cn(
        "mt-[0.25em] marker:tabular-nums",
        // a page's list starts where its first item does
        "[[data-page]>*>&]:first:mt-0",
        // a toggle's summary, which its button sits beside, and the blocks it folds, right under it
        "data-[in^=toggle]:*:first:relative data-[in^=toggle]:[&>:first-child+*]:mt-0",
        "in-data-[slot=message-composer]:mt-0",
      ),
      checklist_item: cn(
        "flex items-start gap-[0.5em] ps-[0.625em]",
        afterList,
        checkbox,
        "data-[checked=true]:**:data-[slot=checklist-box]:border-primary",
        "data-[checked=true]:**:data-[slot=checklist-box]:bg-primary",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:absolute",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:inset-0",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:block",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:content-['']",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:bg-primary-foreground",
        "data-[checked=true]:**:data-[slot=checklist-box]:after:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M12.7%204.3a1%201%200%200%201%200%201.4l-5.5%205.5a1%201%200%200%201-1.4%200L3.3%208.7a1%201%200%200%201%201.4-1.4l1.8%201.8%204.8-4.8a1%201%200%200%201%201.4%200z%27/%3E%3C/svg%3E')_center/100%_no-repeat]",
        "*:data-[slot=checklist-text]:flex-1 *:data-[slot=checklist-text]:min-w-0",
        "data-[checked=true]:*:data-[slot=checklist-text]:text-muted-foreground",
        "data-[checked=true]:*:data-[slot=checklist-text]:line-through",
      ),
      // A flat list's item (`flatList`): its marker, then its blocks.
      list: ({ attrs }) =>
        cn(
          // a list in a list, or after one, a block gap under what is before it
          "relative ps-[2.5em] [.list-content>&]:mt-[0.25em] [.prosemirror-flat-list+&]:mt-[0.25em]",
          "in-data-[slot=message-composer]:[.list-content>&]:mt-0",
          "in-data-[slot=message-composer]:[.prosemirror-flat-list+&]:mt-0",
          // the first of a run of one kind, at the top, a little apart from what is before it
          "not-in-data-[slot=message-composer]:not-data-in:data-[list-kind=bullet]:[:not([data-list-kind=bullet])+&]:mt-[0.25em]",
          "not-in-data-[slot=message-composer]:not-data-in:data-[list-kind=ordered]:[:not([data-list-kind=ordered])+&]:mt-[0.25em]",
          "not-in-data-[slot=message-composer]:not-data-in:data-[list-kind=task]:[:not([data-list-kind=task])+&]:mt-[0.25em]",
          "not-in-data-[slot=message-composer]:not-data-in:data-[list-kind=toggle]:[:not([data-list-kind=toggle])+&]:mt-[0.25em]",
          "in-data-[slot=message-composer]:ps-8 in-data-[slot=message-composer]:*:[.list-marker]:w-8",
          "*:[.list-marker]:absolute *:[.list-marker]:start-0 *:[.list-marker]:flex *:[.list-marker]:justify-center",
          "*:[.list-marker]:w-[2.5em]",
          "not-data-list-kind:*:[.list-marker]:hidden data-[list-kind=toggle]:*:[.list-marker]:hidden",
          "data-[list-kind=plain]:*:[.list-marker]:hidden data-[list-kind=plain]:ps-0",
          "data-[list-kind=plain]:[&>.list-content>:not(:first-child)]:ms-[2.5em]",
          "in-data-[slot=message-composer]:data-[list-kind=plain]:[&>.list-content>:not(:first-child)]:ms-8",
          // a bullet or a number is the marker's own, outside it
          "data-[list-kind=bullet]:*:[.list-marker]:list-item data-[list-kind=bullet]:*:[.list-marker]:start-[2.5em]",
          "in-data-[slot=message-composer]:data-[list-kind=bullet]:*:[.list-marker]:start-8",
          "data-[list-kind=bullet]:*:[.list-marker]:w-0 data-[list-kind=bullet]:*:[.list-marker]:list-outside",
          "data-[list-kind=ordered]:*:[.list-marker]:list-item data-[list-kind=ordered]:*:[.list-marker]:start-[2.5em]",
          "in-data-[slot=message-composer]:data-[list-kind=ordered]:*:[.list-marker]:start-8",
          "data-[list-kind=ordered]:*:[.list-marker]:w-0 data-[list-kind=ordered]:*:[.list-marker]:list-outside",
          "*:[.list-marker]:marker:tabular-nums",
          "data-[list-kind=bullet]:*:[.list-marker]:list-(--list-bullet)",
          // numbers count from the first of a run, or from the number it starts at
          "data-[list-kind=ordered]:[counter-increment:editor-list]",
          "data-[list-kind=ordered]:*:[.list-content]:[contain:style]",
          "data-[list-kind=ordered]:first:[counter-reset:editor-list]",
          "data-[list-kind=ordered]:[:not([data-list-kind=ordered])+&]:[counter-reset:editor-list]",
          "data-list-order:first:[counter-set:editor-list_var(--prosemirror-flat-list-order)]",
          "data-list-order:[:not([data-list-kind=ordered])+&]:[counter-set:editor-list_var(--prosemirror-flat-list-order)]",
          "data-[list-kind=ordered]:*:[.list-marker]:marker:content-[counter(editor-list,var(--list-number,decimal))_'._']",
          // a task's box, and its text struck through once done
          "data-[list-kind=task]:ps-[calc(0.625em+13px+0.5em)] data-[list-kind=task]:*:[.list-marker]:start-[0.625em]",
          "data-[list-kind=task]:*:[.list-marker]:justify-start data-[list-kind=task]:*:[.list-marker]:w-auto",
          checkbox,
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:border-primary",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:bg-primary",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:absolute",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:inset-0",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:block",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:content-['']",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:bg-primary-foreground",
          "data-list-checked:[&>.list-marker>[data-slot=checklist-box]]:after:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M12.7%204.3a1%201%200%200%201%200%201.4l-5.5%205.5a1%201%200%200%201-1.4%200L3.3%208.7a1%201%200%200%201%201.4-1.4l1.8%201.8%204.8-4.8a1%201%200%200%201%201.4%200z%27/%3E%3C/svg%3E')_center/100%_no-repeat]",
          "data-list-checked:[&>.list-content>:first-child]:text-muted-foreground",
          "data-list-checked:[&>.list-content>:first-child]:line-through",
          "data-[list-kind=toggle]:[&>.list-content>:first-child]:relative",
          "data-[list-kind=toggle]:[&>.list-content>:first-child+*]:mt-0",
          attrs.kind === "bullet" && bullets,
          attrs.kind === "ordered" && numbers,
        ),
      toggle_heading: "ps-[1.6em] *:first:relative [&>:not(:first-child)]:ms-0 not-data-in:data-first:*:first:mt-0",
      code_block: cn(
        "rounded-[max(0px,calc(var(--radius)-2px))] border-0 bg-muted p-4 font-mono text-[0.85em]",
        "[contain:inline-size]",
        "has-[>[data-slot=code-header]]:relative has-[>[data-slot=code-header]]:pt-7.5",
        "*:[code]:rounded-[0.25em] *:[code]:font-mono *:[code]:[direction:ltr] *:[code]:[unicode-bidi:isolate]",
        "not-data-wrap:overflow-x-auto not-data-wrap:*:[code]:block not-data-wrap:*:[code]:w-fit",
        "not-data-wrap:*:[code]:min-w-full",
        "data-line-numbers:grid data-line-numbers:grid-cols-[auto_minmax(0,1fr)]",
        "data-line-numbers:*:[code]:[grid-area:1/2]",
        "data-[in^=code-block]:m-0",
        // in a message box, the code theme's own colors, set apart from the text around it
        "in-data-[slot=message-composer]:rounded-[6px]",
        "in-data-[slot=message-composer]:bg-(--editor-code-theme-background)",
        "in-data-[slot=message-composer]:text-(--editor-code-theme-foreground) in-data-[slot=message-composer]:p-2",
        "in-data-[slot=message-composer]:text-[14px]",
        "in-data-[slot=message-composer]:has-[>[data-slot=code-header]]:pt-[calc(8px+--spacing(3.5))]",
        "in-data-[slot=message-composer]:not-data-in:my-4 in-data-[slot=message-composer]:not-data-in:-me-1.5",
        "in-data-[slot=message-composer]:not-data-in:data-first:mt-4",
      ),
      code_figure: cn(
        "*:[figcaption]:pt-1.5 *:[figcaption]:pb-1.5 *:[figcaption]:ps-0.5 *:[figcaption]:font-sans",
        "*:[figcaption]:text-[0.875em] *:[figcaption]:leading-[1.4] *:[figcaption]:text-muted-foreground",
      ),
      horizontal_rule: "my-3 border-0 border-t border-border",
      column_list: "flex gap-11.5 max-sm:flex-col max-sm:gap-0",
      column: cn(
        "flex-[var(--editor-column-preview-width,var(--editor-column-width,1))_1_0] min-w-0 py-3",
        "[&>*+*]:mt-editor-block",
        "max-sm:flex-none max-sm:py-0 max-sm:data-[after=column]:mt-editor-block",
        "data-[column-drop=left]:after:-start-6 data-[column-drop=right]:after:-end-6",
      ),
      // A table's view: its wrapper, which scrolls it, then the table.
      table: cn(
        "not-data-in:mb-5 [[data-page]>&]:col-[content-start/content-end]",
        "*:data-[node=table]:overflow-x-auto *:data-[node=table]:overflow-y-hidden",
        "*:data-[node=table]:[scrollbar-color:auto]",
        "*:data-[node=table]:py-0 [[data-page]>&]:*:data-[node=table]:px-0",
        "**:[table]:w-full **:[table]:border-collapse **:[table]:table-fixed **:[col]:w-25",
        "**:[.column-resize-handle]:absolute **:[.column-resize-handle]:-inset-y-px",
        "**:[.column-resize-handle]:-right-[1.5px]",
        "**:[.column-resize-handle]:z-1 **:[.column-resize-handle]:w-0.5 **:[.column-resize-handle]:bg-primary",
        "**:[.column-resize-handle]:pointer-events-none",
        "[&_tbody>:not(tr,td,th):has(>[data-table-preview])]:contents",
      ),
      table_row: "[&>:not(tr,td,th):has(>[data-table-preview])]:contents",
      table_cell: "relative border border-border px-2 py-1 align-top text-start",
      table_header: cn(
        "relative border border-border bg-muted px-2 py-1 align-top text-start font-semibold",
        // the header row stays in view as the table scrolls under it
        "[tr:first-child>&]:z-2 [tr:first-child>&]:[transform:translateY(var(--editor-table-header-offset,0px))]",
        "[[data-stuck]>tbody>tr:first-child>&]:[box-shadow:0_1px_0_var(--border)]",
      ),
      math_block: cn(
        "my-2 cursor-pointer overflow-x-auto rounded-[max(0px,calc(var(--radius)-2px))] px-2 py-1 text-center",
        "data-editing:bg-editor-selection [&.ProseMirror-selectednode]:bg-editor-selection pointer-fine:hover:bg-muted",
        "**:data-[slot=math-render]:[direction:ltr] **:data-[slot=math-render]:[unicode-bidi:isolate]",
        "data-invalid:bg-red-500/12.5 data-invalid:text-red-700/71 data-invalid:text-start",
        "dark:data-invalid:text-red-400/88.5",
        // with nothing in it, a button to write an equation
        "[&[data-empty]:not([data-editing=in-place])]:flex [&[data-empty]:not([data-editing=in-place])]:items-center",
        "[&[data-empty]:not([data-editing=in-place])]:py-3 [&[data-empty]:not([data-editing=in-place])]:ps-3",
        "[&[data-empty]:not([data-editing=in-place])]:pe-9 [&[data-empty]:not([data-editing=in-place])]:bg-muted",
        "[&[data-empty]:not([data-editing=in-place])]:text-muted-foreground",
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
        "data-invalid:bg-red-500/12.5 data-invalid:text-red-700/71",
        "dark:data-invalid:text-red-400/88.5",
        // with nothing in it, or nothing it can draw, an icon before it
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:inline-flex",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:items-center",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:bg-muted",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:text-muted-foreground",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:size-[1.1em]",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:me-[0.2em]",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:bg-current",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:content-['']",
        "[&:not([data-editing=in-place]):is([data-empty],[data-invalid])]:before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%272%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M3%2012h3.28a1%201%200%200%201%20.948.684l2.298%207.934a.5.5%200%200%200%20.96-.044L13.82%204.771A1%201%200%200%201%2014.792%204H21%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      mention: cn(
        "-mx-0.5 inline-block max-w-full overflow-hidden text-ellipsis align-bottom rounded-[6px]",
        "bg-transparent px-0.5 py-0 font-normal text-ring box-decoration-clone",
        "data-selected:bg-primary/12 [&.ProseMirror-selectednode]:bg-primary/12 data-loading:text-muted-foreground",
        "data-[kind=link]:cursor-pointer",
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
        "my-px not-data-empty:p-1.5 data-[status=uploading]:**:data-[slot=file-link]:cursor-default",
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
        "**:data-[slot=file-progress]:bg-muted **:data-[slot=file-progress]:text-primary",
        "[&_[data-slot=file-progress]::-webkit-progress-bar]:bg-transparent",
        "[&_[data-slot=file-progress]::-webkit-progress-value]:bg-primary",
        "[&_[data-slot=file-progress]::-moz-progress-bar]:bg-primary",
        "**:data-[slot=file-error]:ms-1.5 **:data-[slot=file-error]:flex-none **:data-[slot=file-error]:text-[12px]",
        "**:data-[slot=file-error]:text-destructive",
        "**:data-[slot=file-retry]:ms-1 **:data-[slot=file-retry]:flex-none **:data-[slot=file-retry]:text-[12px]",
        "**:data-[slot=file-remove]:ms-1 **:data-[slot=file-remove]:flex-none **:data-[slot=file-remove]:text-[12px]",
      ),
      "bookmark-card": cn(
        "flex min-h-27 overflow-hidden rounded-[max(0px,calc(var(--radius)-2px))] border border-border",
        "text-inherit no-underline pointer-fine:hover:bg-accent",
      ),
      "bookmark-description": "line-clamp-2 text-xs leading-4 text-muted-foreground",
      "bookmark-icon": "size-4 flex-none",
      "bookmark-image": "max-w-62.5 min-h-full flex-[1_1_180px] object-cover",
      "bookmark-text": "flex min-w-0 flex-[4_1_180px] flex-col gap-1 px-3.5 pt-3 pb-3.5",
      "bookmark-title": "overflow-hidden text-ellipsis text-sm leading-5 in-data-loading:text-muted-foreground",
      "bookmark-url": cn(
        "mt-auto flex items-center gap-1.5 overflow-hidden text-xs leading-4",
        "*:[span]:overflow-hidden *:[span]:text-ellipsis",
      ),
      "code-header": cn(
        "absolute inset-x-1.5 top-1.5 flex items-center justify-between gap-0 rounded-none border-0 bg-transparent",
        "font-sans text-xs leading-6 transition-opacity duration-120 ease-[cubic-bezier(0.23,1,0.32,1)]",
        "**:[button]:inline-flex **:[button]:h-6 **:[button]:items-center **:[button]:justify-center",
        "**:[button]:px-1.5 **:[button]:py-0 **:[button]:rounded-[4px] **:[button]:border-0",
        "**:[button]:bg-transparent **:[button]:text-muted-foreground **:[button]:cursor-pointer",
        "**:[button]:opacity-0 **:[button]:transition-opacity **:[button]:duration-120",
        "**:[button]:ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:**:[button]:transition-none",
        "**:[button[aria-pressed=true]]:text-foreground",
        "in-data-[slot=message-composer]:pointer-events-none in-data-[slot=message-composer]:whitespace-normal",
        "in-data-[slot=message-composer]:select-none",
        "pointer-fine:**:[button]:hover:bg-primary pointer-fine:**:[button]:hover:text-foreground",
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
        "absolute z-50 -mt-0.5 h-1 rounded-full bg-[oklch(from_var(--editor-selected)_l_c_h/calc(alpha*3))]",
        "[:has([data-column-drop])>&]:hidden",
      ),
      "editor-invisible-character": cn(
        "text-muted-foreground/85.5 data-[kind=space]:relative",
        "data-[kind=space]:before:absolute data-[kind=space]:before:inset-0 data-[kind=space]:before:text-center",
        "data-[kind=space]:before:content-['·'] data-[kind=break]:before:content-['¬']",
        "data-[kind=paragraph]:before:content-['¶']",
      ),
      "editor-markdown-mark": "select-none text-muted-foreground",
      "embed-unsupported": cn(
        "flex min-h-12 flex-col items-start gap-0.5 rounded-[max(0px,calc(var(--radius)-2px))] bg-muted px-3.5 py-3",
        "text-[0.875rem] text-muted-foreground *:[a]:text-foreground *:[a]:underline",
      ),
      "file-name": "min-w-0 overflow-hidden text-ellipsis in-data-[status=uploading]:opacity-60",
      "file-row": "flex min-w-0 flex-1 items-center",
      "file-size": "ms-0.75 flex-none text-[12px] leading-4 text-muted-foreground",
      "math-render": cn(
        "in-[[data-node=math_block][data-editing=in-place]]:mt-1",
        "in-[[data-node=math_block][data-editing=in-place]]:pt-1",
        "in-[[data-node=math_block][data-editing=in-place]]:border-t",
        "in-[[data-node=math_block][data-editing=in-place]]:border-muted",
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
        "flex min-h-40 flex-col items-center justify-center gap-1 aspect-(--editor-media-aspect,auto) p-4",
        "rounded-[max(0px,calc(var(--radius)-8px))] bg-muted text-center text-sm leading-normal text-muted-foreground",
        "before:mb-1 before:size-8 before:bg-current before:content-['']",
        "before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M21%2012V5a2%202%200%200%200-2-2H5a2%202%200%200%200-2%202v14a2%202%200%200%200%202%202h7%27/%3E%3Ccircle%20cx=%279%27%20cy=%279%27%20r=%272%27/%3E%3Cpath%20d=%27m21%2015-3.086-3.086a2%202%200%200%200-2.828%200L6%2021%27/%3E%3Cpath%20d=%27M19%2016v3%27/%3E%3Cpath%20d=%27M19%2022h.01%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      "media-frame": cn(
        "relative min-w-0 cursor-default after:pointer-events-none",
        "*:[img,video]:block *:[img,video]:h-auto *:[img,video]:w-full",
        "*:[img,video]:aspect-(--editor-media-aspect,auto)",
        "*:[img,video]:rounded-[max(0px,calc(var(--radius)-8px))] *:[video]:bg-muted *:[video]:object-contain",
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
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:bg-muted",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:aspect-(--editor-media-aspect,16/9)",
        "group-not-[[data-status=empty],[data-status=ready]]/media:not-has-[>img,>video]:rounded-[max(0px,calc(var(--radius)-8px))]",
        // a file's row
        "in-data-[node=file]:flex in-data-[node=file]:items-center",
        "in-data-[node=file]:rounded-[max(0px,calc(var(--radius)-6px))]",
        "in-data-[node=file]:transition-colors in-data-[node=file]:duration-20 in-data-[node=file]:ease-in",
        "pointer-fine:in-[[data-node=file]:not([data-empty])]:hover:bg-accent",
        // an embed's frame, or none while it has nothing to show
        "in-data-[node=embed]:h-(--editor-media-height,auto) in-data-[node=embed]:aspect-(--editor-media-aspect,auto)",
        "in-data-[node=embed]:rounded-[max(0px,calc(var(--radius)-8px))] in-data-[node=embed]:bg-muted",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:h-auto",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:aspect-auto",
        "in-[[data-node=embed]:is([data-empty],[data-unsupported])]:bg-transparent",
        // and a spinner in its middle while it loads
        "in-[[data-node=embed][data-loading]]:before:absolute in-[[data-node=embed][data-loading]]:before:top-1/2",
        "in-[[data-node=embed][data-loading]]:before:start-1/2 in-[[data-node=embed][data-loading]]:before:-m-2",
        "in-[[data-node=embed][data-loading]]:before:size-4 in-[[data-node=embed][data-loading]]:before:rounded-full",
        "in-[[data-node=embed][data-loading]]:before:border-2",
        "in-[[data-node=embed][data-loading]]:before:border-muted-foreground",
        "in-[[data-node=embed][data-loading]]:before:border-e-transparent",
        "in-[[data-node=embed][data-loading]]:before:content-['']",
        "in-[[data-node=embed][data-loading]]:before:animate-[editor-embed-spin_0.8s_linear_infinite]",
        "motion-reduce:in-[[data-node=embed][data-loading]]:before:[animation-duration:2.4s]",
      ),
      "media-placeholder": cn(
        "flex w-full cursor-pointer items-center rounded-[max(0px,calc(var(--radius)-2px))] border-0 bg-muted py-3",
        "ps-3 pe-9",
        "text-start text-sm leading-normal text-muted-foreground hover:bg-accent aria-expanded:bg-accent",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "before:me-3 before:size-5 before:flex-none before:bg-current before:content-['']",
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
        "after:h-12 after:max-h-1/2 after:w-1.5 after:rounded-full after:border after:border-popover",
        "dark:after:border-foreground/97 after:bg-neutral-950/60",
        "after:[box-shadow:0_0_0_1px_--alpha(var(--color-neutral-950)/10%)]",
        "after:opacity-0 after:transition-opacity after:duration-150 after:ease-out after:content-['']",
        "data-[side=bottom]:after:h-1.5 data-[side=bottom]:after:w-12 data-[side=bottom]:after:max-w-1/2",
        "in-data-selected:after:opacity-100 in-data-resizing:after:opacity-100",
        "pointer-fine:in-[[data-slot=media-frame]:hover]:after:opacity-100",
        "focus-visible:after:opacity-100 focus-visible:after:outline-2 focus-visible:after:outline-offset-2",
        "focus-visible:after:outline-primary",
      ),
      "media-shield": "absolute inset-0 z-1 cursor-default",
      "media-status": cn(
        "flex items-center gap-1.5 text-[0.875rem] text-muted-foreground",
        "data-[state=failed]:text-destructive data-[state=stale]:text-destructive",
        // over an image or a video, along its foot
        "[[data-slot=media-frame]:has(>img,>video)>&]:absolute [[data-slot=media-frame]:has(>img,>video)>&]:inset-x-0",
        "[[data-slot=media-frame]:has(>img,>video)>&]:bottom-2",
        "[[data-slot=media-frame]:has(>img,>video)>&]:justify-center",
        "**:[progress]:h-1 **:[progress]:w-24 **:[progress]:overflow-hidden **:[progress]:rounded-[2px]",
        "**:[progress]:border-0 **:[progress]:appearance-none **:[progress]:bg-muted **:[progress]:text-primary",
        "[&_progress::-webkit-progress-bar]:bg-transparent [&_progress::-webkit-progress-value]:bg-primary",
        "[&_progress::-moz-progress-bar]:bg-primary",
      ),
      "media-upload-name": "min-w-0 overflow-hidden text-ellipsis text-foreground",
      "mention-icon": cn(
        "me-[0.2em] inline-block w-[1.1em] text-center leading-none align-[-0.125em]",
        "*:[img]:size-[1.1em] *:[img]:rounded-full *:[img]:object-cover",
        "in-data-[kind=page]:w-4 in-data-[kind=page]:mx-0.5 in-data-[kind=page]:align-baseline",
        "in-data-[kind=page]:[translate:0_3px]",
      ),
      "mention-prefix": "opacity-50",
      "mention-identifier": "text-muted-foreground",
      "mention-label": "in-data-[kind=page]:no-underline",
      mermaid: "flex min-h-8 justify-center overflow-x-auto pt-4 data-[mode=preview]:pt-0",
      "mermaid-diagram": "*:[svg]:block *:[svg]:h-auto *:[svg]:max-w-full",
      "mermaid-error": "text-[0.875em] text-destructive",
      "toggle-button": cn(
        "absolute end-[calc(100%+--spacing(0.5))] top-[calc((1lh-var(--spacing)*5)/2)] flex size-5 items-center",
        "justify-center",
        "cursor-pointer rounded-[max(0px,calc(var(--radius)-6px))] transition-[background] duration-20 ease-in",
        "hover:bg-primary",
      ),
      "toggle-placeholder": cn(
        "cursor-pointer select-none py-0.5 text-muted-foreground/85.5",
        "before:content-['Empty_toggle._Click_or_drop_blocks_inside.']",
      ),
      "autocomplete-placeholder": "border-0 text-muted-foreground/85.5 box-decoration-clone",
    }),
  ),
  markAttributes.of(
    classes<Mark>({
      link: "text-ring underline decoration-muted-foreground underline-offset-3",
      code: cn(
        "rounded-[0.25em] border-0 bg-muted px-[0.3em] py-[0.1em] font-mono text-[0.85em] box-decoration-slice",
        "in-data-[slot=message-composer]:rounded-[4px] in-data-[slot=message-composer]:px-1",
        "in-data-[slot=message-composer]:py-px in-data-[slot=message-composer]:text-[13.5px]",
      ),
      strong: "[font-weight:bolder]",
      subscript: "text-[0.75em] leading-0",
      superscript: "text-[0.75em] leading-0",
      insertion: "data-id:bg-editor-inserted/12 data-id:text-editor-inserted data-id:underline",
      deletion: "data-id:text-destructive data-id:line-through",
    }),
  ),
);
