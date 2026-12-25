/**
 * Linear's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-foreground/77.5 dark:text-foreground/62 px-2.5",
  "ai-edit-input":
    "rounded-[6px] placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] px-2.5",
  "ai-edit-reply": "px-2.5",
  "autocomplete-menu":
    "max-h-[min(var(--available-height),495px)] w-[min(240px,var(--available-width))] rounded-[10px] border-popover-foreground/12 font-[450] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium",
  "autocomplete-menu-footer": "border-popover-foreground/12",
  "autocomplete-menu-preview":
    "border-popover-foreground/12 rounded-[10px] [box-shadow:--alpha(var(--color-black)/2%)_0_6px_18px,--alpha(var(--color-black)/4%)_0_3px_9px,--alpha(var(--color-black)/4%)_0_1px_1px] [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[8px] [&:where(.style-linear_[data-menu=blocks],_.style-linear_[data-menu=blocks]_*)]:shadow-none dark:[box-shadow:0_3px_8px_--alpha(var(--color-black)/12.5%),0_2px_5px_--alpha(var(--color-black)/12.5%),0_1px_1px_--alpha(var(--color-black)/12.5%)]",
  "autocomplete-menu-separator": "h-[0.5px] bg-popover-foreground/12 mt-1.25 mb-1.25",
  "autocomplete-row-badge": "bg-muted-foreground/16 text-[length:11px] rounded-[4px]",
  "autocomplete-row-shortcut":
    "font-medium text-[length:11px] tracking-[normal] text-foreground/77.5 dark:text-foreground/62 gap-0.75 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:gap-1",
  "block-menu-footer": "text-foreground/77.5 dark:text-foreground/62 text-[length:11px]",
  "block-menu-search":
    "rounded-[6px] absolute m-0 w-px h-px [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[4px] placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62",
  "cn-autocomplete-menu-close-item-kbd": "text-foreground/77.5 dark:text-foreground/62 text-[length:11px]",
  "cn-autocomplete-menu-group":
    "px-2.5 text-foreground/77.5 dark:text-foreground/62 [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 hidden [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pt-1.5 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pb-1 [&:where(.style-linear_[data-menu=people],_.style-linear_[data-menu=people]_*)]:block",
  "cn-autocomplete-menu-list": "editor-menu-scroll-fade-0",
  "cn-autocomplete-menu-status":
    "min-h-8.5 text-foreground/77.5 dark:text-foreground/62 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:min-h-7 text-[length:13px] px-2.5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2",
  "cn-autocomplete-row-menu-row": "size-5 text-foreground/77.5 dark:text-foreground/62",
  "cn-autocomplete-row-menu-row-detail-size": "text-foreground/77.5 dark:text-foreground/62 hidden",
  "cn-autocomplete-row-menu-row-menu-muted": "text-foreground/77.5 dark:text-foreground/62",
  "cn-autocomplete-row-menu-skeleton":
    "h-[calc(34px+6px)] px-2.5 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:h-[calc(28px+6px)] gap-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2",
  "cn-autocomplete-row-menu-skeleton-icon-size": "w-5",
  "cn-block-handle": "rounded-[9999px] hover:bg-muted data-popup-open:bg-muted",
  "cn-block-menu-section":
    "px-2.5 text-foreground/77.5 dark:text-foreground/62 [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pt-1.5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pb-1",
  "cn-code-language-menu-empty": "text-foreground/77.5 dark:text-foreground/62 text-[length:13px] min-h-8 px-[calc(4px_+_10px)]",
  "cn-code-language-menu-header": "w-6.5 h-6.5",
  "cn-comment-threads-active-thread": "text-foreground/77.5 dark:text-foreground/62",
  "cn-date-picker-control": "hover:bg-muted-foreground/16",
  "cn-date-picker-editor-popover-content":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-date-picker-field": "border-popover-foreground/12",
  "cn-date-picker-fields": "text-foreground/77.5 dark:text-foreground/62",
  "cn-date-picker-options": "border-popover-foreground/12",
  "cn-date-picker-popup":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-date-picker-trigger": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-calendar-button-next": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-calendar-button-previous": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-calendar-cell": "hover:bg-muted-foreground/16",
  "cn-editor-calendar-disabled": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-calendar-outside": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-calendar-range-end": "bg-muted-foreground/16",
  "cn-editor-calendar-range-middle": "bg-muted-foreground/16",
  "cn-editor-calendar-range-start": "bg-muted-foreground/16",
  "cn-editor-calendar-weekday": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-foreground/77.5 dark:group-focus-visible/item:text-foreground/62 group-data-focus-visible/item:text-foreground/77.5 dark:group-data-focus-visible/item:text-foreground/62 in-data-keys:group-data-highlighted/item:text-foreground/77.5 dark:in-data-keys:group-data-highlighted/item:text-foreground/62",
  "cn-editor-menu-item":
    "min-h-8.5 rounded-[6px] px-2.5 text-[length:13px] leading-[unset] data-highlighted:bg-muted-foreground/16 data-popup-open:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:min-h-7",
  "cn-editor-menu-row": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-menu-shortcut-kbd":
    "[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:h-5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:w-5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[4px] [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:[border:0.5px_solid_--alpha(var(--border)/80%)] dark:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:[border:0.5px_solid_--alpha(var(--muted-foreground)/55%)]",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[4.5px] data-[side=right]:data-[align=start]:-mt-[4.5px] data-[side=left]:data-[align=end]:-mb-[4.5px] data-[side=right]:data-[align=end]:-mb-[4.5px]",
  "cn-editor-menu-submenu-trigger-icon": "text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-menu-surface":
    "rounded-[10px] border-popover-foreground/12 font-[450] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium",
  "cn-editor-tooltip-kbd": "[border-width:0.5px] h-5.25 min-w-5.25 border-muted-foreground/20.5 px-1 text-foreground/77.5 dark:text-foreground/62",
  "cn-editor-tooltip-popup":
    "[border-width:0.5px] border-popover-foreground/12 data-[side=top]:mb-2 data-[side=bottom]:mt-2 data-[side=left]:me-2 data-[side=right]:ms-2 [&_b]:text-foreground",
  "cn-emoji-menu-popup": "max-h-[min(var(--available-height),417px)]",
  "cn-emoji-menu-popup-emoji-width": "w-[max-content]",
  "cn-emoji-menu-row": "w-3.75 text-[length:15px]",
  "cn-emoji-picker-icon":
    "rounded-[6px] hover:bg-muted-foreground/16 focus-visible:bg-muted-foreground/16 aria-pressed:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-emoji-picker-search-icon": "text-foreground/77.5 dark:text-foreground/62",
  "cn-find-bar-count": "text-foreground/77.5 dark:text-foreground/62",
  "cn-find-bar-field": "rounded-[6px] border-popover-foreground/12 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-find-bar-icon": "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted hover:text-foreground/77.5 dark:hover:text-foreground/62",
  "cn-find-bar-input": "placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62",
  "cn-find-bar-text": "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted hover:text-foreground/77.5 dark:hover:text-foreground/62",
  "cn-find-bar-toggle":
    "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted hover:text-foreground/77.5 dark:hover:text-foreground/62 data-active:bg-muted-foreground/16 data-popup-open:bg-muted data-pressed:text-popover-foreground dark:data-pressed:text-popover-foreground/88 data-pressed:hover:text-popover-foreground dark:data-pressed:hover:text-popover-foreground/88",
  "cn-formatting-toolbar-default-buttons": "text-[length:13px]",
  "cn-formatting-toolbar-group": "gap-1",
  "cn-formatting-toolbar-popup": "duration-50",
  "cn-formatting-toolbar-root":
    "gap-1 rounded-[9999px] [border-width:0.5px] border-popover-foreground/20 shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)]",
  "cn-formatting-toolbar-text-style": "text-[length:13px]",
  "cn-image-controls-alt-field": "text-foreground/77.5 dark:text-foreground/62",
  "cn-image-controls-checkbox": "border-popover-foreground/12",
  "cn-link-dialog": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-link-dialog-close": "rounded-[9999px] hover:bg-muted-foreground/16",
  "cn-link-dialog-field": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-link-popover": "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 duration-0 hover:bg-muted",
  "cn-link-popover-edit-with-suggestions-label-color": "text-foreground/77.5 dark:text-foreground/62",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-link-popover-field": "placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62 rounded-[9999px]",
  "cn-link-popover-open": "rounded-[9999px] text-primary dark:text-indigo-300",
  "cn-link-popover-popup-icon": "text-foreground/77.5 dark:text-foreground/62",
  "cn-link-popover-popup-icon-menu-muted": "text-foreground/77.5 dark:text-foreground/62",
  "cn-link-popover-suggestion-row": "text-foreground/77.5 dark:text-foreground/62",
  "cn-link-popover-suggestion-row-menu-muted": "text-foreground/77.5 dark:text-foreground/62",
  "cn-link-preview-popup-preview-radius":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-math-editor-input": "placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62",
  "cn-media-controls":
    "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground/77.5 dark:aria-expanded:text-foreground/62 data-popup-open:bg-muted",
  "cn-media-controls-button-radius":
    "rounded-[6px] hover:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] border-popover-foreground/12",
  "cn-media-controls-field":
    "rounded-[6px] placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--border)/80%)] dark:[&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--muted-foreground)/55%)] bg-muted-foreground/16",
  "cn-media-controls-primary": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-media-controls-surface":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-media-controls-tab":
    "rounded-[6px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-mention-menu": "font-[450]",
  "cn-mention-menu-avatar": "w-4.5 h-4.5",
  "cn-mention-menu-avatar-avatar-size": "bg-primary dark:bg-primary/89 text-popover dark:text-popover-foreground w-4.5 h-4.5",
  "cn-mention-menu-row":
    "text-foreground/77.5 dark:text-foreground/62 group-data-highlighted/item:text-foreground/77.5 dark:group-data-highlighted/item:text-foreground/62",
  "cn-mention-menu-row-icon-size": "size-5",
  "cn-message-composer-buttons-quiet": "hover:bg-muted",
  "cn-message-composer-buttons-send":
    "h-6 min-w-6 bg-primary dark:bg-primary/89 text-muted/5 dark:text-popover-foreground hover:bg-primary dark:hover:bg-primary/89",
  "cn-message-composer-buttons-send-icon": "w-3.5 h-3.5",
  "cn-message-composer-buttons-stop": "w-[calc(14px_*_0.75)] h-[calc(14px_*_0.75)]",
  "cn-message-composer-content": "px-0",
  "cn-message-composer-root": "duration-150 [transition-timing-function:ease-in-out]",
  "cn-page-header": "rounded-[6px] hover:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-cover": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-cover-menu-item": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-icon": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-mono": "[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)]",
  "cn-page-header-quiet":
    "text-foreground/77.5 dark:text-foreground/62 hover:bg-muted-foreground/16 hover:text-foreground/77.5 dark:hover:text-foreground/62 aria-expanded:bg-muted-foreground/16 aria-expanded:text-foreground/77.5 dark:aria-expanded:text-foreground/62",
  "cn-page-header-remove": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-link-address": "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted",
  "cn-slash-menu-block-row": "w-5 h-5 text-foreground/77.5 dark:text-foreground/62",
  "cn-slash-menu-block-row-description-display": "text-foreground/77.5 dark:text-foreground/62",
  "cn-slash-menu-block-row-menu-muted": "text-foreground/77.5 dark:text-foreground/62",
  "cn-table-controls-add":
    "rounded-[6px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted-foreground/16 data-dragging:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-table-controls-grip":
    "rounded-[6px] border-popover-foreground/12 text-foreground/77.5 dark:text-foreground/62 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-table-of-contents-a": "hover:bg-muted-foreground/16",
  "cn-toolbar-buttons":
    "rounded-[9999px] text-foreground/77.5 dark:text-foreground/62 duration-0 hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground data-active:bg-border/57 data-active:text-popover-foreground dark:data-active:text-popover-foreground/88 data-active:hover:bg-muted data-popup-open:bg-muted aria-expanded:text-foreground/77.5 dark:aria-expanded:text-foreground/62",
  "cn-toolbar-buttons-menu": "w-50 min-w-0",
  "cn-user-avatar-fallback": "bg-primary dark:bg-primary/89 text-popover dark:text-popover-foreground",
  "code-language-menu":
    "rounded-[10px] border-popover-foreground/12 font-[450] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium max-h-[min(var(--available-height),_20rem)] w-[min(176.5px,_var(--available-width))]",
  "code-language-menu-item": "text-[length:13px] min-h-8",
  "code-language-menu-search":
    "m-1 rounded-[6px] bg-[color:color-mix(in_srgb,_--alpha(var(--border)/51.5%)_40%,_transparent)] dark:bg-[color:color-mix(in_srgb,_--alpha(var(--border)/30%)_40%,_transparent)] placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62",
  "comment-threads":
    "rounded-[10px] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "comment-threads-marker": "rounded-[9999px] hover:bg-muted-foreground/16",
  "editor-menu-content": "editor-menu-scroll-fade-0",
  "editor-menu-icon": "size-5 text-foreground/77.5 dark:text-foreground/62",
  "editor-menu-label":
    "px-2.5 text-foreground/77.5 dark:text-foreground/62 [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2",
  "editor-menu-separator": "h-[0.5px] bg-popover-foreground/12 mt-1.25 mb-1.25",
  "editor-menu-shortcut":
    "font-medium text-[length:11px] tracking-[normal] text-foreground/77.5 dark:text-foreground/62 gap-0.75 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:gap-1",
  "editor-tooltip":
    "rounded-[8px] bg-popover px-2 py-1.25 font-[450] text-foreground text-[length:11px] leading-[1.4] shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),_0_1px_1px_--alpha(var(--color-black)/4%)] [&_b]:text-foreground duration-50 dark:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)]",
  "editor-tooltip-arrow": "bg-popover fill-popover hidden",
  "editor-tooltip-keys": "gap-0.75",
  "emoji-picker": "text-[length:13px]",
  "emoji-picker-categories": "border-popover-foreground/12",
  "emoji-picker-category": "text-foreground/77.5 dark:text-foreground/62",
  "emoji-picker-cell": "rounded-[6px] data-highlighted:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "emoji-picker-empty": "text-foreground/77.5 dark:text-foreground/62",
  "emoji-picker-header": "border-popover-foreground/12",
  "emoji-picker-popover":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "emoji-picker-search-clear":
    "rounded-[6px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "emoji-picker-search-input": "placeholder:text-foreground/77.5 dark:placeholder:text-foreground/62",
  "emoji-picker-section-title": "text-foreground/77.5 dark:text-foreground/62",
  "emoji-picker-skin-tone-options":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "find-bar":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "formatting-toolbar": "gap-1.5",
  "link-dialog":
    "rounded-[10px] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "link-preview-pending": "bg-muted-foreground/16",
  "math-editor":
    "rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "math-editor-source": "bg-muted-foreground/16",
  "media-link-form-hint": "text-foreground/77.5 dark:text-foreground/62",
  "media-picker-tab-list": "[box-shadow:inset_0_-1px_0_--alpha(var(--border)/80%)] dark:[box-shadow:inset_0_-1px_0_--alpha(var(--muted-foreground)/55%)]",
  "media-toolbar-bar":
    "border-popover-foreground/20 shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)]",
  "mention-identifier": "text-foreground/77.5 dark:text-foreground/62",
  "message-composer":
    "rounded-[10px] border-[length:0.5px] border-border/70 bg-card px-4 py-3 shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),_0_1px_1px_--alpha(var(--color-black)/4%)] focus-within:border-muted-foreground/24 focus-within:shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)] dark:focus-within:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)]",
  "message-composer-attach": "size-6 hover:bg-muted",
  "message-composer-cancel": "h-6",
  "message-composer-expand": "hover:bg-muted",
  "message-composer-footer": "pt-0 pe-0.5 pb-0.5 ps-0",
  "message-composer-send": "has-[>svg:only-child]:w-6 disabled:bg-muted disabled:text-foreground",
  "message-composer-stop": "w-6",
  "model-menu-option-description": "text-foreground/77.5 dark:text-foreground/62",
  "page-header-cover-actions":
    "rounded-[10px] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "page-header-cover-option": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-font-item":
    "rounded-[6px] text-foreground/77.5 dark:text-foreground/62 data-highlighted:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-icon-trigger":
    "rounded-[6px] hover:bg-muted-foreground/16 data-popup-open:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-settings-menu": "rounded-[9999px] aria-expanded:bg-muted-foreground/16 hover:bg-muted-foreground/16",
  "page-link-address": "text-foreground/77.5 dark:text-foreground/62",
  "page-outline-line": "bg-muted-foreground/97.5",
  "page-outline-link": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-outline-nav":
    "rounded-[10px] shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "slash-menu-markdown": "text-[length:11px] text-foreground/77.5 dark:text-foreground/62 flex",
  "slash-menu-shortcut": "font-medium text-[length:11px] tracking-[normal] text-foreground/77.5 dark:text-foreground/62",
  "table-of-contents": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "toolbar-buttons-separator": "bg-popover-foreground/20",
} satisfies Record<string, string>;
