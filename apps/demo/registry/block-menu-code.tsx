"use client";

import { Menu } from "@base-ui/react/menu";
import { codeLanguages, setCodeCaption, setCodeLanguage, setCodeWrap } from "@editor-components/code-block";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import { useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { codeOf, type useBlockInfo, useBlockMenu } from "@/components/ui/block-menu-state";
import { rememberCodeLanguage } from "@/components/ui/code-language-menu";
import {
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useMenuFilter,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";
import { blockMenuList, blockMenuSurface, MenuSearch, rowIcon, useRun } from "./block-menu-parts";

/** A code block's rows: Caption, Copy code, Wrap code and Language ▸. */
export function CodeBlockItems({ block, info }: { block: BlockRange; info: ReturnType<typeof useBlockInfo> }) {
  const { submenuProps, focusAfter } = useBlockMenu();
  const view = useEditorView();
  const figures = useEditorState((state) => !!state.schema.nodes.code_figure);
  const run = useRun();
  return (
    <>
      {figures && (
        <EditorMenuItem
          icon={<EditorIcons.caption className={rowIcon} />}
          shortcut="⌘⌥M"
          onClick={() => {
            // A new caption takes the cursor, so the text takes focus back.
            if (!info.captioned) focusAfter.current = () => view?.dom ?? null;
            run(setCodeCaption(info.captioned ? null : "", block.from));
          }}
        >
          Caption
        </EditorMenuItem>
      )}
      <EditorMenuItem
        icon={<EditorIcons.copy className={rowIcon} />}
        onClick={() => navigator.clipboard?.writeText(codeOf(view?.state.doc.nodeAt(block.from))?.textContent ?? "").catch(() => {})}
      >
        Copy code
      </EditorMenuItem>
      <EditorMenuCheckboxItem
        indicator="switch"
        icon={<EditorIcons.wrap className={rowIcon} />}
        checked={info.wrap}
        onCheckedChange={(wrap: boolean) => run(setCodeWrap(wrap, block.from))}
      >
        Wrap code
      </EditorMenuCheckboxItem>
      <LanguageSubmenu block={block} language={info.language} run={run} submenuProps={submenuProps} />
    </>
  );
}

/** Language ▸: the languages, filtered as you type, the block's checked. */
function LanguageSubmenu({
  block,
  language,
  run,
  submenuProps,
}: {
  block: BlockRange;
  language: string;
  run: (command: Command) => void;
  submenuProps?: object | undefined;
}) {
  const filter = useMenuFilter();
  return (
    <Menu.FilterProvider {...filter.provider}>
      <EditorSubmenu {...filter.root}>
        <EditorSubmenuTrigger icon={<EditorIcons.language className={rowIcon} />}>Language</EditorSubmenuTrigger>
        <EditorMenuContent side="right" align="start" data-menu="language" className={cn(blockMenuSurface, "max-h-80")} {...filter.popup} {...submenuProps}>
          <MenuSearch placeholder="Search for a language…" />
          <Menu.List aria-label="Language" className={blockMenuList}>
            <EditorMenuRadioGroup
              value={language}
              onValueChange={(id: string) => {
                rememberCodeLanguage(id);
                run(setCodeLanguage(id, block.from));
              }}
            >
              {codeLanguages.map((l) => (
                <EditorMenuRadioItem key={l.id} value={l.id} closeOnClick>
                  {l.label}
                </EditorMenuRadioItem>
              ))}
            </EditorMenuRadioGroup>
          </Menu.List>
        </EditorMenuContent>
      </EditorSubmenu>
    </Menu.FilterProvider>
  );
}
