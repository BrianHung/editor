/**
 * Chatgpt's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "text-foreground/60 dark:text-muted-foreground px-2",
  "ai-edit-input": "rounded-[12px] placeholder:text-foreground/60 dark:placeholder:text-muted-foreground px-2",
  "ai-edit-reply": "px-2",
  "autocomplete-label": "[&_mark]:text-foreground",
  "autocomplete-menu":
    "w-[min(48rem,var(--available-width))] rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "autocomplete-menu-footer": "border-transparent py-2 px-2",
  "autocomplete-menu-preview":
    "border-transparent [border-width:0px] rounded-[20px] [box-shadow:0_0_0_1px_--alpha(var(--color-black)/4%),0_2px_8px_--alpha(var(--color-black)/4%),0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:[box-shadow:inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "autocomplete-menu-separator": "mx-[calc(8px_*_-1)] h-0 bg-transparent mt-0 mb-0",
  "autocomplete-row-badge": "bg-muted/67.5 text-[length:11px] rounded-[4px]",
  "autocomplete-row-match": "text-foreground",
  "autocomplete-row-shortcut": "tracking-[normal] text-foreground/60 dark:text-muted-foreground",
  "block-menu-footer": "text-foreground/60 dark:text-muted-foreground",
  "block-menu-search": "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground rounded-[6px]",
  "cn-autocomplete-menu-close-item-kbd": "text-foreground/60 dark:text-muted-foreground",
  "cn-autocomplete-menu-group":
    "font-normal text-[length:14px] text-foreground/60 dark:text-muted-foreground leading-5 sticky bg-popover pt-2 px-2 pb-1 [:where([data-slot=autocomplete-group]:first-child)_&]:px-2 [:where([data-slot=autocomplete-group]:first-child)_&]:py-1",
  "cn-autocomplete-menu-list": "py-2 px-2 editor-menu-scroll-fade-4 editor-menu-scroll-fade-progress",
  "cn-autocomplete-menu-status": "min-h-9 text-foreground/60 dark:text-muted-foreground my-2 mx-2",
  "cn-autocomplete-row-menu-row": "text-foreground",
  "cn-autocomplete-row-menu-row-description-gap": "gap-2",
  "cn-autocomplete-row-menu-row-detail-size": "text-foreground/60 dark:text-muted-foreground",
  "cn-autocomplete-row-menu-row-menu-muted": "text-foreground/60 dark:text-muted-foreground",
  "cn-autocomplete-row-menu-skeleton": "h-[calc(36px+6px)] gap-3 px-2",
  "cn-block-handle": "rounded-[9999px] hover:bg-muted/67.5 data-popup-open:bg-muted/67.5",
  "cn-block-menu-section": "font-normal text-[length:14px] text-foreground/60 dark:text-muted-foreground pt-2 px-2 pb-1",
  "cn-block-menu-sections-footer": "font-normal",
  "cn-code-language-menu-empty": "text-foreground/60 dark:text-muted-foreground px-[calc(8px_+_--spacing(2))]",
  "cn-code-language-menu-list": "py-2 px-2",
  "cn-comment-threads-active-thread": "text-foreground/60 dark:text-muted-foreground",
  "cn-date-picker-control": "hover:bg-muted/67.5",
  "cn-date-picker-editor-popover-content":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-date-picker-field": "border-transparent",
  "cn-date-picker-fields": "text-foreground/60 dark:text-muted-foreground",
  "cn-date-picker-options": "border-transparent",
  "cn-date-picker-popup":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-date-picker-trigger": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-calendar-button-next": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-calendar-button-previous": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-calendar-cell": "hover:bg-muted/67.5",
  "cn-editor-calendar-disabled": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-calendar-outside": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-calendar-range-end": "bg-muted/67.5",
  "cn-editor-calendar-range-middle": "bg-muted/67.5",
  "cn-editor-calendar-range-start": "bg-muted/67.5",
  "cn-editor-calendar-weekday": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-foreground/60 dark:group-focus-visible/item:text-muted-foreground group-data-focus-visible/item:text-foreground/60 dark:group-data-focus-visible/item:text-muted-foreground in-data-keys:group-data-highlighted/item:text-foreground/60 dark:in-data-keys:group-data-highlighted/item:text-muted-foreground",
  "cn-editor-menu-item": "min-h-9 gap-3 rounded-[12px] leading-[unset] data-highlighted:bg-muted/67.5 data-popup-open:bg-muted/67.5",
  "cn-editor-menu-row": "text-foreground/60 dark:text-muted-foreground inline [&:before]:ps-2",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(8px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(8px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(8px+0px)]",
  "cn-editor-menu-submenu-trigger-icon": "text-foreground/60 dark:text-muted-foreground",
  "cn-editor-menu-surface":
    "rounded-[20px] border-0 border-transparent py-2 px-2 shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-editor-tooltip-kbd":
    "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:h-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:min-w-auto [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:px-0 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-foreground",
  "cn-editor-tooltip-popup":
    "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-2 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:rounded-[16px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-popover [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:py-1.25 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:font-semibold [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-foreground [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:text-[length:14px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:leading-4.5 [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[box-shadow:0_8px_18px_--alpha(var(--foreground)/20%)] dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[box-shadow:0_8px_18px_--alpha(var(--popover)/20%)]",
  "cn-editor-tooltip-popup-tooltip-foreground":
    "[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[&_b]:text-popover dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:[&_b]:text-foreground",
  "cn-emoji-picker-icon": "rounded-[12px] hover:bg-muted/67.5 focus-visible:bg-muted/67.5 aria-pressed:bg-muted/67.5",
  "cn-emoji-picker-search-icon": "text-foreground/60 dark:text-muted-foreground",
  "cn-find-bar-count": "text-foreground/60 dark:text-muted-foreground",
  "cn-find-bar-field": "h-9 rounded-[12px] border-border",
  "cn-find-bar-icon": "size-9 rounded-[9999px] text-foreground/68 hover:bg-muted/67.5 hover:text-foreground/68",
  "cn-find-bar-input": "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground",
  "cn-find-bar-root": "py-2 px-2",
  "cn-find-bar-text": "h-9 rounded-[9999px] text-foreground/68 hover:bg-muted/67.5 hover:text-foreground/68",
  "cn-find-bar-toggle":
    "rounded-[9999px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5 hover:text-foreground/60 dark:hover:text-muted-foreground data-active:bg-muted/67.5 data-popup-open:bg-muted/67.5 data-pressed:text-foreground dark:data-pressed:text-white data-pressed:hover:text-foreground dark:data-pressed:hover:text-white",
  "cn-formatting-toolbar-root":
    "rounded-[12px] border-transparent p-1 gap-0.5 shadow-[0_0_0_0.5px_--alpha(var(--color-black)/10%),_0_8px_16px_-4px_--alpha(var(--color-black)/19%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-image-controls-alt-field": "text-foreground/60 dark:text-muted-foreground",
  "cn-image-controls-checkbox": "border-border",
  "cn-link-dialog": "rounded-[12px]",
  "cn-link-dialog-close": "rounded-[9999px] hover:bg-muted/67.5",
  "cn-link-dialog-field": "rounded-[12px]",
  "cn-link-popover": "size-9 rounded-[9999px] text-foreground/60 dark:text-muted-foreground duration-0 hover:bg-muted/67.5",
  "cn-link-popover-edit-with-suggestions-label-color": "text-foreground/60 dark:text-muted-foreground",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-link-popover-field": "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground rounded-[4px]",
  "cn-link-popover-open": "rounded-[9999px] text-primary",
  "cn-link-popover-popup-icon": "text-foreground/60 dark:text-muted-foreground",
  "cn-link-popover-popup-icon-menu-muted": "text-foreground/60 dark:text-muted-foreground",
  "cn-link-popover-suggestion-row": "text-foreground/60 dark:text-muted-foreground",
  "cn-link-popover-suggestion-row-menu-muted": "text-foreground/60 dark:text-muted-foreground",
  "cn-link-preview-popup-preview-radius":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-math-editor-input": "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground",
  "cn-media-controls":
    "rounded-[9999px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5 aria-expanded:bg-muted/67.5 aria-expanded:text-foreground/60 dark:aria-expanded:text-muted-foreground data-popup-open:bg-muted/67.5",
  "cn-media-controls-button-radius": "rounded-[12px] border-transparent hover:bg-muted/67.5 dark:border-transparent",
  "cn-media-controls-field":
    "rounded-[12px] placeholder:text-foreground/60 dark:placeholder:text-muted-foreground [&:not(:focus,_[data-invalid])]:shadow-none bg-muted/67.5",
  "cn-media-controls-primary": "rounded-[12px]",
  "cn-media-controls-surface":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-media-controls-tab": "rounded-[12px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5",
  "cn-mention-menu-row":
    "text-foreground/60 dark:text-muted-foreground group-data-highlighted/item:text-foreground/60 dark:group-data-highlighted/item:text-muted-foreground",
  "cn-message-composer-attachments-attachment":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:h-15 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[14px] [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-muted/47.5",
  "cn-message-composer-attachments-attachment-attachment-size":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:data-image:w-15",
  "cn-message-composer-attachments-attachment-remove":
    "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:top-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:end-1.5 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:bg-foreground/68 [&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:text-popover dark:[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:text-black",
  "cn-message-composer-attachments-file-tile": "[&:where(.style-chatgpt_.cn-chatgpt-pasted,_.style-chatgpt_.cn-chatgpt-pasted_*)]:rounded-[calc(14px_-_4px)]",
  "cn-message-composer-buttons-quiet": "hover:bg-muted/67.5",
  "cn-message-composer-buttons-send": "h-9 min-w-9 bg-primary dark:bg-blue-500/74 text-white hover:bg-primary dark:hover:bg-blue-500/74",
  "cn-message-composer-content":
    "max-h-[min(25dvh,_max(1lh,_round(down,_25dvh,_1lh)))] group-data-docked/composer:max-h-[min(25dvh,_max(1lh,_round(down,_25dvh,_1lh)))] px-0 group-data-multiline/composer:min-h-[2lh] [--heading-1-size:24px] [--heading-1-leading:--spacing(6.5)] [--heading-leading:1.25] [--list-gap:0px] [--list-indent:--spacing(5)] [--quote-border-width:2px] [--quote-border-color:--alpha(var(--muted-foreground)/34%)] dark:[--quote-border-color:--alpha(var(--muted-foreground)/39%)] [--quote-indent:--spacing(3)] [--code-block-radius:12px] [--code-block-background:--alpha(var(--muted)/16%)] dark:[--code-block-background:var(--color-black)] [--code-block-padding:--spacing(2)] [--code-block-font-size:12px] [--code-block-leading:--spacing(5)] [--code-text-radius:2px] [--code-text-leading:--spacing(4.5)] [--code-text-min-height:--spacing(5)] [--rule-margin:--spacing(3)] [--code-header-pointer-events:none] [--code-header-white-space:normal] [--code-header-user-select:none] [--code-radius:2px] [--code-background:--alpha(var(--muted)/67.5%)] [--code-font-size:1em]",
  "cn-message-content":
    "not-in-[.cn-message-bubble]:[&>*+*]:mt-2 in-[.cn-message-bubble]:leading-6 [--code-radius:6px] [--code-padding-x:--spacing(1.5)] [--code-padding-y:1px] [--code-font-size:0.92em] [--code-background:var(--muted)] dark:[--code-background:--alpha(var(--muted-foreground)/17.5%)]",
  "cn-message-root": "max-w-[70%] rounded-[22px] bg-primary/8.5 dark:bg-blue-600/40 px-4 py-2.5 text-sky-950 dark:text-white/97.5",
  "cn-page-header": "rounded-[12px] hover:bg-muted/67.5",
  "cn-page-header-cover": "rounded-[12px]",
  "cn-page-header-cover-menu-item": "rounded-[12px]",
  "cn-page-header-icon": "rounded-[12px]",
  "cn-page-header-quiet":
    "text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5 hover:text-foreground/60 dark:hover:text-muted-foreground aria-expanded:bg-muted/67.5 aria-expanded:text-foreground/60 dark:aria-expanded:text-muted-foreground",
  "cn-page-header-remove": "rounded-[12px]",
  "cn-page-link-address": "rounded-[9999px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5",
  "cn-slash-menu-actions-icon": "w-5 h-5",
  "cn-slash-menu-actions-icon-glyph-size": "w-5 h-5",
  "cn-slash-menu-block-row": "w-5 h-5 text-foreground",
  "cn-slash-menu-block-row-description-display": "text-foreground/60 dark:text-muted-foreground inline",
  "cn-slash-menu-block-row-menu-muted": "text-foreground/60 dark:text-muted-foreground",
  "cn-slash-menu-icon": "w-5 h-5",
  "cn-streamdown-reply-streamdown":
    "[&>:not(:last-child)]:mt-0 [&>:not(:last-child)]:mb-2 in-[.cn-message-bubble]:[&>:not(:last-child)]:mb-[var(--editor-block-gap)]",
  "cn-table-controls-add": "rounded-[12px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5 data-dragging:bg-muted/67.5",
  "cn-table-controls-grip":
    "rounded-[12px] border-transparent text-foreground/60 dark:text-muted-foreground shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "cn-table-of-contents-a": "hover:bg-muted/67.5",
  "cn-toolbar-buttons":
    "h-9 min-w-9 rounded-[9999px] in-data-[slot=bubble-menu]:h-7 in-data-[slot=bubble-menu]:min-w-7 in-data-[slot=bubble-menu]:rounded-[6px] text-foreground/68 duration-0 hover:bg-muted/67.5 hover:text-foreground/68 aria-expanded:bg-muted/67.5 aria-expanded:text-foreground/68 data-active:bg-transparent data-active:text-foreground dark:data-active:text-white data-active:hover:bg-muted/67.5 data-popup-open:bg-muted/67.5",
  "cn-toolbar-buttons-icon": "in-data-[slot=bubble-menu]:size-5",
  "code-language-menu":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "code-language-menu-search":
    "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground m-[0.25rem_0.25rem_0] rounded-[6px] bg-[color:color-mix(in_srgb,_--alpha(var(--muted)/79%)_40%,_transparent)] dark:bg-[color:color-mix(in_srgb,_--alpha(var(--muted)/27.5%)_40%,_transparent)]",
  "comment-threads":
    "rounded-[20px] shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "comment-threads-marker": "rounded-[9999px] hover:bg-muted/67.5",
  "editor-menu-content": "editor-menu-scroll-fade-4 editor-menu-scroll-fade-progress",
  "editor-menu-icon": "text-foreground",
  "editor-menu-label": "font-normal text-[length:14px] text-foreground/60 dark:text-muted-foreground leading-5",
  "editor-menu-separator": "mx-[calc(8px_*_-1)] h-0 bg-transparent mt-0 mb-0",
  "editor-menu-shortcut": "tracking-[normal] text-foreground/60 dark:text-muted-foreground",
  "editor-tooltip": "rounded-[6px] px-2 py-1 leading-[1.4] duration-0",
  "editor-tooltip-arrow":
    "hidden [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:bg-popover [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:fill-foreground dark:[&:where(.chatgpt-hint,_.chatgpt-hint_*)]:fill-popover",
  "editor-tooltip-keys":
    "[.chatgpt-hint_&]:[align-items:center] [.chatgpt-hint_&]:h-4.5 [.chatgpt-hint_&]:px-1.5 [.chatgpt-hint_&]:rounded-[8px] [.chatgpt-hint_&]:bg-popover dark:[.chatgpt-hint_&]:bg-foreground/25 [.chatgpt-hint_&]:tracking-[-0.15px] [&:where(.chatgpt-hint,_.chatgpt-hint_*)]:gap-0",
  "emoji-picker-categories": "border-border",
  "emoji-picker-category": "text-foreground/60 dark:text-muted-foreground",
  "emoji-picker-cell": "rounded-[12px] data-highlighted:bg-muted/67.5",
  "emoji-picker-empty": "text-foreground/60 dark:text-muted-foreground",
  "emoji-picker-header": "border-border",
  "emoji-picker-popover":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "emoji-picker-search-clear": "rounded-[12px] text-foreground/60 dark:text-muted-foreground hover:bg-muted/67.5",
  "emoji-picker-search-input": "placeholder:text-foreground/60 dark:placeholder:text-muted-foreground",
  "emoji-picker-section-title": "text-foreground/60 dark:text-muted-foreground",
  "emoji-picker-skin-tone-options":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "find-bar":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "link-dialog":
    "rounded-[20px] shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "link-preview-pending": "bg-muted/67.5",
  "math-editor":
    "rounded-[20px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "math-editor-source": "bg-muted/67.5",
  "media-picker-tab-list": "shadow-none",
  "media-toolbar-bar":
    "border-transparent shadow-[0_4px_16px_--alpha(var(--color-black)/8%),_0_0_1px_--alpha(var(--color-black)/62%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "mention-identifier": "text-foreground/60 dark:text-muted-foreground",
  "message-composer":
    "gap-[0_4px] rounded-[26px] border-transparent bg-popover p-2 shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] focus-within:border-transparent focus-within:shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:bg-neutral-900/95 dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)] dark:focus-within:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "message-composer-attach": "size-9 hover:bg-muted/67.5",
  "message-composer-cancel": "h-9",
  "message-composer-expand": "hover:bg-muted/67.5",
  "message-composer-send": "has-[>svg:only-child]:w-9 disabled:bg-primary dark:disabled:bg-blue-500/74 disabled:text-white",
  "message-composer-stop": "w-9",
  "model-menu-option-description": "text-foreground/60 dark:text-muted-foreground text-[length:13px] leading-4.25",
  "page-header-cover-actions":
    "rounded-[20px] shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "page-header-cover-option": "rounded-[12px]",
  "page-header-font-item": "rounded-[12px] text-foreground/60 dark:text-muted-foreground data-highlighted:bg-muted/67.5",
  "page-header-icon-trigger": "rounded-[12px] hover:bg-muted/67.5 data-popup-open:bg-muted/67.5",
  "page-header-settings-menu": "rounded-[9999px] aria-expanded:bg-muted/67.5 hover:bg-muted/67.5",
  "page-link-address": "text-foreground/60 dark:text-muted-foreground",
  "page-outline-link": "rounded-[12px]",
  "page-outline-nav":
    "rounded-[20px] shadow-[0_0_0_1px_--alpha(var(--color-black)/4%),_0_2px_8px_--alpha(var(--color-black)/4%),_0_4px_80px_8px_--alpha(var(--color-black)/2.5%)] dark:shadow-[inset_0_0_1px_--alpha(var(--color-white)/20%)]",
  "slash-menu-markdown": "text-foreground/60 dark:text-muted-foreground",
  "slash-menu-shortcut": "tracking-[normal] text-foreground/60 dark:text-muted-foreground",
  "table-of-contents": "rounded-[12px]",
  "toolbar-buttons-separator":
    "bg-transparent in-data-[slot=bubble-menu]:mx-1 in-data-[slot=bubble-menu]:h-5 in-data-[slot=bubble-menu]:w-px in-data-[slot=bubble-menu]:self-center in-data-[slot=bubble-menu]:bg-foreground/10",
} satisfies Record<string, string>;
