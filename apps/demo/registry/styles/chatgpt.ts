/**
 * Chatgpt's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-[light-dark(#6e6e6e,_#afafaf)] px-2",
  "ai-edit-input": "rounded-[12px] placeholder:text-[light-dark(#6e6e6e,_#afafaf)] px-2",
  "ai-edit-reply": "px-2",
  "autocomplete-menu":
    "w-[min(48rem,var(--available-width))] rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "autocomplete-menu-footer": "border-transparent py-2 px-2",
  "autocomplete-menu-preview":
    "border-transparent [border-width:0px] rounded-[20px] [box-shadow:0_0_0_1px_rgb(0_0_0_/_0.04),0_2px_8px_rgb(0_0_0_/_0.04),0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:[box-shadow:inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "autocomplete-menu-separator": "mx-[calc(8px_*_-1)] h-0 bg-transparent mt-0 mb-0",
  "autocomplete-row-badge": "bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] text-[length:11px] rounded-[4px]",
  "autocomplete-row-shortcut": "tracking-[normal] text-[light-dark(#6e6e6e,_#afafaf)]",
  "block-menu-footer": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "block-menu-search": "placeholder:text-[color:light-dark(#6e6e6e,_#afafaf)] rounded-[6px]",
  "cn-autocomplete-menu-close-item-kbd": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-autocomplete-menu-group":
    "font-normal text-[length:14px] text-[light-dark(#6e6e6e,_#afafaf)] leading-5 sticky bg-popover pt-2 px-2 pb-1 [:where([data-slot=autocomplete-group]:first-child)_&]:px-2 [:where([data-slot=autocomplete-group]:first-child)_&]:py-1",
  "cn-autocomplete-menu-list": "py-2 px-2 editor-menu-scroll-fade-4 editor-menu-scroll-fade-progress",
  "cn-autocomplete-menu-status": "min-h-9 text-[light-dark(#6e6e6e,_#afafaf)] my-2 mx-2",
  "cn-autocomplete-row-menu-row": "text-foreground",
  "cn-autocomplete-row-menu-row-description-gap": "gap-2",
  "cn-autocomplete-row-menu-row-detail-size": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-autocomplete-row-menu-row-menu-muted": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-autocomplete-row-menu-skeleton": "h-[calc(36px+6px)] gap-3 px-2",
  "cn-block-handle":
    "rounded-[9999px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-block-menu-section": "font-normal text-[length:14px] text-[light-dark(#6e6e6e,_#afafaf)] pt-2 px-2 pb-1",
  "cn-block-menu-sections-footer": "font-normal",
  "cn-code-language-menu-empty": "text-[light-dark(#6e6e6e,_#afafaf)] px-[calc(8px_+_--spacing(2))]",
  "cn-code-language-menu-list": "py-2 px-2",
  "cn-comment-threads-active-thread": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-date-picker-control": "hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-date-picker-editor-popover-content":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-date-picker-trigger": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-calendar-button-next": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-calendar-button-previous": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-calendar-cell": "hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-editor-calendar-disabled": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-calendar-outside": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-calendar-range-end": "bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-editor-calendar-range-middle": "bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-editor-calendar-range-start": "bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-editor-calendar-weekday": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-[light-dark(#6e6e6e,_#afafaf)] group-data-focus-visible/item:text-[light-dark(#6e6e6e,_#afafaf)] in-data-keys:group-data-highlighted/item:text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-menu-item":
    "min-h-9 gap-3 rounded-[12px] leading-[unset] data-highlighted:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-editor-menu-row": "text-[light-dark(#6e6e6e,_#afafaf)] inline [&:before]:ps-2",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(8px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(8px+0px)]",
  "cn-editor-menu-submenu-trigger-icon": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-editor-menu-surface":
    "rounded-[20px] border-0 border-transparent py-2 px-2 shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-editor-tooltip-kbd":
    "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:h-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:min-w-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:px-0 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-[color:light-dark(#fff,_#ededed)]",
  "cn-editor-tooltip-popup":
    "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-2 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:rounded-[16px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-[color:light-dark(#0d0d0d,_#212121)] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:py-1.25 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:font-semibold [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-[color:light-dark(#fff,_#ededed)] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-[length:14px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:leading-4.5 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[box-shadow:0_8px_18px_rgb(15_23_42_/_0.2)]",
  "cn-editor-tooltip-popup-tooltip-foreground": "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[&_b]:text-[color:light-dark(#fff,_#ededed)]",
  "cn-emoji-picker-icon":
    "rounded-[12px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] focus-visible:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-pressed:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-emoji-picker-search-icon": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-find-bar-count": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-find-bar-field": "h-9 rounded-[12px] border-border",
  "cn-find-bar-icon":
    "size-9 rounded-[9999px] text-[light-dark(#5d5d5d,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:text-[light-dark(#5d5d5d,_#afafaf)] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-find-bar-input": "placeholder:text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-find-bar-root": "py-2 px-2",
  "cn-find-bar-text":
    "h-9 rounded-[9999px] text-[light-dark(#5d5d5d,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:text-[light-dark(#5d5d5d,_#afafaf)] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-find-bar-toggle":
    "rounded-[9999px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:text-[light-dark(#6e6e6e,_#afafaf)] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-active:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-pressed:text-[color:light-dark(#0d0d0d,_#fff)] data-pressed:hover:text-[color:light-dark(#0d0d0d,_#fff)]",
  "cn-formatting-toolbar-root":
    "rounded-[20px] border-transparent shadow-[0_4px_16px_rgb(0_0_0_/_0.08),_0_0_1px_rgb(0_0_0_/_0.62)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-image-controls-alt-field": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-image-controls-checkbox": "border-border",
  "cn-link-dialog": "rounded-[12px]",
  "cn-link-dialog-close":
    "rounded-[9999px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-link-dialog-field": "rounded-[12px]",
  "cn-link-popover":
    "size-9 rounded-[9999px] text-[light-dark(#6e6e6e,_#afafaf)] duration-0 hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-link-popover-edit-with-suggestions-label-color": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-link-popover-field": "placeholder:text-[light-dark(#6e6e6e,_#afafaf)] rounded-[4px]",
  "cn-link-popover-open": "rounded-[9999px] text-primary",
  "cn-link-popover-popup-icon": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-link-popover-popup-icon-menu-muted": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-link-popover-suggestion-row": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-link-popover-suggestion-row-menu-muted": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-link-preview-popup-preview-radius":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-math-editor-input": "placeholder:text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-media-controls":
    "rounded-[9999px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:text-[light-dark(#6e6e6e,_#afafaf)] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-media-controls-button-radius":
    "rounded-[12px] border-transparent hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:border-transparent dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-media-controls-field":
    "rounded-[12px] placeholder:text-[light-dark(#6e6e6e,_#afafaf)] [&:not(:focus,_[data-invalid])]:shadow-none bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-media-controls-primary": "rounded-[12px]",
  "cn-media-controls-surface":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-media-controls-tab": "rounded-[12px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-mention-menu-row": "text-[light-dark(#6e6e6e,_#afafaf)] group-data-highlighted/item:text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-message-composer-attachments-attachment":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:h-15 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[14px] [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-[color:light-dark(#f5f5f5,_#303030)]",
  "cn-message-composer-attachments-attachment-attachment-size":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:data-image:w-15",
  "cn-message-composer-attachments-attachment-remove":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:top-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:right-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-[color:light-dark(#5d5d5d,_#afafaf)] [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:text-[color:light-dark(#fff,_#000)]",
  "cn-message-composer-attachments-file-tile": "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[calc(14px_-_4px)]",
  "cn-message-composer-buttons-quiet":
    "hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-message-composer-buttons-send": "h-9 min-w-9 bg-[#2c67c5] text-[#fff] hover:bg-[color:#2c67c5]",
  "cn-message-composer-content":
    "max-h-[min(25dvh,_max(1lh,_round(down,_25dvh,_1lh)))] group-data-docked/composer:max-h-[min(25dvh,_max(1lh,_round(down,_25dvh,_1lh)))] px-0 group-data-multiline/composer:min-h-[2lh]",
  "cn-message-root": "max-w-[70%] rounded-[22px] bg-[color:light-dark(#e8f3fe,_#173e76)] px-4 py-2.5 text-[color:light-dark(#0c274a,_#f6fafe)]",
  "cn-page-header":
    "rounded-[12px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-page-header-cover": "rounded-[12px]",
  "cn-page-header-cover-menu-item": "rounded-[12px]",
  "cn-page-header-icon": "rounded-[12px]",
  "cn-page-header-quiet":
    "text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:text-[light-dark(#6e6e6e,_#afafaf)] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-page-header-remove": "rounded-[12px]",
  "cn-page-link-address":
    "rounded-[9999px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-slash-menu-actions-icon": "w-5 h-5",
  "cn-slash-menu-actions-icon-glyph-size": "w-5 h-5",
  "cn-slash-menu-block-row": "w-5 h-5 text-foreground",
  "cn-slash-menu-block-row-description-display": "text-[light-dark(#6e6e6e,_#afafaf)] inline",
  "cn-slash-menu-block-row-menu-muted": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "cn-slash-menu-icon": "w-5 h-5",
  "cn-table-controls-add":
    "rounded-[12px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-dragging:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-table-controls-grip":
    "rounded-[12px] border-transparent text-[light-dark(#6e6e6e,_#afafaf)] shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "cn-table-of-contents-a": "hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "cn-toolbar-buttons":
    "h-9 min-w-9 rounded-[9999px] text-[light-dark(#5d5d5d,_#afafaf)] duration-0 hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:text-[light-dark(#5d5d5d,_#afafaf)] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:text-[light-dark(#5d5d5d,_#afafaf)] data-active:bg-transparent data-active:text-[light-dark(#0d0d0d,_#fff)] data-active:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "code-language-menu":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "code-language-menu-search":
    "placeholder:text-[color:light-dark(#6e6e6e,_#afafaf)] m-[0.25rem_0.25rem_0] rounded-[6px] bg-[color:color-mix(in_srgb,_light-dark(#f0f0f0,_#2a2a2a)_40%,_transparent)]",
  "comment-threads":
    "rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "comment-threads-marker": "rounded-[9999px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "editor-menu-content": "editor-menu-scroll-fade-4 editor-menu-scroll-fade-progress",
  "editor-menu-icon": "text-foreground",
  "editor-menu-label": "font-normal text-[length:14px] text-[light-dark(#6e6e6e,_#afafaf)] leading-5",
  "editor-menu-separator": "mx-[calc(8px_*_-1)] h-0 bg-transparent mt-0 mb-0",
  "editor-menu-shortcut": "tracking-[normal] text-[light-dark(#6e6e6e,_#afafaf)]",
  "editor-tooltip": "rounded-[6px] px-2 py-1 leading-[1.4] duration-0",
  "editor-tooltip-arrow":
    "hidden [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-[color:light-dark(#0d0d0d,_#212121)] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:fill-[color:light-dark(#0d0d0d,_#212121)]",
  "editor-tooltip-keys":
    "[.chatgpt-hint_&]:[align-items:center] [.chatgpt-hint_&]:h-4.5 [.chatgpt-hint_&]:px-1.5 [.chatgpt-hint_&]:rounded-[8px] [.chatgpt-hint_&]:[background:light-dark(rgb(255_255_255_/_0.25),rgb(237_237_237_/_0.25))] [.chatgpt-hint_&]:tracking-[-0.15px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-0",
  "emoji-picker-categories": "border-border",
  "emoji-picker-category": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "emoji-picker-cell": "rounded-[12px] data-highlighted:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "emoji-picker-empty": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "emoji-picker-header": "border-border",
  "emoji-picker-popover":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "emoji-picker-search-clear": "rounded-[12px] text-[light-dark(#6e6e6e,_#afafaf)] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "emoji-picker-search-input": "placeholder:text-[light-dark(#6e6e6e,_#afafaf)]",
  "emoji-picker-section-title": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "emoji-picker-skin-tone-options":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "find-bar":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "link-dialog":
    "rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "link-preview-pending": "bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "math-editor":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "math-editor-source": "bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "media-picker-tab-list": "shadow-none",
  "media-toolbar-bar": "border-transparent shadow-[0_4px_16px_rgb(0_0_0_/_0.08),_0_0_1px_rgb(0_0_0_/_0.62)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "mention-identifier": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "message-composer":
    "gap-[0_4px] rounded-[26px] border-transparent bg-popover p-2 shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] focus-within:border-transparent focus-within:shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:bg-[rgb(27_27_27_/_0.95)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)] dark:focus-within:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "message-composer-attach":
    "size-9 hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "message-composer-cancel": "h-9",
  "message-composer-expand":
    "hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "message-composer-send": "has-[>svg:only-child]:w-9 disabled:bg-[color:#2c67c5] disabled:text-[color:#fff]",
  "message-composer-stop": "w-9",
  "model-menu-option-description": "text-[light-dark(#6e6e6e,_#afafaf)] text-[length:13px] leading-4.25",
  "page-header-cover-actions":
    "rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "page-header-cover-option": "rounded-[12px]",
  "page-header-font-item": "rounded-[12px] text-[light-dark(#6e6e6e,_#afafaf)] data-highlighted:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "page-header-icon-trigger":
    "rounded-[12px] hover:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "page-header-settings-menu":
    "rounded-[9999px] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] hover:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))]",
  "page-link-address": "text-[color:light-dark(#6e6e6e,_#afafaf)]",
  "page-outline-link": "rounded-[12px]",
  "page-outline-nav":
    "rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.04),_0_2px_8px_rgb(0_0_0_/_0.04),_0_4px_80px_8px_rgb(0_0_0_/_0.024)] dark:shadow-[inset_0_0_1px_rgb(255_255_255_/_0.2)]",
  "slash-menu-markdown": "text-[light-dark(#6e6e6e,_#afafaf)]",
  "slash-menu-shortcut": "tracking-[normal] text-[light-dark(#6e6e6e,_#afafaf)]",
  "table-of-contents": "rounded-[12px]",
  "toolbar-buttons-separator": "bg-transparent",
} satisfies Record<string, string>;
