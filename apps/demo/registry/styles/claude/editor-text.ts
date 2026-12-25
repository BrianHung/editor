// Claude's text: its copy of registry/editor-text.ts.
import { contentAttributes, decorationAttributes, markAttributes, nodeAttributes, nodeContext, union } from "@editor-components/core";
import type { Mark, Node } from "prosemirror-model";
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
  "editor:[&.ProseMirror-hideselection]:caret-transparent editor:[&.ProseMirror-hideselection]:selection:bg-transparent",
  "editor:[&.resize-cursor]:cursor-col-resize",
  "editor:data-focus-mode:*:not-data-focused:opacity-30 editor:data-focus-mode:*:transition-opacity",
  // a page's typeface and text size (`pageAttrs`); editor.css lays out its grid
  "editor:data-[font=serif]:[--font-sans:ui-serif,Georgia,Cambria,serif]",
  "editor:data-[font=mono]:[--font-sans:var(--font-mono)]",
  "editor:data-small-text:[--editor-font-size:0.875rem]",
  // react-prosemirror's wrapper of a toggle's empty line, which is a block
  "editor:[&_span:has(>[data-slot=toggle-placeholder])]:contents",
);

// What plugins draw over the text, by the name each gives what it draws (`decorationAttributes`): the
// comments, the selection, another person's caret and selection, in their color.
const decorations: Record<string, string> = {
  "placeholder": cn(
    "editor:before:pointer-events-none editor:before:float-start editor:before:h-0",
    "editor:before:text-muted-foreground/85.5 editor:before:content-[attr(data-placeholder)]",
  ),
  "inactive-selection": cn(
    "editor:bg-editor-selection editor:in-data-commenting:border-b-0 editor:in-data-commenting:pb-0",
    "in-[[data-slot=media-block][data-selected]]:bg-transparent",
  ),
  "comment": cn(
    "editor:bg-editor-comment/50 editor:border-b-0 editor:pb-0 editor:data-active:bg-editor-comment",
  ),
  "block-selected": cn(
    "editor:rounded-[max(0px,calc(var(--radius)-6px))] editor:[clip-path:none]",
    "editor:[box-shadow:inset_0_0_0_100vmax_var(--editor-selected)]",
  ),
  "toc-target": cn(
    "editor:scroll-mt-16 editor:rounded-[4px] editor:bg-primary/12",
  ),
  // a search's text, as typed, with no chip
  "autocomplete-query": cn(
    "editor:box-decoration-clone",
  ),
  // where a block dragged beside a column lands
  "column-drop": cn(
    "editor:relative editor:after:pointer-events-none editor:after:absolute editor:after:inset-y-0",
    "editor:after:w-0.5 editor:after:bg-primary editor:after:content-['']",
    "editor:data-[column-drop=left]:after:-start-1 editor:data-[column-drop=right]:after:-end-1",
  ),
  "collaborator-selection": cn(
    "editor:bg-(--editor-collab-color)/25",
  ),
  "collaborator-caret": cn(
    "editor:relative editor:-mx-px editor:border-s-2 editor:border-(--editor-collab-color)",
    "editor:before:absolute editor:before:inset-y-0 editor:before:-inset-x-1 editor:before:content-['']",
    "editor:before:pointer-events-auto",
  ),
  "collaborator-label": cn(
    "editor:absolute editor:bottom-full editor:-start-0.5 editor:px-1 editor:rounded-[3px]",
    "editor:rounded-es-none editor:bg-(--editor-collab-color) editor:text-white editor:font-sans",
    "editor:text-[11px] editor:not-italic editor:font-medium editor:leading-4 editor:transition-opacity",
    "editor:motion-reduce:transition-none editor:in-[[data-idle]:not(:hover)]:opacity-0",
  ),
};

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
  "[--list-bullet-3:var(--list-bullet-in-3,square)]",
);
const numbers = cn(
  "[--list-number:var(--list-number-1)]",
  "[--list-number-1:var(--list-number-in-2,decimal)] [--list-number-2:var(--list-number-in-3,lower-alpha)]",
  "[--list-number-3:var(--list-number-in-3,lower-roman)]",
);
/** What an item passes on to a list in it: the next of its list's styles. */
const passed = cn(
  "[--list-bullet-in-1:var(--list-bullet-1)] [--list-bullet-in-2:var(--list-bullet-2)]",
  "[--list-bullet-in-3:var(--list-bullet-3)] [--list-number-in-1:var(--list-number-1)]",
  "[--list-number-in-2:var(--list-number-2)] [--list-number-in-3:var(--list-number-3)]",
);

/** A list right after a list, at the top: as far apart as its items (`--list-gap`). */
const afterList = "not-data-in:[:is(ul,ol,[data-node^=checklist])+&]:mt-(--list-gap,0.25em)";
/** A media block: an image, a video, a file or an embed, in a frame. */
/** A block with a background of its own (`color({ types })`). */
const background = "data-background:rounded-[max(0px,calc(var(--radius)-4px))]";
const media = cn(
  "my-1 grid grid-cols-[minmax(0,var(--editor-media-width,max-content))] justify-center",
  "data-fill:grid-cols-[minmax(0,var(--editor-media-width,100%))] data-layout:grid-cols-[100%]",
  "data-empty:grid-cols-[100%]",
  "data-[align=start]:justify-start data-[align=end]:justify-end",
  "has-data-[slot=media-error]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-selected:selection:bg-transparent",
  "**:[figcaption]:w-0 **:[figcaption]:min-w-full **:[figcaption]:pt-1.5 **:[figcaption]:pb-1.5 **:[figcaption]:ps-0.5",
  "**:[figcaption]:text-[0.875em] **:[figcaption]:leading-[1.4] **:[figcaption]:text-muted-foreground",
);
/** The buttons to retry an upload or remove it, which read as links. */
const linkButton = cn(
  "px-1 py-0 border-0 bg-transparent rounded-[max(0px,calc(var(--radius)-6px))] text-inherit underline",
  "cursor-pointer focus-visible:outline-2 focus-visible:outline-primary",
);
/** A code block's header's buttons: shown while the block is pointed at, focused or has its menu open, and always on touch. */
const codeButton = cn(
  "inline-flex h-6 items-center justify-center rounded-[4px] border-0 bg-transparent text-muted-foreground",
  "cursor-pointer opacity-0 transition-opacity duration-120 ease-[cubic-bezier(0.23,1,0.32,1)]",
  "motion-reduce:transition-none aria-pressed:text-foreground pointer-fine:hover:bg-primary",
  "pointer-fine:hover:text-foreground in-[pre:hover]:opacity-100 in-[pre:focus-within]:opacity-100",
  "in-[pre[data-menu-open]]:opacity-100 focus-visible:opacity-100 data-copied:opacity-100",
  "[@media(hover:none)]:opacity-100",
);
/** One of the actions at a code block's header's end: Copy, Wrap, and a page's own. */
const codeAction = cn(codeButton, "w-6 p-0");
/** An image, a video or an embed uploading, or failed, with nothing to show yet: as wide as it can be. */
const uploading = cn(
  "group/media",
  "data-[status=uploading]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-[status=failed]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
  "data-[status=stale]:not-has-[>*>:is(img,video)]:grid-cols-[minmax(0,var(--editor-media-width,100%))]",
);

/**
 * A to-do's box, in a checklist item or a flat list's task, ticked by its own `aria-checked`. Its item gives
 * it its classes, as the callout does its icon's: a part named in `nodeAttributes` is drawn by a node
 * view, which the React editor wraps in an element of its own.
 */
const checkbox = cn(
  "**:data-[slot=checklist-box]:relative **:data-[slot=checklist-box]:box-border **:data-[slot=checklist-box]:size-3.25",
  "**:data-[slot=checklist-box]:flex-none **:data-[slot=checklist-box]:mt-[calc((1lh-13px)/2)]",
  "**:data-[slot=checklist-box]:rounded-[2px] **:data-[slot=checklist-box]:border",
  "**:data-[slot=checklist-box]:border-muted-foreground **:data-[slot=checklist-box]:cursor-pointer",
  "**:data-[slot=checklist-box]:aria-checked:border-primary **:data-[slot=checklist-box]:aria-checked:bg-primary",
  "**:data-[slot=checklist-box]:aria-checked:after:absolute **:data-[slot=checklist-box]:aria-checked:after:inset-0",
  "**:data-[slot=checklist-box]:aria-checked:after:block **:data-[slot=checklist-box]:aria-checked:after:content-['']",
  "**:data-[slot=checklist-box]:aria-checked:after:bg-primary-foreground",
  "**:data-[slot=checklist-box]:aria-checked:after:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M12.7%204.3a1%201%200%200%201%200%201.4l-5.5%205.5a1%201%200%200%201-1.4%200L3.3%208.7a1%201%200%200%201%201.4-1.4l1.8%201.8%204.8-4.8a1%201%200%200%201%201.4%200z%27/%3E%3C/svg%3E')_center/100%_no-repeat]",
);

export const editorText = union(
  nodeContext(),
  contentAttributes.of({ class: document }),
  decorationAttributes.of(Object.fromEntries(Object.entries(decorations).map(([name, c]) => [name, { class: c }]))),
  nodeAttributes.of(
    classes<Node>({
      heading: ({ attrs }) => cn(headings[attrs.level], background),
      // a page's title, at its top; anywhere else, a first heading
      title: cn(
        "mt-[1.4em] text-[2.5rem] font-bold leading-[1.2]",
        "data-in:text-[1.875em] data-in:font-semibold data-in:leading-[1.3]",
      ),
      paragraph: background,
      blockquote: cn(
        "border-s-(length:--quote-border-width,3px) border-(--quote-border-color,currentColor) py-0 pe-0",
        "ps-(--quote-indent,0.9em) text-(--quote-color,currentColor)",
      ),
      callout: cn(
        "flex gap-2 rounded-[max(0px,calc(var(--radius)-2px))] border-0 bg-muted p-4",
        "*:data-[slot=callout-icon]:flex *:data-[slot=callout-icon]:flex-none *:data-[slot=callout-icon]:self-start",
        "*:data-[slot=callout-icon]:items-center *:data-[slot=callout-icon]:justify-center *:data-[slot=callout-icon]:size-auto",
        "*:data-[slot=callout-icon]:mt-0 *:data-[slot=callout-body]:flex-1 *:data-[slot=callout-body]:min-w-0",
      ),
      bullet_list: cn("list-(--list-bullet) ps-(--list-indent,2.5em)", afterList, bullets),
      ordered_list: cn("list-(--list-number) ps-(--list-indent,2.5em)", afterList, numbers),
      toggle_list: cn("ps-(--list-indent,2.5em) list-none", afterList),
      list_item: cn(
        passed,
        "mt-(--list-gap,0.25em) marker:tabular-nums",
        // a page's list starts where its first item does
        "[[data-page]>*>&]:first:mt-0",
        // a toggle's summary, which its button sits beside, and the blocks it folds, right under it
        "data-[in^=toggle]:*:first:relative data-[in^=toggle]:[&>:first-child+*]:mt-0",
      ),
      checklist_item: cn(
        "flex items-start gap-[0.5em] ps-[0.625em]",
        afterList,
        checkbox,
        "*:data-[slot=checklist-text]:flex-1 *:data-[slot=checklist-text]:min-w-0",
        "data-[checked=true]:*:data-[slot=checklist-text]:text-muted-foreground",
        "data-[checked=true]:*:data-[slot=checklist-text]:line-through",
      ),
      // A flat list's item (`flatList`): its marker, then its blocks.
      list: ({ attrs }) =>
        cn(
          checkbox,
          // a list in a list, or after one, as far under what is before it as its items are apart
          "relative ps-(--list-indent,2.5em) [.list-content>&]:mt-(--list-gap,0.25em)",
          "[.prosemirror-flat-list+&]:mt-(--list-gap,0.25em)",
          // the first of a run of one kind, at the top, as far from what is before it
          "not-data-in:data-[list-kind=bullet]:[:not([data-list-kind=bullet])+&]:mt-(--list-gap,0.25em)",
          "not-data-in:data-[list-kind=ordered]:[:not([data-list-kind=ordered])+&]:mt-(--list-gap,0.25em)",
          "not-data-in:data-[list-kind=task]:[:not([data-list-kind=task])+&]:mt-(--list-gap,0.25em)",
          "not-data-in:data-[list-kind=toggle]:[:not([data-list-kind=toggle])+&]:mt-(--list-gap,0.25em)",
          "*:[.list-marker]:absolute *:[.list-marker]:start-0 *:[.list-marker]:flex *:[.list-marker]:justify-center",
          "*:[.list-marker]:w-(--list-indent,2.5em)",
          "data-[list-kind=plain]:ps-0",
          "data-[list-kind=plain]:[&>.list-content>:not(:first-child)]:ms-(--list-indent,2.5em)",
          // a bullet or a number is the marker's own, outside it
          "data-[list-kind=bullet]:*:[.list-marker]:list-item",
          "data-[list-kind=bullet]:*:[.list-marker]:start-(--list-indent,2.5em)",
          "data-[list-kind=bullet]:*:[.list-marker]:w-0 data-[list-kind=bullet]:*:[.list-marker]:list-outside",
          "data-[list-kind=ordered]:*:[.list-marker]:list-item",
          "data-[list-kind=ordered]:*:[.list-marker]:start-(--list-indent,2.5em)",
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
          "data-list-checked:[&>.list-content>:first-child]:text-muted-foreground",
          "data-list-checked:[&>.list-content>:first-child]:line-through",
          "data-[list-kind=toggle]:[&>.list-content>:first-child]:relative",
          "data-[list-kind=toggle]:[&>.list-content>:first-child+*]:mt-0",
          // a flat list's item passes its markers on from its content, which holds a list in it
          attrs.kind === "bullet" &&
            cn(
              bullets,
              "*:[--list-bullet-in-1:var(--list-bullet-1)] *:[--list-bullet-in-2:var(--list-bullet-2)]",
              "*:[--list-bullet-in-3:var(--list-bullet-3)]",
            ),
          attrs.kind === "ordered" &&
            cn(
              numbers,
              "*:[--list-number-in-1:var(--list-number-1)] *:[--list-number-in-2:var(--list-number-2)]",
              "*:[--list-number-in-3:var(--list-number-3)]",
            ),
        ),
      toggle_heading: "ps-[1.6em] *:first:relative [&>:not(:first-child)]:ms-0 not-data-in:data-first:*:first:mt-0",
      code_block: cn(
        // its look, which a host can set for what is in it (a message box: the code theme's colors, apart from the text)
        "rounded-(--code-block-radius,max(0px,calc(var(--radius)-2px))) border-0 bg-(--code-block-background,var(--muted))",
        "text-(--code-block-foreground,currentColor) p-(--code-block-padding,--spacing(4)) font-mono",
        "text-(length:--code-block-font-size,0.85em) [contain:inline-size] has-[>[data-slot=code-header]]:relative",
        "has-[>[data-slot=code-header]]:pt-[calc(var(--code-block-padding,--spacing(4))+--spacing(3.5))]",
        // at the top, a block gap above it, and none above the first or below
        "not-data-in:mt-(--code-block-margin,var(--editor-block-gap)) not-data-in:data-first:mt-(--code-block-margin,0px)",
        "not-data-in:mb-(--code-block-margin,0px) not-data-in:me-(--code-block-margin-end,0px)",
        "not-data-wrap:overflow-x-auto",
        "data-line-numbers:grid data-line-numbers:grid-cols-[auto_minmax(0,1fr)]",
        "data-[in^=code-block]:m-0",
        "*:[code]:rounded-[0.25em] *:[code]:font-mono *:[code]:[direction:ltr] *:[code]:[unicode-bidi:isolate]",
        "not-data-wrap:*:[code]:block not-data-wrap:*:[code]:w-fit not-data-wrap:*:[code]:min-w-full",
        "data-line-numbers:*:[code]:[grid-area:1/2]",
      ),
      code_caption: "pt-1.5 pb-1.5 ps-0.5 font-sans text-[0.875em] leading-[1.4] text-muted-foreground",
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
        "data-invalid:bg-red-500/12.5 data-invalid:text-red-700/71 data-invalid:text-start",
        "dark:data-invalid:text-red-400/88.5",
        // with nothing in it, a button to write an equation
        "data-empty:not-data-[editing=in-place]:flex data-empty:not-data-[editing=in-place]:items-center",
        "data-empty:not-data-[editing=in-place]:py-3 data-empty:not-data-[editing=in-place]:ps-3",
        "data-empty:not-data-[editing=in-place]:pe-9 data-empty:not-data-[editing=in-place]:bg-muted",
        "data-empty:not-data-[editing=in-place]:text-muted-foreground",
        "data-empty:not-data-[editing=in-place]:text-[0.875rem]",
        "data-empty:not-data-[editing=in-place]:text-start",
        "data-empty:not-data-[editing=in-place]:before:size-6.25",
        "data-empty:not-data-[editing=in-place]:before:me-3",
        "data-empty:not-data-[editing=in-place]:before:flex-none",
        "data-empty:not-data-[editing=in-place]:before:bg-current",
        "data-empty:not-data-[editing=in-place]:before:content-['']",
        "data-empty:not-data-[editing=in-place]:before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M18%207V5a1%201%200%200%200-1-1H6.5a.5.5%200%200%200-.4.8l4.5%206a2%202%200%200%201%200%202.4l-4.5%206a.5.5%200%200%200%20.4.8H17a1%201%200%200%200%201-1v-2%27/%3E%3C/svg%3E')_center/contain_no-repeat]",
      ),
      math_inline: cn(
        "cursor-pointer rounded-[max(0px,calc(var(--radius)-6px))] px-[0.25em]",
        "data-editing:bg-editor-selection [&.ProseMirror-selectednode]:bg-editor-selection pointer-fine:hover:bg-muted",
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
        "my-px not-data-empty:p-1.5",
      ),
      "file-link": cn(
        "in-data-[status=uploading]:cursor-default flex flex-1 items-center gap-0.75 min-w-0 min-h-7 p-0.5",
        "text-inherit no-underline cursor-pointer before:size-5 before:flex-none before:bg-current before:content-['']",
        "before:[mask:url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M15%202H6a2%202%200%200%200-2%202v16a2%202%200%200%200%202%202h12a2%202%200%200%200%202-2V7Z%27/%3E%3Cpath%20d=%27M14%202v4a2%202%200%200%200%202%202h4%27/%3E%3Cpath%20d=%27M12%2012v6%27/%3E%3Cpath%20d=%27m15%2015-3-3-3%203%27/%3E%3C/svg%3E')_center/80%_no-repeat]",
      ),
      "file-progress": cn(
        "h-1 w-16 flex-none ms-1.5 overflow-hidden border-0 rounded-[2px] appearance-none bg-muted text-primary",
        "[&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary",
        "[&::-moz-progress-bar]:bg-primary",
      ),
      "file-error": "ms-1.5 flex-none text-[12px] text-destructive",
      "file-retry": cn(linkButton, "ms-1 flex-none text-[12px]"),
      "file-remove": cn(linkButton, "ms-1 flex-none text-[12px]"),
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
        // what a host can make of it: a label, in a message box
        "[pointer-events:var(--code-header-pointer-events,inherit)] [white-space:var(--code-header-white-space,inherit)]",
        "[-webkit-user-select:var(--code-header-user-select,auto)] [user-select:var(--code-header-user-select,auto)]",
      ),
      "code-language": cn(codeButton, "px-1.5 py-0"),
      "code-actions": "ms-auto flex",
      "code-copy": codeAction,
      "code-wrap": codeAction,
      // a page's own actions in the header (page-code-header.tsx), and its Delete, shown where a style shows it
      "page-code-header-action": codeAction,
      "page-code-header-delete": cn(
        "hidden items-center before:mx-0.5 before:h-4 before:w-px before:bg-border before:content-['']",
      ),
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
        "[direction:ltr] [unicode-bidi:isolate]",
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
      "media-error-source": "text-inherit text-[0.75rem]",
      "media-retry": linkButton,
      "media-remove": linkButton,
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
      // a background is a <mark>
      color: ({ attrs }) => (attrs.background ? "text-inherit rounded-[max(0px,calc(var(--radius)-7px))] box-decoration-clone" : ""),
      code: cn(
        "rounded-(--code-radius,0.25em) border-0 bg-muted px-(--code-padding-x,0.3em) py-(--code-padding-y,0.1em) font-mono",
        "text-(length:--code-font-size,0.85em) box-decoration-slice",
      ),
      strong: "[font-weight:bolder]",
      subscript: "text-[0.75em] leading-0",
      superscript: "text-[0.75em] leading-0",
      insertion: "data-id:bg-editor-inserted/12 data-id:text-editor-inserted data-id:underline",
      deletion: "data-id:text-destructive data-id:line-through",
    }),
  ),
);
