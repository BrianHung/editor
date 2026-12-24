/**
 * Notion's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-[light-dark(#716f6b,_#999793)] px-2",
  "ai-edit-input": "rounded-[6px] placeholder:text-[light-dark(#716f6b,_#999793)] px-2",
  "ai-edit-reply": "px-2",
  "autocomplete-menu":
    "max-h-[min(var(--available-height),40vh,448px)] w-[min(324px,var(--available-width))] rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "autocomplete-menu-footer": "border-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))]",
  "autocomplete-menu-preview":
    "border-transparent left-[calc(100%_+_-13px)] w-39 rounded-[6px] [border-width:0px] bg-[color:#2c2c2b] px-2 py-2.25 text-[color:#f0efed] block [box-shadow:rgb(0_0_0_/_0.08)_0_4px_12px_-2px,rgb(255_255_255_/_0.05)_0_0_0_1px_inset] dark:[box-shadow:#383836_0_0_0_1px,rgb(25_25_25_/_0.2)_0_14px_28px_-6px,rgb(25_25_25_/_0.118)_0_2px_4px_-1px]",
  "autocomplete-menu-separator":
    "mx-2 bg-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))] mt-2.25 mb-1.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mt-0.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mb-0.75 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:mb-1.5",
  "autocomplete-row-badge": "bg-[color:light-dark(rgb(0_124_215_/_0.094),_rgb(67_155_255_/_0.24))] text-[color:#2783de]",
  "autocomplete-row-enter-hint": "bg-[color:light-dark(rgb(0_0_0_/_0.06),_rgb(255_255_255_/_0.08))]",
  "autocomplete-row-shortcut": "tracking-[normal] text-[light-dark(#a19e99,_#7d7a75)] flex",
  "autocomplete-row-skeleton": "gap-px",
  "block-handle": "pe-4 duration-200",
  "block-handle-add": "w-6",
  "block-menu-footer": "text-[light-dark(#716f6b,_#999793)] p-2",
  "block-menu-search":
    "m-[8px_8px_9px] rounded-[6px] bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] px-1.5 placeholder:text-[color:light-dark(color-mix(in_srgb,_currentColor_66%,_transparent),_color-mix(in_srgb,_currentColor_53%,_transparent))] focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
  "cn-autocomplete-menu-close-item-kbd": "text-[light-dark(#716f6b,_#999793)]",
  "cn-autocomplete-menu-group":
    "pb-2 text-[length:12px] text-[light-dark(#797671,_#ada9a3)] [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "cn-autocomplete-menu-group-2": "gap-px",
  "cn-autocomplete-menu-group-item-spacing": "gap-px",
  "cn-autocomplete-menu-list": "editor-menu-scroll-fade-8",
  "cn-autocomplete-menu-status": "min-h-8 text-[light-dark(#716f6b,_#999793)]",
  "cn-autocomplete-row-menu-row": "size-5 text-[light-dark(#383836,_#e6e5e3)] [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5",
  "cn-autocomplete-row-menu-row-detail-size": "text-[light-dark(#716f6b,_#999793)] text-[length:12px]",
  "cn-autocomplete-row-menu-row-menu-muted": "text-[light-dark(#716f6b,_#999793)]",
  "cn-autocomplete-row-menu-skeleton": "gap-2 px-2 h-8.75",
  "cn-autocomplete-row-menu-skeleton-2": "bg-[color:light-dark(rgb(55_53_47_/_0.06),_rgb(255_255_255_/_0.055))]",
  "cn-autocomplete-row-menu-skeleton-icon-size": "w-5 [:is([data-menu=color],[data-menu=color]_*)&]:w-6.5",
  "cn-autocomplete-row-menu-skeleton-menu-skeleton": "bg-[color:light-dark(rgb(55_53_47_/_0.06),_rgb(255_255_255_/_0.055))]",
  "cn-block-handle": "hover:bg-muted data-popup-open:bg-muted text-[color:light-dark(#ada9a3,_#7d7a75)] rounded-[4px]",
  "cn-block-handle-add-icon": "w-[15.25px] h-[15.25px]",
  "cn-block-handle-drag-icon": "w-6 h-6",
  "cn-block-handle-editor-menu-trigger": "w-4.5",
  "cn-block-menu-section":
    "pb-2 text-[length:12px] text-[light-dark(#797671,_#ada9a3)] [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "cn-block-menu-sections-editor-menu-content": "max-h-[min(var(--available-height),_70vh)] w-55",
  "cn-block-menu-sections-editor-menu-content-menu-width": "w-55",
  "cn-block-menu-sections-list": "gap-px",
  "cn-block-menu-sections-row-icon": "w-5 h-5",
  "cn-block-menu-sections-surface": "gap-px w-66.25",
  "cn-code-language-menu-empty": "text-[light-dark(#716f6b,_#999793)]",
  "cn-code-language-menu-item-icon": "w-5 h-5",
  "cn-code-language-menu-list": "gap-px",
  "cn-comment-threads-active-thread": "text-[light-dark(#716f6b,_#999793)]",
  "cn-date-picker-editor-popover-content":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-[light-dark(#716f6b,_#999793)]",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-date-picker-root": "bg-[light-dark(rgb(135_131_120_/_0.3),_rgb(202_204_206_/_0.3))] data-checked:bg-[#2783de] h-4.5 w-7.5",
  "cn-date-picker-thumb": "bg-primary-foreground",
  "cn-date-picker-trigger": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-calendar-button-next": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-calendar-button-previous": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-calendar-disabled": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-calendar-outside": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-calendar-weekday": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-menu-checkbox-item": "bg-primary-foreground",
  "cn-editor-menu-enter": "duration-200 ease-[ease] data-starting-style:scale-96 data-[menu=block]:origin-center",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-[light-dark(#716f6b,_#999793)] group-data-focus-visible/item:text-[light-dark(#716f6b,_#999793)] in-data-keys:group-data-highlighted/item:text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-menu-item":
    "min-h-8 rounded-[6px] leading-[1.2] data-highlighted:focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:py-px [.cn-notion-turn-into_&]:rounded-[6px]",
  "cn-editor-menu-row": "text-[light-dark(#716f6b,_#999793)] block",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=left]:data-[align=end]:-mb-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=end]:-mb-[calc(--spacing(1)+0px)]",
  "cn-editor-menu-submenu-trigger-icon": "text-[light-dark(#716f6b,_#999793)]",
  "cn-editor-menu-surface":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-editor-tooltip-kbd": "text-[color:#ada9a3]",
  "cn-editor-tooltip-popup": "[&_b]:text-[color:#f0efed]",
  "cn-emoji-menu-item": "w-8 h-8 text-[length:24px]",
  "cn-emoji-picker-icon": "rounded-[6px]",
  "cn-emoji-picker-search-icon": "text-[light-dark(#716f6b,_#999793)]",
  "cn-find-bar-count": "text-[light-dark(#716f6b,_#999793)]",
  "cn-find-bar-field": "rounded-[6px] border-transparent",
  "cn-find-bar-icon": "rounded-[6px] text-[light-dark(#383836,_#e6e5e3)] hover:bg-muted hover:text-[light-dark(#383836,_#e6e5e3)] dark:hover:bg-muted",
  "cn-find-bar-input": "placeholder:text-[light-dark(#716f6b,_#999793)]",
  "cn-find-bar-text": "rounded-[6px] text-[light-dark(#383836,_#e6e5e3)] hover:bg-muted hover:text-[light-dark(#383836,_#e6e5e3)] dark:hover:bg-muted",
  "cn-find-bar-toggle":
    "rounded-[6px] text-[light-dark(#716f6b,_#999793)] hover:bg-muted hover:text-[light-dark(#716f6b,_#999793)] dark:hover:bg-muted data-popup-open:bg-muted data-pressed:text-[color:#2783de] data-pressed:hover:text-[color:#2783de]",
  "cn-formatting-toolbar-popup": "[transition-delay:30ms] duration-100 data-starting-style:[scale:0.98]",
  "cn-formatting-toolbar-root":
    "rounded-[14px] border-0 border-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))] p-2 shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-image-controls-alt-field": "text-[light-dark(#716f6b,_#999793)]",
  "cn-image-controls-checkbox": "border-transparent",
  "cn-link-dialog": "rounded-[6px]",
  "cn-link-dialog-close": "rounded-[6px]",
  "cn-link-dialog-field": "rounded-[6px]",
  "cn-link-popover": "rounded-[6px] text-[light-dark(#716f6b,_#999793)] duration-0 hover:bg-muted dark:hover:bg-muted",
  "cn-link-popover-edit-with-suggestions": "px-3 py-3.5",
  "cn-link-popover-edit-with-suggestions-label-color": "text-[color:light-dark(#797671,_#ada9a3)]",
  "cn-link-popover-editor-popover-content": "data-[side=bottom]:mt-2 data-[side=top]:mb-2 w-[min(var(--available-width),_330px)] px-3 py-3.5",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-link-popover-field":
    "placeholder:text-[light-dark(#716f6b,_#999793)] rounded-[6px] bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] px-1.5 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px] dark:bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))]",
  "cn-link-popover-open": "rounded-[6px]",
  "cn-link-popover-popup-icon": "text-[light-dark(#716f6b,_#999793)]",
  "cn-link-popover-popup-icon-menu-muted": "text-[light-dark(#716f6b,_#999793)]",
  "cn-link-popover-suggestion-row": "text-[color:light-dark(rgb(142_139_134),_rgb(173_169_163))]",
  "cn-link-popover-suggestion-row-menu-muted": "text-[light-dark(#716f6b,_#999793)]",
  "cn-link-preview-popup": "w-[max-content] p-1 text-[length:12px] leading-4",
  "cn-link-preview-popup-preview-radius":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-math-editor-input": "placeholder:text-[light-dark(#716f6b,_#999793)]",
  "cn-media-controls":
    "rounded-[6px] text-[light-dark(#716f6b,_#999793)] hover:bg-muted aria-expanded:bg-muted aria-expanded:text-[light-dark(#716f6b,_#999793)] data-popup-open:bg-muted dark:hover:bg-muted",
  "cn-media-controls-button-radius":
    "rounded-[6px] border-[color:light-dark(rgb(28_19_1_/_0.11),_rgb(255_255_235_/_0.1))] dark:border-[color:light-dark(rgb(28_19_1_/_0.11),_rgb(255_255_235_/_0.1))]",
  "cn-media-controls-field":
    "rounded-[6px] bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] px-1.5 focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px] dark:bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] placeholder:text-[color:color-mix(in_srgb,_currentColor_37.5%,_transparent)] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_light-dark(rgb(28_19_1_/_0.11),rgb(255_255_235_/_0.1))]",
  "cn-media-controls-primary": "rounded-[6px] bg-[color:#2783de] text-[color:#f3f9fd] hover:bg-[color:#1f76cc]",
  "cn-media-controls-primary-width": "w-75",
  "cn-media-controls-surface":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-media-controls-tab": "rounded-[6px] text-[color:#8e8b86]",
  "cn-mention-menu-avatar": "rounded-[4px]",
  "cn-mention-menu-avatar-avatar-size": "rounded-[4px]",
  "cn-mention-menu-row": "text-[light-dark(#716f6b,_#999793)] group-data-highlighted/item:text-[light-dark(#716f6b,_#999793)]",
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
  "cn-page-header": "rounded-[6px] text-[color:light-dark(#a19e99,_#7d7a75)] hover:text-[color:light-dark(#a19e99,_#7d7a75)]",
  "cn-page-header-body": "mt-[calc(42px_*_-1)]",
  "cn-page-header-cover": "rounded-[6px]",
  "cn-page-header-cover-menu-item": "rounded-[6px]",
  "cn-page-header-emoji-picker-panel": "m-[calc(12px_8px_8px_*_-1)]",
  "cn-page-header-icon": "rounded-[6px]",
  "cn-page-header-mono": "[font-family:iawriter-mono,Nitti,Menlo,Courier,monospace]",
  "cn-page-header-quiet": "text-[light-dark(#716f6b,_#999793)] hover:text-[light-dark(#716f6b,_#999793)] aria-expanded:text-[light-dark(#716f6b,_#999793)]",
  "cn-page-header-remove": "rounded-[6px]",
  "cn-page-header-serif": "[font-family:Lyon-Text,Georgia,ui-serif,serif]",
  "cn-page-link-address": "rounded-[6px] text-[light-dark(#716f6b,_#999793)] hover:bg-muted dark:hover:bg-muted",
  "cn-slash-menu-actions-icon": "w-5 h-5",
  "cn-slash-menu-actions-icon-glyph-size": "w-5 h-5",
  "cn-slash-menu-block-row":
    "w-11.5 h-11.5 rounded-[4px] border-[color:light-dark(rgb(55_53_47_/_0.09),_rgb(255_255_255_/_0.094))] bg-background text-[color:light-dark(#383836,_#e6e5e3)]",
  "cn-slash-menu-block-row-description-display": "text-[light-dark(#716f6b,_#999793)] block",
  "cn-slash-menu-block-row-menu-muted": "text-[light-dark(#716f6b,_#999793)]",
  "cn-slash-menu-icon": "w-5 h-5",
  "cn-table-controls-add": "border-border text-[color:light-dark(#8e8b86,_#ada9a3)] rounded-[4px] [&_svg]:w-3 [&_svg]:h-3",
  "cn-table-controls-editor-popover-content": "pt-2",
  "cn-table-controls-editor-popover-content-add-offset": "pl-2",
  "cn-table-controls-grip":
    "rounded-[6px] border-transparent text-[light-dark(#716f6b,_#999793)] shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "cn-table-of-contents-nav": "text-[color:#7d7a75]",
  "cn-toolbar-buttons":
    "rounded-[6px] text-[light-dark(#383836,_#e6e5e3)] duration-0 hover:bg-muted hover:text-[light-dark(#383836,_#e6e5e3)] dark:hover:bg-muted aria-expanded:bg-muted aria-expanded:text-[light-dark(#383836,_#e6e5e3)] data-active:bg-transparent data-active:text-[#2783de] data-active:hover:bg-muted data-popup-open:bg-muted",
  "code-language-menu":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)] data-[side=bottom]:mt-2 data-[side=top]:mb-2 max-h-[min(var(--available-height),_20rem)] w-[min(240px,_var(--available-width))]",
  "code-language-menu-search":
    "m-[12px_12px_8px] rounded-[6px] bg-[color:light-dark(rgb(66_35_3_/_0.03),_rgb(252_252_252_/_0.03))] px-1.5 placeholder:text-[color:light-dark(color-mix(in_srgb,_currentColor_66%,_transparent),_color-mix(in_srgb,_currentColor_53%,_transparent))] focus:[box-shadow:var(--primary)_0_0_0_1px_inset,var(--primary)_0_0_0_1px]",
  "color-menu-swatch":
    "[&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:w-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:h-6.5 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:text-[length:16px]",
  "column-controls-line": "bg-[color:light-dark(rgb(28_19_1_/_0.11),_rgb(255_255_235_/_0.1))]",
  "comment-popover": "w-[min(var(--available-width),_470px)]",
  "comment-threads":
    "rounded-[10px] shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "comment-threads-marker": "rounded-[6px]",
  "editor-menu-content": "editor-menu-scroll-fade-8",
  "editor-menu-icon": "size-5 text-[light-dark(#383836,_#e6e5e3)] [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5",
  "editor-menu-label":
    "pb-2 text-[length:12px] text-[light-dark(#797671,_#ada9a3)] [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px]",
  "editor-menu-separator":
    "mx-2 bg-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))] [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mt-0.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mb-0.75 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:mb-1.5",
  "editor-menu-shortcut": "tracking-[normal] text-[light-dark(#a19e99,_#7d7a75)]",
  "editor-menu-switch": "bg-[light-dark(rgb(135_131_120_/_0.3),_rgb(202_204_206_/_0.3))] group-data-checked/item:bg-[#2783de]",
  "editor-tooltip":
    "rounded-[6px] bg-[#2c2c2b] px-2 py-1.25 text-[#ada9a3] leading-[1.4] shadow-[0_4px_12px_-2px_rgb(0_0_0_/_0.08),_0_0_0_1px_inset_rgb(255_255_255_/_0.05)] [&_b]:text-[#ada9a3] duration-50",
  "editor-tooltip-arrow": "hidden",
  "emoji-picker-categories": "border-transparent",
  "emoji-picker-category": "text-[light-dark(#716f6b,_#999793)]",
  "emoji-picker-cell": "rounded-[6px]",
  "emoji-picker-empty": "text-[light-dark(#716f6b,_#999793)]",
  "emoji-picker-header": "border-transparent",
  "emoji-picker-popover":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "emoji-picker-search-clear": "rounded-[6px] text-[light-dark(#716f6b,_#999793)]",
  "emoji-picker-search-input": "placeholder:text-[light-dark(#716f6b,_#999793)]",
  "emoji-picker-section-title": "text-[light-dark(#716f6b,_#999793)]",
  "emoji-picker-skin-tone-options":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "find-bar":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)] mx-4 mt-4",
  "link-dialog":
    "rounded-[10px] shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "link-popover-field": "w-[min(330px,_var(--available-width))]",
  "math-editor":
    "rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "math-editor-source": "bg-accent",
  "media-link-form": "gap-3",
  "media-link-form-hint": "text-[color:light-dark(#7d7a75,_#ada9a3)]",
  "media-picker-panel": "pt-3 px-2 pb-2",
  "media-picker-tab-indicator": "left-[calc(var(--active-tab-left)_+_8px)] w-[calc(var(--active-tab-width)_-_2_*_8px)]",
  "media-picker-tab-list": "gap-0 [box-shadow:inset_0_-1px_0_light-dark(rgb(42_28_0_/_0.07),rgb(255_255_243_/_0.082))]",
  "media-toolbar-bar":
    "border-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))] shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "media-upload-button": "px-2 py-1",
  "mention-identifier": "text-[light-dark(#716f6b,_#999793)]",
  "message-composer":
    "[[data-slot=comment-popover]_&]:bg-popover [[data-slot=comment-popover]_&]:px-2.5 [[data-slot=comment-popover]_&]:py-2.25 [[data-slot=comment-popover]_&]:focus-within:border-[light-dark(rgb(55_53_47_/_0.09),_rgb(255_255_255_/_0.055))] [[data-slot=comment-popover]_&]:focus-within:shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)]",
  "message-composer-attach": "hover:bg-muted dark:hover:bg-muted [[data-slot=comment-popover]_&]:size-5",
  "message-composer-cancel": "[[data-slot=comment-popover]_&]:h-5",
  "message-composer-expand": "hover:bg-muted dark:hover:bg-muted",
  "message-composer-send":
    "[[data-slot=comment-popover]_&]:has-[>svg:only-child]:w-5 [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:bg-[color:light-dark(rgb(55_53_47_/_0.2),_rgb(255_255_255_/_0.25))] [&:where(.style-notion_[data-slot=comment-popover],_.style-notion_[data-slot=comment-popover]_*)]:disabled:text-popover",
  "message-composer-stop": "[[data-slot=comment-popover]_&]:w-5",
  "model-menu-option-description": "text-[light-dark(#716f6b,_#999793)]",
  "page-header-actions": "-ms-1.75",
  "page-header-body": "not-data-cover:pt-8 @min-[640px]:not-data-cover:pt-20 @min-[640px]:data-icon:not-data-cover:pt-24",
  "page-header-cover": "h-[min(30vh,_280px)]",
  "page-header-cover-actions":
    "rounded-[10px] shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)]",
  "page-header-cover-option": "rounded-[6px]",
  "page-header-font-item": "rounded-[6px] text-[light-dark(#716f6b,_#999793)]",
  "page-header-icon": "ms-0.5",
  "page-header-icon-trigger": "rounded-[6px]",
  "page-header-settings-menu": "rounded-[6px] hover:bg-accent dark:hover:bg-accent",
  "page-link-address": "text-[color:light-dark(#716f6b,_#ada9a3)]",
  "page-outline-line":
    "bg-[light-dark(rgb(28_19_1_/_0.11),_rgb(255_252_235_/_0.306))] data-active:bg-[light-dark(#32302c,_#d3d3d3)] data-active:[box-shadow:0_0_3px_light-dark(transparent,#d3d3d3)]",
  "page-outline-link":
    "rounded-[6px] text-[color:light-dark(#7d7a75,_#ada9a3)] text-[length:13px] hover:bg-[color:light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))] [&[aria-current=location]]:text-[color:#2783de]",
  "page-outline-nav":
    "shadow-[0_20px_24px_0_rgb(25_25_25_/_0.05),_0_5px_8px_0_rgb(25_25_25_/_0.027),_0_0_0_1px_rgb(42_28_0_/_0.07)] dark:shadow-[0_0_0_1px_#383836,_0_14px_28px_-6px_rgb(25_25_25_/_0.2),_0_2px_4px_-1px_rgb(25_25_25_/_0.118)] rounded-[14px] bg-background",
  "slash-menu-markdown": "text-[light-dark(#a19e99,_#7d7a75)]",
  "slash-menu-shortcut": "tracking-[normal] text-[light-dark(#a19e99,_#7d7a75)] flex",
  "table-of-contents": "rounded-[6px] [&.ProseMirror-selectednode]:bg-[color:var(--editor-selected)]",
  "toc-link-text":
    "[background-image:linear-gradient(light-dark(rgb(28_19_1_/_0.11),rgb(255_255_235_/_0.1)),light-dark(rgb(28_19_1_/_0.11),rgb(255_255_235_/_0.1)))]",
  "toolbar-buttons-separator": "bg-[light-dark(rgb(42_28_0_/_0.07),_rgb(255_255_243_/_0.082))]",
} satisfies Record<string, string>;
