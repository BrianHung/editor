/**
 * Linear's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] px-2.5",
  "ai-edit-input":
    "rounded-[6px] placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] px-2.5",
  "ai-edit-reply": "px-2.5",
  "autocomplete-menu":
    "max-h-[min(var(--available-height),495px)] w-[min(240px,var(--available-width))] rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] font-[450] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium",
  "autocomplete-menu-footer": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "autocomplete-menu-preview":
    "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] rounded-[10px] [box-shadow:lch(0_0_0_/_0.02)_0_6px_18px,lch(0_0_0_/_0.04)_0_3px_9px,lch(0_0_0_/_0.04)_0_1px_1px] [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[8px] [&:where(.style-linear_[data-menu=blocks],_.style-linear_[data-menu=blocks]_*)]:shadow-none dark:[box-shadow:0_3px_8px_lch(0_0_0_/_0.125),0_2px_5px_lch(0_0_0_/_0.125),0_1px_1px_lch(0_0_0_/_0.125)]",
  "autocomplete-menu-separator": "h-[0.5px] bg-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] mt-1.25 mb-1.25",
  "autocomplete-row-badge": "bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] text-[length:11px] rounded-[4px]",
  "autocomplete-row-shortcut":
    "font-medium text-[length:11px] tracking-[normal] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] gap-0.75 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:gap-1",
  "block-menu-footer": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] text-[length:11px]",
  "block-menu-search": "rounded-[6px] absolute m-0 w-px h-px [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[4px]",
  "cn-autocomplete-menu-close-item-kbd": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] text-[length:11px]",
  "cn-autocomplete-menu-group":
    "px-2.5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 hidden [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pt-1.5 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pb-1 [&:where(.style-linear_[data-menu=people],_.style-linear_[data-menu=people]_*)]:block",
  "cn-autocomplete-menu-list": "editor-menu-scroll-fade-0",
  "cn-autocomplete-menu-status":
    "min-h-8.5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:min-h-7 text-[length:13px] px-2.5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2",
  "cn-autocomplete-row-menu-row": "size-5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-autocomplete-row-menu-row-detail-size": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hidden",
  "cn-autocomplete-row-menu-row-menu-muted": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-autocomplete-row-menu-skeleton":
    "h-[calc(34px+6px)] px-2.5 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:h-[calc(28px+6px)] gap-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2",
  "cn-autocomplete-row-menu-skeleton-icon-size": "w-5",
  "cn-block-handle":
    "rounded-[9999px] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-block-menu-section":
    "px-2.5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pt-1.5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:pb-1",
  "cn-code-language-menu-empty": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] text-[length:13px] min-h-8 px-[calc(4px_+_10px)]",
  "cn-code-language-menu-header": "w-6.5 h-6.5",
  "cn-comment-threads-active-thread": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-date-picker-control": "hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-date-picker-editor-popover-content":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-date-picker-field": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "cn-date-picker-fields": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-date-picker-options": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "cn-date-picker-popup":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-date-picker-trigger": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-calendar-button-next": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-calendar-button-previous": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-calendar-cell": "hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-editor-calendar-disabled": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-calendar-outside": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-calendar-range-end": "bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-editor-calendar-range-middle": "bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-editor-calendar-range-start": "bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-editor-calendar-weekday": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] group-data-focus-visible/item:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] in-data-keys:group-data-highlighted/item:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-menu-item":
    "min-h-8.5 rounded-[6px] px-2.5 text-[length:13px] leading-[unset] data-highlighted:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] data-popup-open:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:min-h-7",
  "cn-editor-menu-row": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-menu-shortcut-kbd":
    "[&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:h-5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:w-5 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:rounded-[4px] [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:[border:0.5px_solid_light-dark(lch(91.9_0_282),lch(29.39_1.93_272))]",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[4.5px] data-[side=right]:data-[align=start]:-mt-[4.5px] data-[side=left]:data-[align=end]:-mb-[4.5px] data-[side=right]:data-[align=end]:-mb-[4.5px]",
  "cn-editor-menu-submenu-trigger-icon": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-menu-surface":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] font-[450] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium",
  "cn-editor-tooltip-kbd":
    "[border-width:0.5px] h-5.25 min-w-5.25 border-[color:light-dark(lch(91.9_0_282),_lch(20.28_1.93_272))] px-1 text-[color:light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-editor-tooltip-popup":
    "[border-width:0.5px] border-[color:light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] data-[side=top]:mb-2 data-[side=bottom]:mt-2 data-[side=left]:me-2 data-[side=right]:ms-2 [&_b]:text-[color:light-dark(lch(20_1_282),_lch(91.178_1.425_272))]",
  "cn-emoji-menu-popup": "max-h-[min(var(--available-height),417px)]",
  "cn-emoji-menu-popup-emoji-width": "w-[max-content]",
  "cn-emoji-menu-row": "w-3.75 text-[length:15px]",
  "cn-emoji-picker-icon":
    "rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] focus-visible:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] aria-pressed:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-emoji-picker-search-icon": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-find-bar-count": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-find-bar-field":
    "rounded-[6px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-find-bar-icon":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-find-bar-input": "placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-find-bar-text":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-find-bar-toggle":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-active:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-pressed:text-[color:light-dark(lch(9.794_0_282),_lch(91.178_1.425_272))] data-pressed:hover:text-[color:light-dark(lch(9.794_0_282),_lch(91.178_1.425_272))]",
  "cn-formatting-toolbar-default-buttons": "text-[length:13px]",
  "cn-formatting-toolbar-group": "gap-1.5",
  "cn-formatting-toolbar-group-2": "gap-1.5",
  "cn-formatting-toolbar-group-toolbar-gap": "gap-1.5",
  "cn-formatting-toolbar-root":
    "gap-1.5 rounded-[9999px] border-[light-dark(lch(86.5_0_282),_lch(38.03_1.93_272))] shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)]",
  "cn-image-controls-alt-field": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-image-controls-checkbox": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "cn-link-dialog": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-link-dialog-close":
    "rounded-[9999px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-link-dialog-field": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-link-popover":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] duration-0 hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-link-popover-edit-with-suggestions-label-color": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-link-popover-field": "placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] rounded-[9999px]",
  "cn-link-popover-open": "rounded-[9999px] text-[color:light-dark(lch(52.418_61.103_288.421),_lch(80_80_288.43))]",
  "cn-link-popover-popup-icon": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-link-popover-popup-icon-menu-muted": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-link-popover-suggestion-row": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-link-popover-suggestion-row-menu-muted": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-link-preview-popup-preview-radius":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-math-editor-input": "placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-media-controls":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-media-controls-button-radius":
    "rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] border-[color:light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] dark:border-[color:light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "cn-media-controls-field":
    "rounded-[6px] placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_light-dark(lch(91.9_0_282),lch(29.39_1.93_272))] bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-media-controls-primary": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-media-controls-surface":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "cn-media-controls-tab":
    "rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-mention-menu": "font-[450]",
  "cn-mention-menu-avatar": "w-4.5 h-4.5",
  "cn-mention-menu-avatar-avatar-size": "bg-[color:#5e6ad2] text-[color:#fff] w-4.5 h-4.5",
  "cn-mention-menu-row":
    "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] group-data-highlighted/item:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-mention-menu-row-icon-size": "size-5",
  "cn-message-composer-buttons-quiet":
    "hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-message-composer-buttons-send": "h-6 min-w-6 bg-[lch(47.918_59.303_288.421)] text-[lch(100_5_288.421)] hover:bg-[color:lch(47.918_59.303_288.421)]",
  "cn-message-composer-buttons-send-icon": "w-3.5 h-3.5",
  "cn-message-composer-buttons-stop": "w-[calc(14px_*_0.75)] h-[calc(14px_*_0.75)]",
  "cn-message-composer-content": "px-0",
  "cn-message-composer-root": "duration-150 [transition-timing-function:ease-in-out]",
  "cn-page-header":
    "rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-cover": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-cover-menu-item": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-icon": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-header-mono": "[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)]",
  "cn-page-header-quiet":
    "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] aria-expanded:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] aria-expanded:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-page-header-remove": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-page-link-address":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-slash-menu-block-row": "w-5 h-5 text-[color:light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-slash-menu-block-row-description-display": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-slash-menu-block-row-menu-muted": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "cn-table-controls-add":
    "rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] data-dragging:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-table-controls-grip":
    "rounded-[6px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "cn-table-of-contents-a": "hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "cn-toolbar-buttons":
    "rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] duration-0 hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(20_1_282),_lch(91.178_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:text-[light-dark(lch(20_1_282),_lch(91.178_1.425_272))] data-active:bg-[light-dark(lch(94.854_0.5_282),_lch(18.233_1.75_272))] data-active:text-[light-dark(lch(9.794_0_282),_lch(91.178_1.425_272))] data-active:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "cn-toolbar-buttons-menu": "w-50 min-w-0",
  "cn-user-avatar-fallback": "bg-[color:#5e6ad2] text-[color:#fff]",
  "code-language-menu":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] font-[450] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:font-medium max-h-[min(var(--available-height),_20rem)] w-[min(176.5px,_var(--available-width))]",
  "code-language-menu-item": "text-[length:13px] min-h-8",
  "code-language-menu-search": "m-1 rounded-[6px] bg-[color:color-mix(in_srgb,_light-dark(#f0f0f0,_#2a2a2a)_40%,_transparent)]",
  "comment-threads":
    "rounded-[10px] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "comment-threads-marker": "rounded-[9999px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "editor-menu-content": "editor-menu-scroll-fade-0",
  "editor-menu-icon": "size-5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "editor-menu-label":
    "px-2.5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=people],[data-menu=people]_*)&]:p-[9px_10px_4.6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2",
  "editor-menu-separator": "h-[0.5px] bg-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] mt-1.25 mb-1.25",
  "editor-menu-shortcut":
    "font-medium text-[length:11px] tracking-[normal] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] gap-0.75 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:gap-1",
  "editor-tooltip":
    "rounded-[8px] bg-popover px-2 py-1.25 font-[450] text-[light-dark(lch(20_1_282),_lch(91.178_1.425_272))] text-[length:11px] leading-[1.4] shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] [&_b]:text-[light-dark(lch(20_1_282),_lch(91.178_1.425_272))] duration-0 dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)]",
  "editor-tooltip-arrow": "bg-popover fill-popover hidden",
  "editor-tooltip-keys": "gap-0.75",
  "emoji-picker": "text-[length:13px]",
  "emoji-picker-categories": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "emoji-picker-category": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "emoji-picker-cell":
    "rounded-[6px] data-highlighted:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "emoji-picker-empty": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "emoji-picker-header": "border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]",
  "emoji-picker-popover":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "emoji-picker-search-clear":
    "rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "emoji-picker-search-input": "placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "emoji-picker-section-title": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "emoji-picker-skin-tone-options":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "find-bar":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "formatting-toolbar": "gap-1.5",
  "link-dialog":
    "rounded-[10px] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "link-preview-pending": "bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "math-editor":
    "rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "math-editor-source": "bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "media-picker-tab-list": "[box-shadow:inset_0_-1px_0_light-dark(lch(91.9_0_282),lch(29.39_1.93_272))]",
  "media-toolbar-bar":
    "border-[light-dark(lch(86.5_0_282),_lch(38.03_1.93_272))] shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)]",
  "mention-identifier": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "message-composer":
    "rounded-[10px] border-[length:0.5px] border-[light-dark(lch(91.9_0_282),_lch(16.793_1.93_272))] bg-[light-dark(lch(100_0_282),_lch(9.232_0.85_272))] px-4 py-3 shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] focus-within:border-[light-dark(lch(91.9_0_282),_lch(22.193_1.93_272))] focus-within:shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)] dark:focus-within:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)]",
  "message-composer-attach": "size-6 hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "message-composer-cancel": "h-6",
  "message-composer-expand": "hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]",
  "message-composer-footer": "pt-0 pr-0.5 pb-0.5 pl-0",
  "message-composer-send":
    "has-[>svg:only-child]:w-6 disabled:bg-[color:light-dark(lch(95_0_282),_lch(13.86_1.75_272))] disabled:text-[color:light-dark(lch(20_1_282),_lch(90.826_1.425_272))]",
  "message-composer-stop": "w-6",
  "model-menu-option-description": "text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "page-header-cover-actions":
    "rounded-[10px] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "page-header-cover-option": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-font-item":
    "rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] data-highlighted:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-icon-trigger":
    "rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] data-popup-open:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-header-settings-menu":
    "rounded-[9999px] aria-expanded:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] hover:bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:hover:bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))]",
  "page-outline-line": "bg-[light-dark(lch(66_1_282),_lch(39.452_1.425_272))]",
  "page-outline-link": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "page-outline-nav":
    "rounded-[10px] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
  "slash-menu-markdown": "text-[length:11px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] flex",
  "slash-menu-shortcut": "font-medium text-[length:11px] tracking-[normal] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]",
  "table-of-contents": "rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]",
  "toolbar-buttons-separator": "bg-[light-dark(lch(86.5_0_282),_lch(38.03_1.93_272))]",
} satisfies Record<string, string>;
