/**
 * Claude's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "px-2.5",
  "ai-edit-input": "rounded-[8px] px-2.5",
  "ai-edit-reply": "px-2.5",
  "autocomplete-menu":
    "w-[min(26.25rem,var(--available-width))] rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] font-[435] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)] data-[slot=autocomplete-menu]:max-h-[min(var(--available-height),_24rem)]",
  "autocomplete-menu-footer": "border-[light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.1))] py-1.5 px-1.5",
  "autocomplete-menu-preview":
    "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] rounded-[14px] [border-width:0px] [box-shadow:0_0_0_1px_rgb(0_0_0_/_0.08),0_8px_24px_rgb(0_0_0_/_0.12),0_2px_6px_rgb(0_0_0_/_0.08)] dark:[box-shadow:inset_0_0_0_1px_rgb(255_255_255_/_0.04),0_8px_24px_rgb(0_0_0_/_0.32),0_2px_6px_rgb(0_0_0_/_0.2)]",
  "autocomplete-menu-separator": "mx-[calc(6px_*_-1)] bg-[light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.1))]",
  "autocomplete-row-badge": "bg-[color:#2476d6] text-[length:11px] rounded-[4px]",
  "autocomplete-row-shortcut": "text-[length:13px] tracking-[normal]",
  "block-menu-footer": "text-[length:13px]",
  "block-menu-search": "rounded-[6px]",
  "cn-autocomplete-menu-close-item-kbd": "text-[length:13px]",
  "cn-autocomplete-menu-group": "font-[435] text-[length:13px] leading-4.25 p-1",
  "cn-autocomplete-menu-list": "py-1.5 px-1.5 editor-menu-scroll-fade-7 editor-menu-scroll-fade-ease",
  "cn-autocomplete-menu-status": "my-1.5 mx-1.5 px-2.5",
  "cn-autocomplete-row-menu-row": "size-5 text-current",
  "cn-autocomplete-row-menu-row-detail-size": "hidden",
  "cn-autocomplete-row-menu-skeleton": "h-[calc(28px+6px)] px-2.5 gap-2",
  "cn-autocomplete-row-menu-skeleton-icon-size": "w-5",
  "cn-block-handle":
    "rounded-[8px] hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-block-menu-section": "font-[435] text-[length:13px] p-1",
  "cn-block-menu-sections-footer": "font-[435]",
  "cn-code-language-menu-empty": "px-[calc(6px_+_--spacing(2))]",
  "cn-code-language-menu-list": "py-1.5 px-1.5",
  "cn-date-picker-control": "hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] hover:text-current",
  "cn-date-picker-editor-popover-content":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-date-picker-field": "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "cn-date-picker-item": "data-highlighted:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] data-highlighted:text-current",
  "cn-date-picker-options": "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "cn-date-picker-popup":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-editor-calendar-cell": "hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] hover:text-current",
  "cn-editor-calendar-range-end": "bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-editor-calendar-range-middle": "bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-editor-calendar-range-start": "bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-item":
    "rounded-[8px] px-2.5 data-highlighted:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] data-highlighted:text-current data-popup-open:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] data-popup-open:text-current data-highlighted:focus-visible:bg-[color:#2476d6] data-highlighted:focus-visible:text-[color:#fff] data-highlighted:data-focus-visible:bg-[color:#2476d6] data-highlighted:data-focus-visible:text-[color:#fff] [:where([data-keys])_&]:data-highlighted:bg-[color:#2476d6] [:where([data-keys])_&]:data-highlighted:text-[color:#fff] data-highlighted:focus-visible:[box-shadow:inset_0_0_0_1px_light-dark(transparent,light-dark(#1757ac,#6aabf1))] data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_light-dark(transparent,light-dark(#1757ac,#6aabf1))] [:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_light-dark(transparent,light-dark(#1757ac,#6aabf1))] [:where([data-arrowed])_&]:data-highlighted:[box-shadow:inset_0_0_0_1px_light-dark(transparent,light-dark(#1757ac,#6aabf1))]",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(6px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(6px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(6px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(6px+0px)]",
  "cn-editor-menu-surface":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] py-1.5 px-1.5 font-[435] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-editor-tooltip-kbd":
    "[&:where(.claude-tip,_.claude-tip_*)]:h-auto [&:where(.claude-tip,_.claude-tip_*)]:min-w-auto [&:where(.claude-tip,_.claude-tip_*)]:px-0 [&:where(.claude-tip,_.claude-tip_*)]:text-[color:rgb(255_255_255_/_0.57)]",
  "cn-editor-tooltip-popup":
    "[&:where(.claude-tip,_.claude-tip_*)]:gap-2 [&:where(.claude-tip,_.claude-tip_*)]:rounded-[6px] [&:where(.claude-tip,_.claude-tip_*)]:bg-[color:#0b0b0b] [&:where(.claude-tip,_.claude-tip_*)]:px-2 [&:where(.claude-tip,_.claude-tip_*)]:py-0.75 [&:where(.claude-tip,_.claude-tip_*)]:text-[color:#fff] [&:where(.claude-tip,_.claude-tip_*)]:text-[length:13px] [&:where(.claude-tip,_.claude-tip_*)]:leading-4.5 [&:where(.claude-tip,_.claude-tip_*)]:[box-shadow:0_1px_2px_rgb(11_11_11_/_0.06),0_2px_8px_rgb(11_11_11_/_0.08)]",
  "cn-editor-tooltip-popup-padding-x": "[&:where(.claude-tip,_.claude-tip_*)]:[&:has([data-slot=kbd])]:pr-2",
  "cn-editor-tooltip-popup-tooltip-foreground": "[&:where(.claude-tip,_.claude-tip_*)]:[&_b]:text-[color:#fff]",
  "cn-editor-tooltip-popup-tooltip-offset": "data-[side=top]:mb-1 data-[side=bottom]:mt-1 data-[side=left]:me-1 data-[side=right]:ms-1",
  "cn-emoji-picker-icon": "rounded-[8px] hover:bg-[#2476d6] focus-visible:bg-[#2476d6] aria-pressed:bg-[#2476d6]",
  "cn-find-bar-field": "rounded-[8px] border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "cn-find-bar-icon":
    "rounded-[8px] text-muted-foreground hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] hover:text-muted-foreground dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-find-bar-root": "py-1.5 px-1.5",
  "cn-find-bar-text":
    "rounded-[8px] text-muted-foreground hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] hover:text-muted-foreground dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-find-bar-toggle":
    "rounded-[8px] hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] data-active:bg-[#2476d6] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] data-pressed:text-[color:light-dark(rgb(0_0_0_/_0.9),_#fff)] data-pressed:hover:text-[color:light-dark(rgb(0_0_0_/_0.9),_#fff)]",
  "cn-formatting-toolbar-root":
    "rounded-[14px] border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[var(--shadow-lg,_0_10px_15px_-3px_rgb(0_0_0_/_0.1),_0_4px_6px_-4px_rgb(0_0_0_/_0.1))] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-image-controls-checkbox": "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "cn-link-dialog": "rounded-[8px]",
  "cn-link-dialog-close": "rounded-[8px] hover:bg-[#2476d6] dark:hover:bg-[#2476d6]",
  "cn-link-dialog-field": "rounded-[8px]",
  "cn-link-popover":
    "rounded-[8px] duration-0 hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-link-popover-field": "rounded-[4px]",
  "cn-link-popover-open": "rounded-[8px] text-[color:light-dark(#1757ac,_#6aabf1)]",
  "cn-link-preview-popup-preview-radius":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-media-controls":
    "rounded-[8px] hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-media-controls-button-radius":
    "rounded-[8px] border-[color:light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] dark:border-[color:light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-media-controls-field":
    "rounded-[8px] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_light-dark(rgb(0_0_0_/_0.08),rgb(255_255_255_/_0.04))] bg-[color:#2476d6] dark:bg-[color:#2476d6]",
  "cn-media-controls-primary": "rounded-[8px]",
  "cn-media-controls-surface":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-media-controls-tab": "rounded-[8px] hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-mention-menu-row-icon-size": "size-5",
  "cn-message-composer-attachments-attachment":
    "[&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:bg-[color:light-dark(rgb(0_0_0_/_0.04),_rgb(255_255_255_/_0.06))]",
  "cn-message-composer-attachments-attachment-remove":
    "[&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:bg-[color:light-dark(#fff,_#262626)] [&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:text-[color:light-dark(rgb(0_0_0_/_0.9),_rgb(255_255_255_/_0.93))]",
  "cn-message-composer-buttons-quiet":
    "hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-message-composer-buttons-send": "h-7 min-w-7 rounded-[8px] bg-[#c6613f] text-[#fff] hover:bg-[color:#c6613f]",
  "cn-message-composer-content":
    "max-h-[calc(max(--spacing(7),_min(--spacing(96),_68vh_-_--spacing(56),_100vh_-_--spacing(102)))_+_--spacing(4))] group-data-docked/composer:max-h-[calc(max(--spacing(7),_min(--spacing(96),_68vh_-_--spacing(56),_100vh_-_--spacing(102)))_+_--spacing(4))] px-2",
  "cn-message-composer-root": "duration-200 [&:where(.style-claude_.cn-claude-box,_.style-claude_.cn-claude-box_*)]:gap-0",
  "cn-message-root": "max-w-[85%] rounded-[12px] bg-[color:light-dark(hsl(0_0%_4.3%_/_0.05),_hsl(0_0%_100%_/_0.05))] px-4 py-3",
  "cn-page-header":
    "rounded-[8px] hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-page-header-cover": "rounded-[8px]",
  "cn-page-header-cover-menu-item": "rounded-[8px]",
  "cn-page-header-icon": "rounded-[8px]",
  "cn-page-header-quiet":
    "hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] aria-expanded:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "cn-page-header-remove": "rounded-[8px]",
  "cn-page-link-address":
    "rounded-[8px] hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "cn-slash-menu-block-row": "w-5 h-5",
  "cn-table-controls-add": "rounded-[8px] hover:bg-[#2476d6] data-dragging:bg-[#2476d6]",
  "cn-table-controls-grip":
    "rounded-[8px] border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "cn-table-of-contents-a": "hover:bg-[#2476d6]",
  "cn-toolbar-buttons":
    "rounded-[8px] text-muted-foreground duration-0 hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] hover:text-muted-foreground dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] aria-expanded:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] aria-expanded:text-muted-foreground data-active:bg-transparent data-active:text-[light-dark(rgb(0_0_0_/_0.9),_#fff)] data-active:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] data-popup-open:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "code-language-menu":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] font-[435] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "code-language-menu-item": "leading-5",
  "code-language-menu-search": "m-[0.25rem_0.25rem_0] rounded-[6px] bg-[color:color-mix(in_srgb,_light-dark(#f0f0f0,_#2a2a2a)_40%,_transparent)]",
  "comment-threads":
    "rounded-[14px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "comment-threads-marker": "rounded-[8px] hover:bg-[#2476d6]",
  "editor-menu-content": "editor-menu-scroll-fade-7 editor-menu-scroll-fade-ease",
  "editor-menu-icon": "size-5 text-current",
  "editor-menu-label": "px-2.5 font-[435] text-[length:13px] leading-4.25",
  "editor-menu-separator": "mx-[calc(6px_*_-1)] bg-[light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.1))]",
  "editor-menu-shortcut": "text-[length:13px] tracking-[normal]",
  "editor-tooltip": "rounded-[6px] px-2 py-1 leading-[1.4] duration-0",
  "editor-tooltip-arrow": "hidden [&:where(.claude-tip,_.claude-tip_*)]:bg-[color:#0b0b0b] [&:where(.claude-tip,_.claude-tip_*)]:fill-[color:#0b0b0b]",
  "editor-tooltip-keys": "[.claude-tip_&]:text-[length:12px]",
  "emoji-picker-categories": "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "emoji-picker-cell": "rounded-[8px] data-highlighted:bg-[#2476d6]",
  "emoji-picker-header": "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
  "emoji-picker-popover":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "emoji-picker-search-clear": "rounded-[8px] hover:bg-[#2476d6]",
  "emoji-picker-skin-tone-options":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "find-bar":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "link-dialog":
    "rounded-[14px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "link-preview-pending": "bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "math-editor":
    "rounded-[14px] border-0 border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "math-editor-source": "bg-[color:#2476d6]",
  "media-picker-tab-list": "[box-shadow:inset_0_-1px_0_light-dark(rgb(0_0_0_/_0.08),rgb(255_255_255_/_0.04))]",
  "media-toolbar-bar":
    "border-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))] shadow-[var(--shadow-lg,_0_10px_15px_-3px_rgb(0_0_0_/_0.1),_0_4px_6px_-4px_rgb(0_0_0_/_0.1))] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "mention-menu": "max-h-[min(var(--available-height),_24rem)]",
  "message-composer":
    "gap-1.5 rounded-[14px] border-transparent bg-popover p-2 shadow-[0_4px_20px_rgb(0_0_0_/_0.035),_0_0_0_1px_rgb(0_0_0_/_0.12)] focus-within:border-transparent focus-within:shadow-[0_4px_20px_rgb(0_0_0_/_0.075),_0_0_0_1px_rgb(0_0_0_/_0.12)] dark:shadow-[0_4px_20px_rgb(0_0_0_/_0.035),_inset_0_0_0_1px_rgb(255_255_255_/_0.08)] dark:focus-within:shadow-[0_4px_20px_rgb(0_0_0_/_0.075),_inset_0_0_0_1px_rgb(255_255_255_/_0.08)]",
  "message-composer-attach":
    "size-7 rounded-[8px] hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "message-composer-cancel": "h-7 rounded-[8px]",
  "message-composer-expand":
    "hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))] dark:hover:bg-[light-dark(rgb(0_0_0_/_0.075),_rgb(255_255_255_/_0.075))]",
  "message-composer-send":
    "has-[>svg:only-child]:w-7 disabled:bg-transparent disabled:text-[color:light-dark(rgb(0_0_0_/_0.467),_rgb(255_255_255_/_0.4))] disabled:hidden [&:where(.style-claude_.cn-claude-box,_.style-claude_.cn-claude-box_*)]:disabled:inline-flex",
  "message-composer-stop": "w-7",
  "model-menu-option-description": "text-[length:13px] leading-4.25",
  "page-header-cover-actions":
    "rounded-[14px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "page-header-cover-option": "rounded-[8px]",
  "page-header-font-item": "rounded-[8px] data-highlighted:bg-[#2476d6]",
  "page-header-icon-trigger":
    "rounded-[8px] hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] data-popup-open:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "page-header-settings-menu":
    "rounded-[8px] hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))] aria-expanded:bg-[color:light-dark(rgb(0_0_0_/_0.1),_rgb(255_255_255_/_0.15))]",
  "page-outline-line": "bg-[light-dark(rgb(0_0_0_/_0.537),_rgb(255_255_255_/_0.455))]",
  "page-outline-link": "rounded-[8px]",
  "page-outline-nav":
    "rounded-[14px] shadow-[0_0_0_1px_rgb(0_0_0_/_0.08),_0_8px_24px_rgb(0_0_0_/_0.12),_0_2px_6px_rgb(0_0_0_/_0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.04),_0_8px_24px_rgb(0_0_0_/_0.32),_0_2px_6px_rgb(0_0_0_/_0.2)]",
  "slash-menu-markdown": "text-[length:13px]",
  "slash-menu-shortcut": "text-[length:13px] tracking-[normal]",
  "table-of-contents": "rounded-[8px]",
  "toolbar-buttons-separator": "bg-[light-dark(rgb(0_0_0_/_0.08),_rgb(255_255_255_/_0.04))]",
} satisfies Record<string, string>;
