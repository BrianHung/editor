/**
 * Notion's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-foreground/68 dark:text-foreground/59 px-2",
  "ai-edit-input": "rounded-[6px] placeholder:text-foreground/68 dark:placeholder:text-foreground/59 px-2",
  "ai-edit-reply": "px-2",
  "autocomplete-menu":
    "max-h-[min(var(--available-height),40vh,448px)] w-[min(324px,var(--available-width))] rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "autocomplete-menu-footer": "border-accent dark:border-orange-50/8.5",
  "autocomplete-menu-preview":
    "border-transparent start-[calc(100%_+_-13px)] w-39 rounded-[6px] [border-width:0px] bg-foreground dark:bg-border/61.5 px-2 py-2.25 text-border/61.5 dark:text-foreground block [box-shadow:--alpha(var(--color-black)/8%)_0_4px_12px_-2px,--alpha(var(--background)/5%)_0_0_0_1px_inset] dark:[box-shadow:var(--border)_0_0_0_1px,--alpha(var(--background)/20%)_0_14px_28px_-6px,--alpha(var(--background)/12%)_0_2px_4px_-1px]",
  "autocomplete-menu-separator":
    "mx-2 bg-accent dark:bg-orange-50/8.5 mt-2.25 mb-1.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mt-0.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mb-0.75 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:mb-1.5",
  "autocomplete-row-badge": "bg-editor-selection/75 dark:bg-primary/29 text-primary",
  "autocomplete-row-enter-hint": "bg-border/60",
  "autocomplete-row-shortcut": "tracking-[normal] text-foreground/45.5 flex",
  "autocomplete-row-skeleton": "gap-px",
  "block-handle": "pe-4 duration-200 ease-[cubic-bezier(0,0,.58,1)]",
  "block-handle-add": "w-6",
  "block-menu-footer": "text-foreground/68 dark:text-foreground/59 p-2",
  "block-menu-search":
    "m-[8px_8px_9px] rounded-[6px] bg-accent/55 px-1.5 placeholder:text-current/66 dark:placeholder:text-current/53 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
  "cn-autocomplete-menu-close-item-kbd": "text-foreground/68 dark:text-foreground/59",
  "cn-autocomplete-menu-enter": "duration-200 ease-[ease] data-starting-style:scale-96",
  "cn-autocomplete-menu-group":
    "pb-2 text-[length:12px] text-foreground/66 [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "cn-autocomplete-menu-group-2": "gap-px",
  "cn-autocomplete-menu-group-item-spacing": "gap-px",
  "cn-autocomplete-menu-list":
    "pe-0 editor-menu-scroll-fade-8 [scrollbar-width:auto] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/20",
  "cn-autocomplete-menu-status": "min-h-8 text-foreground/68 dark:text-foreground/59",
  "cn-autocomplete-row-menu-row": "size-5 text-foreground/95 [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5",
  "cn-autocomplete-row-menu-row-detail-size": "text-foreground/68 dark:text-foreground/59 text-[length:12px]",
  "cn-autocomplete-row-menu-row-menu-muted": "text-foreground/68 dark:text-foreground/59",
  "cn-autocomplete-row-menu-skeleton": "gap-2 px-2 h-8.75",
  "cn-autocomplete-row-menu-skeleton-2": "bg-foreground/6",
  "cn-autocomplete-row-menu-skeleton-icon-size": "w-5 [:is([data-menu=color],[data-menu=color]_*)&]:w-6.5",
  "cn-autocomplete-row-menu-skeleton-menu-skeleton": "bg-foreground/6",
  "cn-block-handle": "hover:bg-muted data-popup-open:bg-muted text-foreground/43 rounded-[4px]",
  "cn-block-handle-add-icon": "w-[15.25px] h-[15.25px]",
  "cn-block-handle-drag-icon": "w-6 h-6",
  "cn-block-handle-editor-menu-trigger": "w-4.5",
  "cn-block-menu-section":
    "pb-2 text-[length:12px] text-foreground/66 [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "cn-block-menu-sections-editor-menu-content": "max-h-[min(var(--available-height),_70vh)] w-55",
  "cn-block-menu-sections-editor-menu-content-menu-width": "w-55",
  "cn-block-menu-sections-list": "gap-px",
  "cn-block-menu-sections-row-icon": "w-5 h-5",
  "cn-block-menu-sections-surface": "gap-px w-66.25",
  "cn-code-language-menu-empty": "text-foreground/68 dark:text-foreground/59",
  "cn-code-language-menu-item-icon": "w-5 h-5",
  "cn-code-language-menu-list": "gap-px",
  "cn-comment-threads-active-thread": "text-foreground/68 dark:text-foreground/59",
  "cn-date-picker-editor-popover-content":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-foreground/68 dark:text-foreground/59",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-date-picker-root": "bg-yellow-950/17 dark:bg-muted-foreground/83 data-checked:bg-primary h-4.5 w-7.5",
  "cn-date-picker-thumb": "bg-primary-foreground",
  "cn-date-picker-trigger": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-calendar-button-next": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-calendar-button-previous": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-calendar-disabled": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-calendar-outside": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-calendar-weekday": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-menu-checkbox-item": "bg-primary-foreground",
  "cn-editor-menu-enter":
    "duration-200 ease-[ease] data-starting-style:scale-96 data-[menu=block]:origin-center data-instant:transition-[opacity] data-instant:data-starting-style:scale-100",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-foreground/68 dark:group-focus-visible/item:text-foreground/59 group-data-focus-visible/item:text-foreground/68 dark:group-data-focus-visible/item:text-foreground/59 in-data-keys:group-data-highlighted/item:text-foreground/68 dark:in-data-keys:group-data-highlighted/item:text-foreground/59",
  "cn-editor-menu-item":
    "relative min-h-8 rounded-[6px] leading-[1.2] data-highlighted:focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:py-px [.cn-notion-turn-into_&]:rounded-[6px]",
  "cn-editor-menu-row": "text-foreground/68 dark:text-foreground/59 block",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=left]:data-[align=end]:-mb-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=end]:-mb-[calc(--spacing(1)+0px)]",
  "cn-editor-menu-submenu-trigger-icon": "text-foreground/68 dark:text-foreground/59",
  "cn-editor-menu-surface":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] [scrollbar-width:auto] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/20",
  "cn-editor-tooltip-kbd": "text-muted-foreground/85 dark:text-foreground/67.5",
  "cn-editor-tooltip-popup": "[&_b]:text-border/61.5 dark:[&_b]:text-foreground",
  "cn-emoji-menu-item": "w-8 h-8 text-[length:24px]",
  "cn-emoji-picker-icon": "rounded-[6px]",
  "cn-emoji-picker-search-icon": "text-foreground/68 dark:text-foreground/59",
  "cn-find-bar-count": "text-foreground/68 dark:text-foreground/59",
  "cn-find-bar-field": "rounded-[6px] border-transparent",
  "cn-find-bar-icon": "rounded-[6px] text-foreground/95 hover:bg-muted hover:text-foreground/95 dark:hover:bg-muted",
  "cn-find-bar-input": "placeholder:text-foreground/68 dark:placeholder:text-foreground/59",
  "cn-find-bar-text": "rounded-[6px] text-foreground/95 hover:bg-muted hover:text-foreground/95 dark:hover:bg-muted",
  "cn-find-bar-toggle":
    "rounded-[6px] text-foreground/68 dark:text-foreground/59 hover:bg-muted hover:text-foreground/68 dark:hover:text-foreground/59 dark:hover:bg-muted data-popup-open:bg-muted data-pressed:text-primary data-pressed:hover:text-primary",
  "cn-formatting-toolbar-popup": "[transition-delay:30ms] duration-100 data-starting-style:[scale:0.98]",
  "cn-formatting-toolbar-root":
    "rounded-[14px] border-0 border-accent dark:border-orange-50/8.5 p-2 shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-image-controls-alt-field": "text-foreground/68 dark:text-foreground/59",
  "cn-image-controls-checkbox": "border-transparent",
  "cn-link-dialog": "rounded-[6px]",
  "cn-link-dialog-close": "rounded-[6px]",
  "cn-link-dialog-field": "rounded-[6px]",
  "cn-link-popover": "rounded-[6px] text-foreground/68 dark:text-foreground/59 duration-0 hover:bg-muted dark:hover:bg-muted",
  "cn-link-popover-edit-with-suggestions": "px-3 py-3.5",
  "cn-link-popover-edit-with-suggestions-label-color": "text-foreground/66",
  "cn-link-popover-editor-popover-content": "data-[side=bottom]:mt-2 data-[side=top]:mb-2 w-[min(var(--available-width),_330px)] px-3 py-3.5",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-link-popover-field":
    "placeholder:text-foreground/68 dark:placeholder:text-foreground/59 rounded-[6px] bg-accent/55 px-1.5 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
  "cn-link-popover-open": "rounded-[6px]",
  "cn-link-popover-popup-icon": "text-foreground/68 dark:text-foreground/59",
  "cn-link-popover-popup-icon-menu-muted": "text-foreground/68 dark:text-foreground/59",
  "cn-link-popover-suggestion-row": "text-foreground/55 dark:text-foreground/67.5",
  "cn-link-popover-suggestion-row-menu-muted": "text-foreground/68 dark:text-foreground/59",
  "cn-link-preview-popup": "w-[max-content] p-1 text-[length:12px] leading-4",
  "cn-link-preview-popup-motion": "duration-0 data-ending-style:scale-100 data-starting-style:scale-100",
  "cn-link-preview-popup-preview-radius":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-math-editor-input": "placeholder:text-foreground/68 dark:placeholder:text-foreground/59",
  "cn-media-controls":
    "rounded-[6px] text-foreground/68 dark:text-foreground/59 hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground/68 dark:aria-expanded:text-foreground/59 data-popup-open:bg-muted dark:hover:bg-muted",
  "cn-media-controls-button-radius": "rounded-[6px] border-destructive/13 dark:border-yellow-50/10",
  "cn-media-controls-field":
    "rounded-[6px] bg-accent/55 px-1.5 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px] placeholder:text-current/37.5 [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--foreground)/11%)] dark:[&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--primary-foreground)/10%)]",
  "cn-media-controls-primary": "rounded-[6px] bg-primary text-primary-foreground hover:bg-primary dark:hover:bg-primary/88.5",
  "cn-media-controls-primary-width": "w-75",
  "cn-media-controls-surface":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-media-controls-tab": "rounded-[6px] text-foreground/54",
  "cn-mention-menu-avatar": "rounded-[4px]",
  "cn-mention-menu-avatar-avatar-size": "rounded-[4px]",
  "cn-mention-menu-row":
    "text-foreground/68 dark:text-foreground/59 group-data-highlighted/item:text-foreground/68 dark:group-data-highlighted/item:text-foreground/59",
  "cn-mention-menu-row-icon-size": "size-5 [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5",
  "cn-menu-gap": "data-[side=bottom]:mt-[6.5px] data-[side=top]:mb-[6.5px] -ms-px",
  "cn-message-composer-attachments-attachment": "rounded-[0.625rem] border-border bg-muted",
  "cn-message-composer-attachments-file-tile": "rounded-[calc(--spacing(2.5)_-_4px)]",
  "cn-message-composer-buttons-quiet": "hover:bg-muted dark:hover:bg-muted",
  "cn-message-composer-buttons-send": "[[data-slot=comment-popover]_&]:h-5 [[data-slot=comment-popover]_&]:min-w-5",
  "cn-message-composer-buttons-send-icon":
    "[&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:w-3 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:h-3",
  "cn-message-composer-buttons-stop":
    "[&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:w-[calc(12px_*_0.75)] [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:h-[calc(12px_*_0.75)]",
  "cn-message-composer-content": "[[data-slot=comment-popover]_&]:px-0",
  "cn-page-header": "rounded-[6px] text-foreground/45.5 hover:text-foreground/45.5",
  "cn-page-header-body": "mt-[calc(42px_*_-1)]",
  "cn-page-header-cover": "rounded-[6px]",
  "cn-page-header-cover-menu-item": "rounded-[6px]",
  "cn-page-header-emoji-picker-panel": "m-[calc(12px_8px_8px_*_-1)]",
  "cn-page-header-icon": "rounded-[6px]",
  "cn-page-header-mono": "[font-family:iawriter-mono,Nitti,Menlo,Courier,monospace]",
  "cn-page-header-quiet":
    "text-foreground/68 dark:text-foreground/59 hover:text-foreground/68 dark:hover:text-foreground/59 aria-expanded:text-foreground/68 dark:aria-expanded:text-foreground/59",
  "cn-page-header-remove": "rounded-[6px]",
  "cn-page-header-serif": "[font-family:Lyon-Text,Georgia,ui-serif,serif]",
  "cn-page-link-address": "rounded-[6px] text-foreground/68 dark:text-foreground/59 hover:bg-muted dark:hover:bg-muted",
  "cn-slash-menu-actions-icon": "w-5 h-5",
  "cn-slash-menu-actions-icon-glyph-size": "w-5 h-5",
  "cn-slash-menu-block-row": "w-11.5 h-11.5 rounded-[4px] border-border/70 bg-background text-foreground/95",
  "cn-slash-menu-block-row-description-display": "text-foreground/68 dark:text-foreground/59 block",
  // Notion's hints sit on the label's line, so a description runs the row's full width beneath them
  "cn-slash-menu-block-row-hints":
    "absolute end-2 top-1/2 -translate-y-1/2 group-has-data-[slot=slash-menu-description]/item:top-2.75 group-has-data-[slot=slash-menu-description]/item:translate-y-0",
  "cn-slash-menu-block-row-menu-muted": "text-foreground/68 dark:text-foreground/59",
  "cn-slash-menu-icon": "w-5 h-5",
  "cn-table-controls-add": "border-border text-foreground/55 dark:text-foreground/67.5 rounded-[4px] [&_svg]:w-3 [&_svg]:h-3",
  "cn-table-controls-editor-popover-content": "pt-2",
  "cn-table-controls-editor-popover-content-add-offset": "ps-2",
  "cn-table-controls-grip":
    "rounded-[6px] border-transparent text-foreground/68 dark:text-foreground/59 shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "cn-table-of-contents-nav": "text-foreground/63 dark:text-foreground/45.5",
  "cn-toolbar-buttons":
    "rounded-[6px] text-foreground/95 duration-0 hover:bg-muted hover:text-foreground/95 dark:hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground/95 data-active:bg-transparent data-active:text-primary data-active:hover:bg-muted data-popup-open:bg-muted",
  "code-language-menu":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] data-[side=bottom]:mt-2 data-[side=top]:mb-2 max-h-[min(var(--available-height),_20rem)] w-[min(240px,_var(--available-width))]",
  "code-language-menu-search":
    "m-[12px_12px_8px] rounded-[6px] bg-accent/55 px-1.5 placeholder:text-current/66 dark:placeholder:text-current/53 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
  "color-menu-swatch":
    "[&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:w-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:h-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:text-[length:16px]",
  "column-controls-line": "bg-destructive/13 dark:bg-yellow-50/10",
  "comment-popover": "w-[min(var(--available-width),_470px)] [--text-inset:0px] [--block-room:0px] [--list-indent:--spacing(8)] [--checkbox-gap:--spacing(3)]",
  "comment-threads":
    "rounded-[10px] shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "comment-threads-marker": "rounded-[6px]",
  "editor-menu-content": "editor-menu-scroll-fade-8",
  "editor-menu-icon": "size-5 text-foreground/95 [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5",
  "editor-menu-label":
    "pb-2 text-[length:12px] text-foreground/66 [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "editor-menu-separator":
    "mx-2 bg-accent dark:bg-orange-50/8.5 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mt-0.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mb-0.75 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:mb-1.5",
  "editor-menu-shortcut": "tracking-[normal] text-foreground/45.5",
  "editor-menu-switch": "bg-yellow-950/17 dark:bg-muted-foreground/83 group-data-checked/item:bg-primary",
  "editor-tooltip":
    "rounded-[6px] bg-foreground dark:bg-border/61.5 px-2 py-1.25 text-muted-foreground/85 dark:text-foreground/67.5 leading-[1.4] shadow-[0_4px_12px_-2px_--alpha(var(--color-black)/8%),_0_0_0_1px_inset_--alpha(var(--background)/5%)] dark:shadow-[0_4px_12px_-2px_--alpha(var(--color-black)/8%),_0_0_0_1px_inset_--alpha(var(--primary-foreground)/5%)] [&_b]:text-muted-foreground/85 dark:[&_b]:text-foreground/67.5 duration-50",
  "editor-tooltip-arrow": "hidden",
  "emoji-picker-categories": "border-transparent",
  "emoji-picker-category": "text-foreground/68 dark:text-foreground/59",
  "emoji-picker-cell": "rounded-[6px]",
  "emoji-picker-empty": "text-foreground/68 dark:text-foreground/59",
  "emoji-picker-header": "border-transparent",
  "emoji-picker-popover":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "emoji-picker-search-clear": "rounded-[6px] text-foreground/68 dark:text-foreground/59",
  "emoji-picker-search-input": "placeholder:text-foreground/68 dark:placeholder:text-foreground/59",
  "emoji-picker-section-title": "text-foreground/68 dark:text-foreground/59",
  "emoji-picker-skin-tone-options":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "find-bar":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] mx-4 mt-4",
  "link-dialog":
    "rounded-[10px] shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "link-popover-field": "w-[min(330px,_var(--available-width))]",
  "math-editor":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "math-editor-source": "bg-accent",
  "media-link-form": "gap-3",
  "media-link-form-hint": "text-foreground/65",
  "media-picker-panel": "pt-3 px-2 pb-2",
  "media-picker-tab-indicator": "start-[calc(var(--active-tab-left)_+_8px)] w-[calc(var(--active-tab-width)_-_2_*_8px)]",
  "media-picker-tab-list":
    "gap-0 [box-shadow:inset_0_-1px_0_--alpha(var(--foreground)/7%)] dark:[box-shadow:inset_0_-1px_0_--alpha(var(--primary-foreground)/8%)]",
  "media-toolbar-bar":
    "border-accent dark:border-orange-50/8.5 shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "media-upload-button": "px-2 py-1",
  "mention-identifier": "text-foreground/68 dark:text-foreground/59",
  "message-composer":
    "[[data-slot=comment-popover]_&]:bg-popover [[data-slot=comment-popover]_&]:px-2.5 [[data-slot=comment-popover]_&]:py-2.25 [[data-slot=comment-popover]_&]:focus-within:border-muted-foreground/19 [[data-slot=comment-popover]_&]:focus-within:shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:[[data-slot=comment-popover]_&]:focus-within:shadow-[0_20px_24px_0_--alpha(var(--background)/5%),_0_5px_8px_0_--alpha(var(--background)/2.5%),_0_0_0_1px_--alpha(var(--background)/7%)]",
  "message-composer-attach": "hover:bg-muted dark:hover:bg-muted [[data-slot=comment-popover]_&]:size-5",
  "message-composer-cancel": "[[data-slot=comment-popover]_&]:h-5",
  "message-composer-expand": "hover:bg-muted dark:hover:bg-muted",
  "message-composer-send":
    "[[data-slot=comment-popover]_&]:has-[>svg:only-child]:w-5 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:bg-muted-foreground/40 dark:[&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:bg-primary-foreground/25 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:text-popover",
  "message-composer-stop": "[[data-slot=comment-popover]_&]:w-5",
  "model-menu-option-description": "text-foreground/68 dark:text-foreground/59",
  "page-header-actions": "-ms-1.75",
  "page-header-body": "not-data-cover:pt-8 @min-[640px]:not-data-cover:pt-20 @min-[640px]:data-icon:not-data-cover:pt-24",
  "page-header-cover": "h-[min(30vh,_280px)]",
  "page-header-cover-actions":
    "rounded-[10px] shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
  "page-header-cover-option": "rounded-[6px]",
  "page-header-font-item": "rounded-[6px] text-foreground/68 dark:text-foreground/59",
  "page-header-icon": "ms-0.5",
  "page-header-icon-trigger": "rounded-[6px]",
  "page-header-settings-menu": "rounded-[6px] hover:bg-accent dark:hover:bg-accent",
  "page-link-address": "text-foreground/67.5",
  "page-outline-line":
    "bg-destructive/13 dark:bg-amber-50/30.5 data-active:bg-foreground/98 dark:data-active:bg-primary-foreground/81 data-active:[box-shadow:0_0_3px_transparent] dark:data-active:[box-shadow:0_0_3px_--alpha(var(--primary-foreground)/81%)]",
  "page-outline-link":
    "rounded-[6px] text-foreground/65 text-[length:13px] hover:bg-accent dark:hover:bg-orange-50/8.5 [&[aria-current=location]]:text-primary",
  "page-outline-nav":
    "shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] rounded-[14px] bg-background",
  "slash-menu-markdown": "text-foreground/45.5",
  "slash-menu-shortcut": "tracking-[normal] text-foreground/45.5 flex",
  "table-of-contents": "rounded-[6px] [&.ProseMirror-selectednode]:bg-[color:var(--editor-selected)]",
  "toc-link-text":
    "[background-image:linear-gradient(--alpha(var(--destructive)/13%),--alpha(var(--destructive)/13%))] dark:[background-image:linear-gradient(--alpha(var(--color-yellow-50)/10%),--alpha(var(--color-yellow-50)/10%))]",
  "toolbar-buttons-separator": "bg-accent dark:bg-orange-50/8.5",
} satisfies Record<string, string>;
