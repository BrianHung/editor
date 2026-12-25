/**
 * Slack's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-foreground/83.5 px-4",
  "ai-edit-input": "rounded-none placeholder:text-foreground/83.5 px-4",
  "ai-edit-reply": "px-4",
  "autocomplete-label": "[&_mark]:bg-yellow-500/13 [&_mark]:text-current dark:[&_mark]:text-yellow-500/92 in-data-[menu=people]:[&_mark]:text-current",
  "autocomplete-menu":
    "w-[min(32rem,var(--available-width))] rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] [&:where(.style-slack_.cn-slack-narrow,_.style-slack_.cn-slack-narrow_*)]:max-h-[min(var(--available-height),_18rem)] [&:where(.style-slack_.cn-slack-shortcuts,_.style-slack_.cn-slack-shortcuts_*)]:max-h-[min(var(--available-height),_262px)] in-data-[slot=editor-menu-content]:rounded-[4px]",
  "autocomplete-menu-footer":
    "border-transparent py-2 px-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:py-3",
  "autocomplete-menu-preview":
    "border-transparent rounded-[6px] [border-width:0px] [box-shadow:0_0_0_1px_--alpha(var(--foreground)/13%),0_4px_12px_0_--alpha(var(--color-black)/8%)] in-data-[slot=editor-menu-content]:rounded-[4px]",
  "autocomplete-menu-separator":
    "mx-[calc(0px_*_-1)] h-0 bg-transparent mt-0 mb-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mt-2 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mb-2",
  "autocomplete-row-badge":
    "bg-muted-foreground/9.5 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:bg-ring/71",
  "autocomplete-row-enter-hint":
    "text-foreground dark:text-white/97 bg-popover text-[length:13px] leading-5.25 rounded-[4px] group-data-highlighted/item:inline-block",
  "autocomplete-row-match": "bg-yellow-500/13 text-current dark:text-yellow-500/92 in-data-[menu=people]:text-current",
  "autocomplete-row-shortcut": "tracking-[normal] text-foreground/83.5",
  "block-menu-footer": "text-foreground/83.5",
  "block-menu-search": "rounded-[6px] placeholder:text-foreground/83.5",
  "cn-autocomplete-menu-close-item-kbd": "text-foreground/83.5",
  "cn-autocomplete-menu-group":
    "px-4 font-normal text-foreground/83.5 hidden [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "cn-autocomplete-menu-list":
    "py-2 px-0 editor-menu-scroll-fade-0 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:py-3",
  "cn-autocomplete-menu-status":
    "min-h-8 text-foreground/83.5 my-2 mx-0 px-4 text-[length:15px] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:my-3 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6",
  "cn-autocomplete-row-menu-row-detail-size": "text-foreground/83.5",
  "cn-autocomplete-row-menu-row-menu-muted": "text-foreground/83.5",
  "cn-autocomplete-row-menu-skeleton":
    "h-[calc(32px+6px)] px-4 gap-2 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6",
  "cn-block-handle": "rounded-[4px] hover:bg-transparent data-popup-open:bg-transparent",
  "cn-block-menu-section":
    "px-4 font-normal text-foreground/83.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "cn-block-menu-sections-footer": "font-normal",
  "cn-code-language-menu-empty": "text-foreground/83.5 px-[calc(0px_+_--spacing(2))] text-[length:15px]",
  "cn-code-language-menu-list": "py-2 px-0",
  "cn-comment-threads-active-thread": "text-foreground/83.5",
  "cn-date-picker-control":
    "hover:bg-muted-foreground/9.5 hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring/71 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-white",
  "cn-date-picker-editor-popover-content":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] in-data-[slot=editor-menu-content]:rounded-[4px]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-foreground/83.5",
  "cn-date-picker-item":
    "data-highlighted:text-[color:inherit] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring/71 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-white",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] in-data-[slot=editor-menu-content]:rounded-[4px]",
  "cn-date-picker-trigger": "text-foreground/83.5",
  "cn-editor-calendar-button-next": "text-foreground/83.5",
  "cn-editor-calendar-button-previous": "text-foreground/83.5",
  "cn-editor-calendar-cell":
    "hover:bg-muted-foreground/9.5 hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring/71 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-white",
  "cn-editor-calendar-disabled": "text-foreground/83.5",
  "cn-editor-calendar-outside": "text-foreground/83.5",
  "cn-editor-calendar-range-end":
    "bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71",
  "cn-editor-calendar-range-middle":
    "bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71",
  "cn-editor-calendar-range-start":
    "bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71",
  "cn-editor-calendar-weekday": "text-foreground/83.5",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-foreground/83.5 group-data-focus-visible/item:text-foreground/83.5 in-data-keys:group-data-highlighted/item:text-foreground/83.5",
  "cn-editor-menu-item":
    "min-h-8 rounded-none px-4 text-[length:15px] leading-[unset] data-highlighted:bg-muted-foreground/9.5 data-highlighted:text-current data-popup-open:bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring/71 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-white [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:focus-visible:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:focus-visible:bg-ring/71 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:focus-visible:text-white [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:data-focus-visible:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:data-focus-visible:bg-ring/71 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:data-focus-visible:text-white [:where([data-keys])_&]:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring dark:[:where([data-keys])_&]:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring/71 [:where([data-keys])_&]:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-white [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-popup-open:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-popup-open:bg-ring/71",
  "cn-editor-menu-row": "text-foreground/83.5",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(8px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(8px+0px)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=left]:data-[align=start]:mt-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=right]:data-[align=start]:mt-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=left]:data-[align=end]:mb-[calc(calc(12px_+_0px)_*_-1)] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-[side=right]:data-[align=end]:mb-[calc(calc(12px_+_0px)_*_-1)]",
  "cn-editor-menu-submenu-trigger-icon": "text-foreground/83.5",
  "cn-editor-menu-surface":
    "rounded-[6px] border-0 border-transparent py-2 px-0 shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:rounded-[4px] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:py-3",
  "cn-editor-tooltip-kbd": "h-5 min-w-5 rounded-[4px] bg-black px-1 font-normal text-white/97",
  "cn-editor-tooltip-popup":
    "[flex-direction:column] data-[side=top]:mb-3.75 data-[side=bottom]:mt-3.75 data-[side=left]:me-3.75 data-[side=right]:ms-3.75 [&_b]:text-white/97 [&_[data-slot=kbd]]:rounded-[4px]",
  "cn-emoji-menu-popup": "max-h-[min(var(--available-height),13.75rem)]",
  "cn-emoji-menu-popup-emoji-width": "w-105",
  "cn-emoji-menu-row": "w-5.5 text-[length:22px]",
  "cn-emoji-picker-icon": "rounded-none hover:bg-muted-foreground/9.5 focus-visible:bg-muted-foreground/9.5 aria-pressed:bg-muted-foreground/9.5",
  "cn-emoji-picker-search-icon": "text-foreground/83.5",
  "cn-find-bar-count": "text-foreground/83.5",
  "cn-find-bar-field": "rounded-none border-transparent",
  "cn-find-bar-icon": "rounded-[4px] text-foreground/83.5 hover:bg-transparent hover:text-foreground/83.5 dark:hover:bg-transparent",
  "cn-find-bar-icon-icon-size": "w-4.5 h-4.5",
  "cn-find-bar-input": "placeholder:text-foreground/83.5",
  "cn-find-bar-root": "py-2 px-0",
  "cn-find-bar-row-icon": "w-4.5 h-4.5",
  "cn-find-bar-row-icon-2": "w-4.5 h-4.5",
  "cn-find-bar-row-icon-icon-size": "w-4.5 h-4.5",
  "cn-find-bar-text": "rounded-[4px] text-foreground/83.5 hover:bg-transparent hover:text-foreground/83.5 dark:hover:bg-transparent",
  "cn-find-bar-toggle":
    "rounded-[4px] text-foreground/83.5 hover:bg-transparent hover:text-foreground/83.5 dark:hover:bg-transparent data-active:bg-muted-foreground/9.5 data-popup-open:bg-transparent data-pressed:text-foreground dark:data-pressed:text-white/97 data-pressed:hover:text-foreground dark:data-pressed:hover:text-white/97",
  "cn-formatting-toolbar-default-buttons": "text-[length:15px]",
  "cn-formatting-toolbar-group": "gap-1",
  "cn-formatting-toolbar-popup": "duration-66 ease-out",
  "cn-formatting-toolbar-root":
    "h-9 gap-1 rounded-[8px] border-0 bg-foreground dark:bg-popover p-1 text-white/85 dark:text-foreground shadow-[0_0_0_1px_--alpha(var(--color-neutral-200)/25%),_0_1px_3px_--alpha(var(--color-black)/8%)]",
  "cn-image-controls-alt-field": "text-foreground/83.5",
  "cn-image-controls-checkbox": "border-transparent",
  "cn-link-dialog": "rounded-none text-[length:15px]",
  "cn-link-dialog-close": "rounded-[4px] hover:bg-muted-foreground/9.5 focus-visible:[box-shadow:0_0_0_2px_var(--ring)]",
  "cn-link-dialog-field": "rounded-none text-[length:15px] focus:border-ring focus:[box-shadow:0_0_0_3px_var(--ring)] focus-visible:border-ring",
  "cn-link-popover": "rounded-[4px] text-foreground/83.5 duration-80 hover:bg-transparent dark:hover:bg-transparent",
  "cn-link-popover-edit-with-suggestions-label-color": "text-foreground/83.5",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "cn-link-popover-field": "placeholder:text-foreground/83.5 rounded-[4px]",
  "cn-link-popover-inline-link-field-icon": "w-4.5 h-4.5",
  "cn-link-popover-inline-link-field-icon-icon-size": "w-4.5 h-4.5",
  "cn-link-popover-open": "rounded-[4px] text-ring dark:text-ring",
  "cn-link-popover-popup-icon": "text-foreground/83.5",
  "cn-link-popover-popup-icon-2": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-3": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-4": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-icon-size": "w-4.5 h-4.5",
  "cn-link-popover-popup-icon-menu-muted": "text-foreground/83.5",
  "cn-link-popover-suggestion-row": "text-foreground/83.5",
  "cn-link-popover-suggestion-row-menu-muted": "text-foreground/83.5",
  "cn-link-preview-popup-preview-radius":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "cn-math-editor-input": "placeholder:text-foreground/83.5",
  "cn-media-controls":
    "rounded-[4px] text-foreground/83.5 hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-foreground/83.5 data-popup-open:bg-transparent dark:hover:bg-transparent",
  "cn-media-controls-button-radius": "rounded-none border-transparent hover:bg-muted-foreground/9.5 dark:border-transparent",
  "cn-media-controls-field": "rounded-none placeholder:text-foreground/83.5 bg-muted-foreground/9.5 [&:not(:focus,_[data-invalid])]:shadow-none",
  "cn-media-controls-primary": "rounded-none",
  "cn-media-controls-surface":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "cn-media-controls-tab": "rounded-none text-foreground/83.5 hover:bg-muted-foreground/9.5",
  "cn-mention-menu": "font-bold",
  "cn-mention-menu-avatar": "w-5 h-5 rounded-[4px]",
  "cn-mention-menu-avatar-avatar-size": "w-5 h-5 rounded-[4px] bg-amber-600/77 dark:bg-amber-500/91 text-white",
  "cn-mention-menu-row": "text-foreground/83.5 group-data-highlighted/item:text-foreground/83.5",
  "cn-message-composer-buttons-quiet": "hover:bg-transparent dark:hover:bg-transparent",
  "cn-message-composer-buttons-send": "h-7 min-w-7 rounded-[8px] bg-emerald-700 text-white hover:bg-emerald-700",
  "cn-message-composer-buttons-stop": "w-[calc(16px_*_0.75)] h-[calc(16px_*_0.75)]",
  "cn-message-composer-content":
    "max-h-82.25 group-data-docked/composer:max-h-82.25 px-3 [--heading-1-size:18px] [--heading-2-size:15px] [--heading-3-size:15px] [--heading-weight:900] [--heading-3-weight:700] [--heading-2-mt:--spacing(3.75)] [--heading-mb:--spacing(1)] [--heading-leading:var(--editor-line-height)]",
  "cn-page-header": "rounded-none hover:bg-muted-foreground/9.5",
  "cn-page-header-cover": "rounded-none",
  "cn-page-header-cover-menu-item": "rounded-none",
  "cn-page-header-icon": "rounded-none",
  "cn-page-header-mono": "[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)]",
  "cn-page-header-quiet":
    "text-foreground/83.5 hover:bg-muted-foreground/9.5 hover:text-foreground/83.5 aria-expanded:bg-muted-foreground/9.5 aria-expanded:text-foreground/83.5",
  "cn-page-header-remove": "rounded-none",
  "cn-page-link-address": "rounded-[4px] text-foreground/83.5 hover:bg-transparent dark:hover:bg-transparent",
  "cn-slash-menu-block-row-description-display": "text-foreground/83.5",
  "cn-slash-menu-block-row-menu-muted": "text-foreground/83.5",
  "cn-table-controls-add": "rounded-none text-foreground/83.5 hover:bg-muted-foreground/9.5 data-dragging:bg-muted-foreground/9.5",
  "cn-table-controls-grip":
    "rounded-none border-transparent text-foreground/83.5 shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "cn-table-of-contents-a": "hover:bg-muted-foreground/9.5",
  "cn-toolbar-buttons":
    "rounded-[4px] text-foreground/83.5 duration-80 hover:bg-transparent hover:text-foreground/83.5 dark:hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-foreground/83.5 data-active:bg-transparent data-active:text-foreground dark:data-active:text-white/97 data-popup-open:bg-transparent data-active:hover:bg-foreground/20 in-data-[slot=bubble-menu]:text-white/85 in-data-[slot=bubble-menu]:hover:bg-white/10 in-data-[slot=bubble-menu]:hover:text-white in-data-[slot=bubble-menu]:aria-expanded:text-white in-data-[slot=bubble-menu]:data-active:text-white in-data-[slot=bubble-menu]:data-active:bg-white/15 dark:in-data-[slot=bubble-menu]:text-foreground dark:in-data-[slot=bubble-menu]:data-active:text-white/97",
  "cn-toolbar-buttons-icon": "w-4.5 h-4.5",
  "cn-user-avatar-fallback": "bg-amber-600/77 dark:bg-amber-500/91 text-white",
  "code-language-menu":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "code-language-menu-item": "text-[length:15px]",
  "code-language-menu-search":
    "m-[0.25rem_0.25rem_0] bg-[color:color-mix(in_srgb,_--alpha(var(--muted)/90%)_40%,_transparent)] dark:bg-[color:color-mix(in_srgb,_--alpha(var(--muted)/80%)_40%,_transparent)] rounded-[6px] placeholder:text-foreground/83.5",
  "comment-threads": "rounded-[6px] shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "comment-threads-marker": "rounded-[4px] hover:bg-muted-foreground/9.5",
  "editor-menu-content": "editor-menu-scroll-fade-0",
  "editor-menu-label":
    "px-4 font-normal text-foreground/83.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1",
  "editor-menu-separator":
    "mx-[calc(0px_*_-1)] h-0 bg-transparent mt-0 mb-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mt-2 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mb-2",
  "editor-menu-shortcut": "tracking-[normal] text-foreground/83.5",
  "editor-tooltip":
    "gap-1 rounded-[8px] bg-foreground dark:bg-popover py-2 font-bold text-white/97 text-[length:13px] leading-[1.4] shadow-[0_0_0_1px_transparent] dark:shadow-[0_0_0_1px_--alpha(var(--muted-foreground)/74%)] [&_b]:text-white/97 duration-60",
  "editor-tooltip-arrow": "bg-foreground dark:bg-popover fill-foreground dark:fill-popover hidden",
  "editor-tooltip-keys": "gap-1",
  "emoji-picker": "text-[length:15px]",
  "emoji-picker-categories": "border-transparent",
  "emoji-picker-category": "text-foreground/83.5",
  "emoji-picker-cell": "rounded-none data-highlighted:bg-muted-foreground/9.5",
  "emoji-picker-empty": "text-foreground/83.5",
  "emoji-picker-header": "border-transparent",
  "emoji-picker-popover":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "emoji-picker-search-clear": "rounded-none text-foreground/83.5 hover:bg-muted-foreground/9.5",
  "emoji-picker-search-input": "placeholder:text-foreground/83.5",
  "emoji-picker-section-title": "text-foreground/83.5",
  "emoji-picker-skin-tone-options":
    "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "find-bar": "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "formatting-toolbar": "gap-1",
  "link-dialog": "rounded-[6px] shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "link-dialog-field": "text-[length:15px]",
  "link-dialog-header": "[&>h2]:text-[length:22px]",
  "link-preview-pending": "bg-muted-foreground/9.5",
  "math-editor": "rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "math-editor-source": "bg-muted-foreground/9.5",
  "media-picker-tab-list": "shadow-none",
  "media-toolbar-bar":
    "border-foreground/12 shadow-[var(--shadow-lg,_0_10px_15px_-3px_--alpha(var(--color-black)/10%),_0_4px_6px_-4px_--alpha(var(--color-black)/10%))] bg-white dark:bg-black/35",
  "mention-identifier": "text-foreground/83.5",
  "mention-menu": "[&:where(.style-slack_.cn-slack-shortcuts,_.style-slack_.cn-slack-shortcuts_*)]:max-h-[min(var(--available-height),_262px)]",
  "message-composer":
    "gap-0 rounded-[12px] border-muted-foreground/13 dark:border-foreground/30 bg-popover p-0 focus-within:border-muted-foreground/45 dark:focus-within:border-muted-foreground/74 focus-within:shadow-[0_1px_2px_--alpha(var(--color-black)/4.5%)]",
  "message-composer-attach": "size-7 bg-muted-foreground/9.5 hover:bg-muted-foreground/28",
  "message-composer-cancel": "h-7",
  "message-composer-expand": "hover:bg-transparent dark:hover:bg-transparent",
  "message-composer-send": "has-[>svg:only-child]:w-7 disabled:bg-transparent disabled:text-foreground/33",
  "message-composer-stop": "w-7",
  "model-menu-option-description": "text-foreground/83.5",
  "page-header-cover-actions": "rounded-[6px] shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "page-header-cover-option": "rounded-none",
  "page-header-font-item": "rounded-none text-foreground/83.5 data-highlighted:bg-muted-foreground/9.5",
  "page-header-icon-trigger": "rounded-none hover:bg-muted-foreground/9.5 data-popup-open:bg-muted-foreground/9.5",
  "page-header-settings-menu": "rounded-[4px] aria-expanded:bg-muted-foreground/9.5 hover:bg-muted-foreground/9.5",
  "page-link-address": "text-foreground/83.5",
  "page-outline-link": "rounded-none",
  "page-outline-nav": "rounded-[6px] shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)]",
  "slash-menu-markdown": "text-foreground/83.5",
  "slash-menu-shortcut": "tracking-[normal] text-foreground/83.5",
  "table-of-contents": "rounded-none",
  "toolbar-buttons-separator":
    "bg-foreground/12 in-data-[slot=bubble-menu]:mx-0.5 in-data-[slot=bubble-menu]:h-5 in-data-[slot=bubble-menu]:w-px in-data-[slot=bubble-menu]:self-center in-data-[slot=bubble-menu]:bg-white/20",
} satisfies Record<string, string>;
