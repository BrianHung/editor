/**
 * Claude's style: each registry part's hook (its `data-slot`, or a `cn-*` class) and the
 * classes the look gives it, merged into the part's own (scripts/registry-style.mjs).
 */
export default {
  "ai-edit-error": "px-2.5",
  "ai-edit-input": "rounded-[8px] px-2.5",
  "ai-edit-reply": "px-2.5",
  "autocomplete-label": "[&_mark]:font-semibold",
  "autocomplete-menu":
    "w-[min(26.25rem,var(--available-width))] rounded-[14px] border-0 border-muted-foreground/10 font-[435] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)] data-[slot=autocomplete-menu]:max-h-[min(var(--available-height),_24rem)]",
  "autocomplete-menu-footer": "border-border/83.5 py-1.5 px-1.5",
  "autocomplete-menu-preview":
    "border-muted-foreground/10 rounded-[14px] [border-width:0px] [box-shadow:0_0_0_1px_--alpha(var(--color-black)/8%),0_8px_24px_--alpha(var(--color-black)/12%),0_2px_6px_--alpha(var(--color-black)/8%)] dark:[box-shadow:inset_0_0_0_1px_--alpha(var(--color-white)/4%),0_8px_24px_--alpha(var(--color-black)/32%),0_2px_6px_--alpha(var(--color-black)/20%)]",
  "autocomplete-menu-separator": "mx-[calc(6px_*_-1)] bg-border/83.5",
  "autocomplete-row-badge": "bg-primary text-[length:11px] rounded-[4px]",
  "autocomplete-row-match": "font-semibold",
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
  "cn-block-handle": "rounded-[8px] hover:bg-border/62.5 data-popup-open:bg-border/62.5",
  "cn-block-menu-section": "font-[435] text-[length:13px] p-1",
  "cn-block-menu-sections-footer": "font-[435]",
  "cn-code-language-menu-empty": "px-[calc(6px_+_--spacing(2))]",
  "cn-code-language-menu-list": "py-1.5 px-1.5",
  "cn-date-picker-control": "hover:bg-foreground/13.5 hover:text-current",
  "cn-date-picker-editor-popover-content":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-date-picker-field": "border-muted-foreground/10",
  "cn-date-picker-item": "data-highlighted:bg-black/10 dark:data-highlighted:bg-white/15 data-highlighted:text-current",
  "cn-date-picker-options": "border-muted-foreground/10",
  "cn-date-picker-popup":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-editor-calendar-cell": "hover:bg-foreground/13.5 hover:text-current",
  "cn-editor-calendar-range-end": "bg-foreground/13.5",
  "cn-editor-calendar-range-middle": "bg-foreground/13.5",
  "cn-editor-calendar-range-start": "bg-foreground/13.5",
  "cn-editor-menu-enter": "duration-0",
  "cn-editor-menu-highlighted-muted":
    "group-focus-visible/item:text-white group-data-focus-visible/item:text-white in-data-keys:group-data-highlighted/item:text-white",
  "cn-editor-menu-item":
    "rounded-[8px] px-2.5 data-highlighted:bg-black/10 dark:data-highlighted:bg-white/15 data-highlighted:text-current data-popup-open:bg-foreground/13.5 data-popup-open:text-current data-highlighted:focus-visible:bg-primary data-highlighted:focus-visible:text-white data-highlighted:data-focus-visible:bg-primary data-highlighted:data-focus-visible:text-white [:where([data-keys])_&]:data-highlighted:bg-primary [:where([data-keys])_&]:data-highlighted:text-white data-highlighted:focus-visible:[box-shadow:inset_0_0_0_1px_transparent] dark:data-highlighted:focus-visible:[box-shadow:inset_0_0_0_1px_var(--ring)] data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_transparent] dark:data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_var(--ring)] [:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_transparent] dark:[:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:inset_0_0_0_1px_var(--ring)] [:where([data-arrowed])_&]:data-highlighted:[box-shadow:inset_0_0_0_1px_transparent] dark:[:where([data-arrowed])_&]:data-highlighted:[box-shadow:inset_0_0_0_1px_var(--ring)]",
  "cn-editor-menu-submenu-align":
    "data-[side=left]:data-[align=start]:-mt-[calc(6px+0px)] data-[side=right]:data-[align=start]:-mt-[calc(6px+0px)] data-[side=left]:data-[align=end]:-mb-[calc(6px+0px)] data-[side=right]:data-[align=end]:-mb-[calc(6px+0px)]",
  "cn-editor-menu-surface":
    "rounded-[14px] border-0 border-muted-foreground/10 py-1.5 px-1.5 font-[435] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-editor-tooltip-kbd":
    "[&:where(.claude-tip,_.claude-tip_*)]:h-auto [&:where(.claude-tip,_.claude-tip_*)]:min-w-auto [&:where(.claude-tip,_.claude-tip_*)]:px-0 [&:where(.claude-tip,_.claude-tip_*)]:text-popover dark:[&:where(.claude-tip,_.claude-tip_*)]:text-muted-foreground",
  "cn-editor-tooltip-popup":
    "[&:where(.claude-tip,_.claude-tip_*)]:gap-2 [&:where(.claude-tip,_.claude-tip_*)]:rounded-[6px] [&:where(.claude-tip,_.claude-tip_*)]:bg-neutral-950/99.5 [&:where(.claude-tip,_.claude-tip_*)]:px-2 [&:where(.claude-tip,_.claude-tip_*)]:py-0.75 [&:where(.claude-tip,_.claude-tip_*)]:text-white [&:where(.claude-tip,_.claude-tip_*)]:text-[length:13px] [&:where(.claude-tip,_.claude-tip_*)]:leading-4.5 [&:where(.claude-tip,_.claude-tip_*)]:[box-shadow:0_1px_2px_--alpha(var(--color-neutral-950)/6%),0_2px_8px_--alpha(var(--color-neutral-950)/8%)]",
  "cn-editor-tooltip-popup-padding-x": "[&:where(.claude-tip,_.claude-tip_*)]:[&:has([data-slot=kbd])]:pe-2",
  "cn-editor-tooltip-popup-tooltip-foreground": "[&:where(.claude-tip,_.claude-tip_*)]:[&_b]:text-white",
  "cn-editor-tooltip-popup-tooltip-offset": "data-[side=top]:mb-1 data-[side=bottom]:mt-1 data-[side=left]:me-1 data-[side=right]:ms-1",
  "cn-emoji-picker-icon": "rounded-[8px] hover:bg-primary focus-visible:bg-primary aria-pressed:bg-primary",
  "cn-find-bar-field": "rounded-[8px] border-muted-foreground/10",
  "cn-find-bar-icon": "rounded-[8px] text-muted-foreground hover:bg-border/62.5 hover:text-muted-foreground",
  "cn-find-bar-root": "py-1.5 px-1.5",
  "cn-find-bar-text": "rounded-[8px] text-muted-foreground hover:bg-border/62.5 hover:text-muted-foreground",
  "cn-find-bar-toggle":
    "rounded-[8px] hover:bg-border/62.5 data-active:bg-primary data-popup-open:bg-border/62.5 data-pressed:text-foreground dark:data-pressed:text-white data-pressed:hover:text-foreground dark:data-pressed:hover:text-white",
  "cn-formatting-toolbar-root":
    "rounded-[14px] border-muted-foreground/10 shadow-[var(--shadow-lg,_0_10px_15px_-3px_--alpha(var(--color-black)/10%),_0_4px_6px_-4px_--alpha(var(--color-black)/10%))] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-image-controls-checkbox": "border-muted-foreground/10",
  "cn-link-dialog": "rounded-[8px]",
  "cn-link-dialog-close": "rounded-[8px] hover:bg-primary",
  "cn-link-dialog-field": "rounded-[8px]",
  "cn-link-popover": "rounded-[8px] duration-0 hover:bg-border/62.5",
  "cn-link-popover-editor-popover-content-menu-radius":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-link-popover-field": "rounded-[4px]",
  "cn-link-popover-open": "rounded-[8px] text-ring",
  "cn-link-preview-popup-preview-radius":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-media-controls": "rounded-[8px] hover:bg-border/62.5 aria-expanded:bg-border/62.5 data-popup-open:bg-border/62.5",
  "cn-media-controls-button-radius": "rounded-[8px] border-muted-foreground/10 hover:bg-foreground/13.5",
  "cn-media-controls-field":
    "rounded-[8px] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--color-black)/8%)] dark:[&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_--alpha(var(--color-white)/4%)] bg-primary",
  "cn-media-controls-primary": "rounded-[8px]",
  "cn-media-controls-surface":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-media-controls-tab": "rounded-[8px] hover:bg-foreground/13.5",
  "cn-mention-menu-row": "group-data-highlighted/item:text-white",
  "cn-mention-menu-row-icon-size": "size-5",
  "cn-message-composer-attachments-attachment": "[&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:bg-muted/80",
  "cn-message-composer-attachments-attachment-remove":
    "[&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:bg-popover dark:[&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:bg-black/21 [&:where(.style-claude_.cn-claude-pasted,_.style-claude_.cn-claude-pasted_*)]:text-foreground",
  "cn-message-composer-buttons-quiet": "hover:bg-border/62.5",
  "cn-message-composer-buttons-send":
    "h-7 min-w-7 rounded-[8px] bg-orange-800/72.5 dark:bg-orange-500/75 text-white hover:bg-orange-800/72.5 dark:hover:bg-orange-500/75",
  "cn-message-composer-content":
    "max-h-[calc(max(--spacing(7),_min(--spacing(96),_68vh_-_--spacing(56),_100vh_-_--spacing(102)))_+_--spacing(4))] group-data-docked/composer:max-h-[calc(max(--spacing(7),_min(--spacing(96),_68vh_-_--spacing(56),_100vh_-_--spacing(102)))_+_--spacing(4))] px-2 group-data-docked/composer:max-h-[max(1.75rem,min(24rem,7lh+1.75rem,40svh))] [--list-gap:0px] [--list-indent:--spacing(8)] [--quote-border-width:4px] [--quote-border-color:--alpha(var(--border)/83.5%)] [--quote-indent:--spacing(4)] [--quote-color:--alpha(var(--foreground)/62.5%)] [--code-block-radius:6px] [--code-block-background:var(--editor-code-theme-background)] [--code-block-foreground:var(--editor-code-theme-foreground)] [--code-block-padding:--spacing(2)] [--code-block-font-size:14px] [--code-block-margin:--spacing(4)] [--code-block-margin-end:--spacing(-1.5)] [--code-header-pointer-events:none] [--code-header-white-space:normal] [--code-header-user-select:none] [--code-radius:4px] [--code-padding-x:--spacing(1)] [--code-padding-y:1px] [--code-font-size:13.5px]",
  "cn-message-composer-root": "duration-200 [&:where(.style-claude_.cn-claude-box,_.style-claude_.cn-claude-box_*)]:gap-0",
  "cn-message-content":
    "not-in-[.cn-message-bubble]:[&>*+*]:mt-[11.25px] not-in-[.cn-message-bubble]:font-[380] not-in-[.cn-message-bubble]:tracking-[-0.02em] not-in-[.cn-message-bubble]:[font-family:'Noto_Serif','Noto_Serif_Fallback',Georgia,serif]",
  "cn-message-root": "max-w-[85%] rounded-[12px] bg-border/41 px-4 py-3",
  "cn-page-header": "rounded-[8px] hover:bg-foreground/13.5",
  "cn-page-header-cover": "rounded-[8px]",
  "cn-page-header-cover-menu-item": "rounded-[8px]",
  "cn-page-header-icon": "rounded-[8px]",
  "cn-page-header-quiet": "hover:bg-foreground/13.5 aria-expanded:bg-foreground/13.5",
  "cn-page-header-remove": "rounded-[8px]",
  "cn-page-link-address": "rounded-[8px] hover:bg-border/62.5",
  "cn-slash-menu-block-row": "w-5 h-5",
  "cn-streamdown-reply-streamdown":
    "[&>:not(:last-child)]:mt-0 [&>:not(:last-child)]:mb-[11.25px] in-[.cn-message-bubble]:[&>:not(:last-child)]:mb-[var(--editor-block-gap)]",
  "cn-table-controls-add": "rounded-[8px] hover:bg-primary data-dragging:bg-primary",
  "cn-table-controls-grip":
    "rounded-[8px] border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "cn-table-of-contents-a": "hover:bg-primary",
  "cn-toolbar-buttons":
    "rounded-[8px] text-muted-foreground duration-0 hover:bg-border/62.5 hover:text-muted-foreground aria-expanded:bg-border/62.5 aria-expanded:text-muted-foreground data-active:bg-transparent data-active:text-foreground dark:data-active:text-white data-active:hover:bg-border/62.5 data-popup-open:bg-border/62.5",
  "code-language-menu":
    "rounded-[14px] border-0 border-muted-foreground/10 font-[435] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "code-language-menu-item": "leading-5",
  "code-language-menu-search":
    "m-[0.25rem_0.25rem_0] rounded-[6px] bg-[color:color-mix(in_srgb,_--alpha(var(--border)/49%)_40%,_transparent)] dark:bg-[color:color-mix(in_srgb,_--alpha(var(--color-black)/12.5%)_40%,_transparent)]",
  "comment-threads":
    "rounded-[14px] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "comment-threads-marker": "rounded-[8px] hover:bg-primary",
  "editor-menu-content": "editor-menu-scroll-fade-7 editor-menu-scroll-fade-ease",
  "editor-menu-icon": "size-5 text-current",
  "editor-menu-label": "px-2.5 font-[435] text-[length:13px] leading-4.25",
  "editor-menu-separator": "mx-[calc(6px_*_-1)] bg-border/83.5",
  "editor-menu-shortcut": "text-[length:13px] tracking-[normal]",
  "editor-tooltip": "rounded-[6px] px-2 py-1 leading-[1.4] duration-0",
  "editor-tooltip-arrow": "hidden [&:where(.claude-tip,_.claude-tip_*)]:bg-neutral-950/99.5 [&:where(.claude-tip,_.claude-tip_*)]:fill-neutral-950/99.5",
  "editor-tooltip-keys": "[.claude-tip_&]:text-[length:12px]",
  "emoji-picker-categories": "border-muted-foreground/10",
  "emoji-picker-cell": "rounded-[8px] data-highlighted:bg-primary",
  "emoji-picker-header": "border-muted-foreground/10",
  "emoji-picker-popover":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "emoji-picker-search-clear": "rounded-[8px] hover:bg-primary",
  "emoji-picker-skin-tone-options":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "find-bar":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "link-dialog":
    "rounded-[14px] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "link-preview-pending": "bg-foreground/13.5",
  "math-editor":
    "rounded-[14px] border-0 border-muted-foreground/10 shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "math-editor-source": "bg-primary",
  "media-picker-tab-list": "[box-shadow:inset_0_-1px_0_--alpha(var(--color-black)/8%)] dark:[box-shadow:inset_0_-1px_0_--alpha(var(--color-white)/4%)]",
  "media-toolbar-bar":
    "border-muted-foreground/10 shadow-[var(--shadow-lg,_0_10px_15px_-3px_--alpha(var(--color-black)/10%),_0_4px_6px_-4px_--alpha(var(--color-black)/10%))] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "mention-menu": "max-h-[min(var(--available-height),_24rem)]",
  "message-composer":
    "gap-1.5 rounded-[14px] border-transparent bg-popover p-2 shadow-[0_4px_20px_--alpha(var(--color-black)/3.5%),_0_0_0_1px_--alpha(var(--color-black)/12%)] focus-within:border-transparent focus-within:shadow-[0_4px_20px_--alpha(var(--color-black)/7.5%),_0_0_0_1px_--alpha(var(--color-black)/12%)] dark:shadow-[0_4px_20px_--alpha(var(--color-black)/3.5%),_inset_0_0_0_1px_--alpha(var(--color-white)/8%)] dark:focus-within:shadow-[0_4px_20px_--alpha(var(--color-black)/7.5%),_inset_0_0_0_1px_--alpha(var(--color-white)/8%)]",
  "message-composer-attach": "size-7 rounded-[8px] hover:bg-border/62.5",
  "message-composer-cancel": "h-7 rounded-[8px]",
  "message-composer-expand": "hover:bg-border/62.5",
  "message-composer-send":
    "has-[>svg:only-child]:w-7 disabled:bg-transparent disabled:text-muted-foreground/74.5 disabled:hidden [&:where(.style-claude_.cn-claude-box,_.style-claude_.cn-claude-box_*)]:disabled:inline-flex",
  "message-composer-stop": "w-7",
  "model-menu-option-description": "text-[length:13px] leading-4.25",
  "page-header-cover-actions":
    "rounded-[14px] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "page-header-cover-option": "rounded-[8px]",
  "page-header-font-item": "rounded-[8px] data-highlighted:bg-primary",
  "page-header-icon-trigger": "rounded-[8px] hover:bg-foreground/13.5 data-popup-open:bg-foreground/13.5",
  "page-header-settings-menu": "rounded-[8px] hover:bg-foreground/13.5 aria-expanded:bg-foreground/13.5",
  "page-outline-line": "bg-muted-foreground/85.5",
  "page-outline-link": "rounded-[8px]",
  "page-outline-nav":
    "rounded-[14px] shadow-[0_0_0_1px_--alpha(var(--color-black)/8%),_0_8px_24px_--alpha(var(--color-black)/12%),_0_2px_6px_--alpha(var(--color-black)/8%)] dark:shadow-[inset_0_0_0_1px_--alpha(var(--color-white)/4%),_0_8px_24px_--alpha(var(--color-black)/32%),_0_2px_6px_--alpha(var(--color-black)/20%)]",
  "slash-menu-markdown": "text-[length:13px]",
  "slash-menu-shortcut": "text-[length:13px] tracking-[normal]",
  "table-of-contents": "rounded-[8px]",
  "toolbar-buttons-separator": "bg-muted-foreground/10",
} satisfies Record<string, string>;
