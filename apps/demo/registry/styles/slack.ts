/**
 * Slack's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-[light-dark(#454447,_#b9babd)] px-4",
  "ai-edit-input": "rounded-none placeholder:text-[light-dark(#454447,_#b9babd)] px-4",
  "ai-edit-reply": "px-4",
  "autocomplete-menu":
    "w-[min(32rem,var(--available-width))] rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)] [&:where(.style-slack_.cn-slack-narrow,_.style-slack_.cn-slack-narrow_*)]:max-h-[min(var(--available-height),_18rem)] [&:where(.style-slack_.cn-slack-shortcuts,_.style-slack_.cn-slack-shortcuts_*)]:max-h-[min(var(--available-height),_262px)]",
  "autocomplete-menu-footer":
    "border-transparent py-2 px-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:py-3",
  "autocomplete-menu-preview":
    "border-transparent rounded-[6px] [border-width:0px] [box-shadow:0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),rgb(232_232_232_/_0.13)),0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "autocomplete-menu-separator":
    "mx-[calc(0px_*_-1)] h-0 bg-transparent mt-0 mb-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mt-2 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mb-2",
  "autocomplete-row-badge":
    "bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:bg-[color:light-dark(#1264a3,_#0a77a7)]",
  "autocomplete-row-enter-hint": "text-[color:light-dark(#1d1c1d,_#f8f8f8)] bg-popover text-[length:13px] leading-5.25 rounded-[4px]",
  "autocomplete-row-shortcut": "tracking-[normal] text-[light-dark(#454447,_#b9babd)]",
  "block-menu-footer": "text-[light-dark(#454447,_#b9babd)]",
  "block-menu-search": "rounded-[6px]",
  "cn-autocomplete-menu-close-item-kbd": "text-[light-dark(#454447,_#b9babd)]",
  "cn-autocomplete-menu-group":
    "px-4 font-normal text-[light-dark(#454447,_#b9babd)] hidden [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "cn-autocomplete-menu-list":
    "py-2 px-0 editor-menu-scroll-fade-0 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:py-3",
  "cn-autocomplete-menu-status":
    "min-h-8 text-[light-dark(#454447,_#b9babd)] my-2 mx-0 px-4 text-[length:15px] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:my-3 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6",
  "cn-autocomplete-row-menu-row-detail-size": "text-[light-dark(#454447,_#b9babd)]",
  "cn-autocomplete-row-menu-row-menu-muted": "text-[light-dark(#454447,_#b9babd)]",
  "cn-autocomplete-row-menu-skeleton":
    "h-[calc(32px+6px)] px-4 gap-2 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6",
  "cn-block-handle": "rounded-[4px] hover:bg-transparent data-popup-open:bg-transparent",
  "cn-block-menu-section":
    "px-4 font-normal text-[light-dark(#454447,_#b9babd)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "cn-block-menu-sections-footer": "font-normal",
  "cn-code-language-menu-empty": "text-[light-dark(#454447,_#b9babd)] px-[calc(0px_+_--spacing(2))] text-[length:15px]",
  "cn-code-language-menu-list": "py-2 px-0",
  "cn-comment-threads-active-thread": "text-[light-dark(#454447,_#b9babd)]",
  "cn-date-picker-control":
    "hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-[color:#fff]",
  "cn-date-picker-editor-popover-content":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-[light-dark(#454447,_#b9babd)]",
  "cn-date-picker-item":
    "data-highlighted:text-[color:inherit] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-[color:#fff]",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-date-picker-trigger": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-calendar-button-next": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-calendar-button-previous": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-calendar-cell":
    "hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-[color:#fff]",
  "cn-editor-calendar-disabled": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-calendar-outside": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-calendar-range-end":
    "bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-[color:light-dark(#1264a3,_#0a77a7)]",
  "cn-editor-calendar-range-middle":
    "bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-[color:light-dark(#1264a3,_#0a77a7)]",
  "cn-editor-calendar-range-start":
    "bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-[color:light-dark(#1264a3,_#0a77a7)]",
  "cn-editor-calendar-weekday": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-[light-dark(#454447,_#b9babd)] group-data-focus-visible/item:text-[light-dark(#454447,_#b9babd)] in-data-keys:group-data-highlighted/item:text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-menu-item":
    "min-h-8 rounded-none px-4 text-[length:15px] leading-[unset] data-highlighted:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] data-highlighted:text-current data-popup-open:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-[color:#fff] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:focus-visible:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:focus-visible:text-[color:#fff] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:data-focus-visible:bg-[color:light-dark(#1264a3,_#0a77a7)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:data-focus-visible:text-[color:#fff] [:where([data-keys])_&]:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-[color:light-dark(#1264a3,_#0a77a7)] [:where([data-keys])_&]:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-[color:#fff] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-popup-open:bg-[color:light-dark(#1264a3,_#0a77a7)]",
  "cn-editor-menu-row": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(8px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(8px+0px)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=left]:data-[align=start]:mt-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=right]:data-[align=start]:mt-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=left]:data-[align=end]:mb-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=right]:data-[align=end]:mb-[calc(calc(12px_+_0px)_*_-1)]",
  "cn-editor-menu-submenu-trigger-icon": "text-[light-dark(#454447,_#b9babd)]",
  "cn-editor-menu-surface":
    "rounded-[6px] border-0 border-transparent py-2 px-0 shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:rounded-[4px] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:py-3",
  "cn-editor-tooltip-kbd": "h-5 min-w-5 rounded-[4px] bg-[color:#000] px-1 font-normal text-[color:light-dark(#fff,_#f8f8f8)]",
  "cn-editor-tooltip-popup":
    "[transition-timing-function:linear] [flex-direction:column] data-[side=top]:mb-3.75 data-[side=bottom]:mt-3.75 data-[side=left]:me-3.75 data-[side=right]:ms-3.75 [&_b]:text-[color:light-dark(#fff,_#f8f8f8)]",
  "cn-emoji-menu-popup": "max-h-[min(var(--available-height),13.75rem)]",
  "cn-emoji-menu-popup-emoji-width": "w-105",
  "cn-emoji-menu-row": "w-5.5 text-[length:22px]",
  "cn-emoji-picker-icon":
    "rounded-none hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] focus-visible:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] aria-pressed:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-emoji-picker-search-icon": "text-[light-dark(#454447,_#b9babd)]",
  "cn-find-bar-count": "text-[light-dark(#454447,_#b9babd)]",
  "cn-find-bar-field": "rounded-none border-transparent",
  "cn-find-bar-icon":
    "rounded-[4px] text-[light-dark(#454447,_#b9babd)] hover:bg-transparent hover:text-[light-dark(#454447,_#b9babd)] dark:hover:bg-transparent",
  "cn-find-bar-icon-icon-size": "w-4.5 h-4.5",
  "cn-find-bar-input": "placeholder:text-[light-dark(#454447,_#b9babd)]",
  "cn-find-bar-root": "py-2 px-0",
  "cn-find-bar-row-icon": "w-4.5 h-4.5",
  "cn-find-bar-row-icon-2": "w-4.5 h-4.5",
  "cn-find-bar-row-icon-icon-size": "w-4.5 h-4.5",
  "cn-find-bar-text":
    "rounded-[4px] text-[light-dark(#454447,_#b9babd)] hover:bg-transparent hover:text-[light-dark(#454447,_#b9babd)] dark:hover:bg-transparent",
  "cn-find-bar-toggle":
    "rounded-[4px] text-[light-dark(#454447,_#b9babd)] hover:bg-transparent hover:text-[light-dark(#454447,_#b9babd)] dark:hover:bg-transparent data-active:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] data-popup-open:bg-transparent data-pressed:text-[color:light-dark(#1d1c1d,_#f8f8f8)] data-pressed:hover:text-[color:light-dark(#1d1c1d,_#f8f8f8)]",
  "cn-formatting-toolbar-default-buttons": "text-[length:15px]",
  "cn-formatting-toolbar-group": "gap-1",
  "cn-formatting-toolbar-group-2": "gap-1",
  "cn-formatting-toolbar-group-toolbar-gap": "gap-1",
  "cn-formatting-toolbar-root":
    "gap-1 rounded-[8px] border-[light-dark(#5e5d6021,_#797c814d)] bg-[light-dark(#ffffff,_#171717)] shadow-[var(--shadow-lg,_0_10px_15px_-3px_rgb(0_0_0_/_0.1),_0_4px_6px_-4px_rgb(0_0_0_/_0.1))]",
  "cn-image-controls-alt-field": "text-[light-dark(#454447,_#b9babd)]",
  "cn-image-controls-checkbox": "border-transparent",
  "cn-link-dialog": "rounded-none text-[length:15px]",
  "cn-link-dialog-close":
    "rounded-[4px] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] focus-visible:[box-shadow:0_0_0_2px_light-dark(#1264a3,#1d9bd1)]",
  "cn-link-dialog-field":
    "rounded-none text-[length:15px] focus:border-[color:light-dark(#1264a3,_#1d9bd1)] focus:[box-shadow:0_0_0_3px_light-dark(#1264a3,#1d9bd1)] focus-visible:border-[color:light-dark(#1264a3,_#1d9bd1)]",
  "cn-link-popover": "rounded-[4px] text-[light-dark(#454447,_#b9babd)] duration-80 hover:bg-transparent dark:hover:bg-transparent",
  "cn-link-popover-edit-with-suggestions-label-color": "text-[light-dark(#454447,_#b9babd)]",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-link-popover-field": "placeholder:text-[light-dark(#454447,_#b9babd)]",
  "cn-link-popover-inline-link-field-icon": "w-4.5 h-4.5",
  "cn-link-popover-inline-link-field-icon-icon-size": "w-4.5 h-4.5",
  "cn-link-popover-open": "rounded-[4px] text-[color:light-dark(#1264a3,_#2ba5ce)]",
  "cn-link-popover-popup-icon": "text-[light-dark(#454447,_#b9babd)]",
  "cn-link-popover-popup-icon-2": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-3": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-4": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-icon-size": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-menu-muted": "text-[light-dark(#454447,_#b9babd)]",
  "cn-link-popover-suggestion-row": "text-[light-dark(#454447,_#b9babd)]",
  "cn-link-popover-suggestion-row-menu-muted": "text-[light-dark(#454447,_#b9babd)]",
  "cn-link-preview-popup-preview-radius":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-math-editor-input": "placeholder:text-[light-dark(#454447,_#b9babd)]",
  "cn-media-controls":
    "rounded-[4px] text-[light-dark(#454447,_#b9babd)] hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-[light-dark(#454447,_#b9babd)] data-popup-open:bg-transparent dark:hover:bg-transparent",
  "cn-media-controls-button-radius":
    "rounded-none border-transparent hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:border-transparent dark:hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-media-controls-field":
    "rounded-none placeholder:text-[light-dark(#454447,_#b9babd)] bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] [&:not(:focus,_[data-invalid])]:shadow-none",
  "cn-media-controls-primary": "rounded-none",
  "cn-media-controls-surface":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-media-controls-tab": "rounded-none text-[light-dark(#454447,_#b9babd)] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-mention-menu": "font-bold",
  "cn-mention-menu-avatar": "w-5 h-5 rounded-[4px]",
  "cn-mention-menu-avatar-avatar-size": "w-5 h-5 rounded-[4px] bg-[color:#e8912d] text-[color:#fff]",
  "cn-mention-menu-row": "text-[light-dark(#454447,_#b9babd)] group-data-highlighted/item:text-[light-dark(#454447,_#b9babd)]",
  "cn-message-composer-buttons-quiet": "hover:bg-transparent dark:hover:bg-transparent",
  "cn-message-composer-buttons-send": "h-7 min-w-7 rounded-[8px] bg-[#007a5a] text-[#fff] hover:bg-[color:#007a5a]",
  "cn-message-composer-buttons-stop": "w-[calc(16px_*_0.75)] h-[calc(16px_*_0.75)]",
  "cn-message-composer-content": "max-h-82.25 group-data-docked/composer:max-h-82.25 px-3",
  "cn-page-header":
    "rounded-none hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-page-header-cover": "rounded-none",
  "cn-page-header-cover-menu-item": "rounded-none",
  "cn-page-header-icon": "rounded-none",
  "cn-page-header-mono": "[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)]",
  "cn-page-header-quiet":
    "text-[light-dark(#454447,_#b9babd)] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] hover:text-[light-dark(#454447,_#b9babd)] dark:hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] aria-expanded:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] aria-expanded:text-[light-dark(#454447,_#b9babd)]",
  "cn-page-header-remove": "rounded-none",
  "cn-page-link-address": "rounded-[4px] text-[light-dark(#454447,_#b9babd)] hover:bg-transparent dark:hover:bg-transparent",
  "cn-slash-menu-block-row-description-display": "text-[light-dark(#454447,_#b9babd)]",
  "cn-slash-menu-block-row-menu-muted": "text-[light-dark(#454447,_#b9babd)]",
  "cn-table-controls-add":
    "rounded-none text-[light-dark(#454447,_#b9babd)] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] data-dragging:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-table-controls-grip":
    "rounded-none border-transparent text-[light-dark(#454447,_#b9babd)] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "cn-table-of-contents-a": "hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "cn-toolbar-buttons":
    "rounded-[4px] text-[light-dark(#454447,_#b9babd)] duration-80 hover:bg-transparent hover:text-[light-dark(#454447,_#b9babd)] dark:hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-[light-dark(#454447,_#b9babd)] data-active:bg-transparent data-active:text-[light-dark(#1d1c1d,_#f8f8f8)] data-popup-open:bg-transparent data-active:hover:bg-[color:light-dark(rgb(29_28_29_/_0.2),_rgb(209_210_211_/_0.2))]",
  "cn-toolbar-buttons-icon": "w-4.5 h-4.5",
  "cn-user-avatar-fallback": "bg-[color:#e8912d] text-[color:#fff]",
  "code-language-menu":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "code-language-menu-item": "text-[length:15px]",
  "code-language-menu-search": "m-[0.25rem_0.25rem_0] bg-[color:color-mix(in_srgb,_light-dark(#f0f0f0,_#2a2a2a)_40%,_transparent)] rounded-[6px]",
  "comment-threads": "rounded-[6px] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "comment-threads-marker": "rounded-[4px] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "editor-menu-content": "editor-menu-scroll-fade-0",
  "editor-menu-label":
    "px-4 font-normal text-[light-dark(#454447,_#b9babd)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "editor-menu-separator":
    "mx-[calc(0px_*_-1)] h-0 bg-transparent mt-0 mb-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mt-2 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mb-2",
  "editor-menu-shortcut": "tracking-[normal] text-[light-dark(#454447,_#b9babd)]",
  "editor-tooltip":
    "gap-1 rounded-[8px] bg-[light-dark(#1d1c1d,_#212428)] py-2 font-bold text-[light-dark(#fff,_#f8f8f8)] text-[length:13px] leading-[1.4] shadow-[0_0_0_1px_light-dark(transparent,_#797c81)] [&_b]:text-[light-dark(#fff,_#f8f8f8)] duration-80",
  "editor-tooltip-arrow": "bg-[color:light-dark(#1d1c1d,_#212428)] fill-[color:light-dark(#1d1c1d,_#212428)] hidden",
  "editor-tooltip-keys": "gap-1",
  "emoji-picker": "text-[length:15px]",
  "emoji-picker-categories": "border-transparent",
  "emoji-picker-category": "text-[light-dark(#454447,_#b9babd)]",
  "emoji-picker-cell": "rounded-none data-highlighted:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "emoji-picker-empty": "text-[light-dark(#454447,_#b9babd)]",
  "emoji-picker-header": "border-transparent",
  "emoji-picker-popover":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "emoji-picker-search-clear": "rounded-none text-[light-dark(#454447,_#b9babd)] hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "emoji-picker-search-input": "placeholder:text-[light-dark(#454447,_#b9babd)]",
  "emoji-picker-section-title": "text-[light-dark(#454447,_#b9babd)]",
  "emoji-picker-skin-tone-options":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "find-bar":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "formatting-toolbar": "gap-1",
  "link-dialog": "rounded-[6px] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "link-dialog-field": "text-[length:15px]",
  "link-dialog-header": "[&>h2]:text-[length:22px]",
  "link-preview-pending": "bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "math-editor":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "math-editor-source": "bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "media-picker-tab-list": "shadow-none",
  "media-toolbar-bar":
    "border-[light-dark(#5e5d6021,_#797c814d)] shadow-[var(--shadow-lg,_0_10px_15px_-3px_rgb(0_0_0_/_0.1),_0_4px_6px_-4px_rgb(0_0_0_/_0.1))] bg-[color:light-dark(#ffffff,_#171717)]",
  "mention-identifier": "text-[light-dark(#454447,_#b9babd)]",
  "mention-menu": "[&:where(.style-slack_.cn-slack-shortcuts,_.style-slack_.cn-slack-shortcuts_*)]:max-h-[min(var(--available-height),_262px)]",
  "message-composer":
    "gap-0 rounded-[12px] border-[light-dark(rgb(94_93_96_/_0.13),_#565856)] bg-[light-dark(#fff,_#212428)] p-0 focus-within:border-[light-dark(rgb(94_93_96_/_0.45),_#797c81)] focus-within:shadow-[0_1px_2px_rgb(0_0_0_/_0.047)]",
  "message-composer-attach":
    "size-7 bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] hover:bg-[color:light-dark(rgb(29_28_29_/_0.22),_rgb(248_248_248_/_0.14))] dark:hover:bg-[color:light-dark(rgb(29_28_29_/_0.22),_rgb(248_248_248_/_0.14))]",
  "message-composer-cancel": "h-7",
  "message-composer-expand": "hover:bg-transparent dark:hover:bg-transparent",
  "message-composer-send": "has-[>svg:only-child]:w-7 disabled:bg-transparent disabled:text-[color:light-dark(rgb(29_28_29_/_0.3),_rgb(248_248_248_/_0.3))]",
  "message-composer-stop": "w-7",
  "model-menu-option-description": "text-[light-dark(#454447,_#b9babd)]",
  "page-header-cover-actions": "rounded-[6px] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "page-header-cover-option": "rounded-none",
  "page-header-font-item": "rounded-none text-[light-dark(#454447,_#b9babd)] data-highlighted:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "page-header-icon-trigger":
    "rounded-none hover:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] data-popup-open:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "page-header-settings-menu":
    "rounded-[4px] aria-expanded:bg-[light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] hover:bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))] dark:hover:bg-[color:light-dark(rgb(29_28_29_/_0.06),_rgb(248_248_248_/_0.06))]",
  "page-outline-link": "rounded-none",
  "page-outline-nav": "rounded-[6px] shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
  "slash-menu-markdown": "text-[light-dark(#454447,_#b9babd)]",
  "slash-menu-shortcut": "tracking-[normal] text-[light-dark(#454447,_#b9babd)]",
  "table-of-contents": "rounded-none",
  "toolbar-buttons-separator": "bg-[light-dark(#5e5d6021,_#797c814d)]",
} satisfies Record<string, string>;
