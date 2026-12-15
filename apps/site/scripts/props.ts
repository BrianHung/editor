// Writes src/docs/props.ts, the docs' props and options tables, from the TypeScript types the registry
// and the packages export: each member's name, its type as written, its default (`@default`, or a
// closing "Default …." sentence) and its doc comment. A member without a doc comment fails the run.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/**
 * Each table: the module, and the type it documents, written with `$` for the module (`$.PageOptions`,
 * or `Props<typeof $.FindBar>` for a component's inline props); `rest` names whose element props it
 * passes on, `omit` what another table documents, and `returned` marks what a hook returns (every member is there).
 */
type Spec = { from: string; type: string; omit?: string[]; rest?: string; returned?: boolean };

const TABLES: Record<string, Spec> = {
  pageEditorProps: { from: "@/components/page-editor", type: "$.PageEditorProps" },
  pageEditorRootProps: { from: "@/components/page-editor", type: "$.PageEditorRootProps" },
  pageEditorControlsProps: { from: "@/components/page-editor", type: "$.PageEditorControlsProps" },
  definePageOptions: { from: "@/components/page-editor", type: "$.PageOptions" },
  messageComposerProps: { from: "@/components/message-composer", type: "$.MessageComposerProps", rest: "`Composer.Root`'s" },
  messageOptions: { from: "@/components/message-composer", type: "$.MessageOptions" },
  commentComposerProps: { from: "@/components/comment-composer", type: "$.CommentComposerProps", rest: "`MessageComposer`'s" },
  messageProps: { from: "@/components/message", type: "$.MessageProps", rest: "`Message.Root`'s" },
  messageRootProps: { from: "@editor-components/message/react", type: "$.Message.RootProps", rest: "a `div`'s" },
  slashMenuProps: { from: "@/components/ui/slash-menu", type: "Props<typeof $.SlashMenu>" },
  blockType: { from: "@editor-components/extensions/block-types", type: "$.BlockType" },
  mentionMenuProps: { from: "@/components/ui/mention-menu", type: "$.MentionMenuProps" },
  mentionSection: { from: "@/components/ui/mention-menu", type: "$.MentionSection" },
  mentionable: { from: "@/components/ui/mention-menu", type: "$.Mentionable" },
  person: { from: "@/components/ui/mention-menu", type: "$.Person" },
  formattingToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "Props<typeof $.FormattingToolbar>" },
  bubbleToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "$.BubbleToolbarProps" },
  blockHandleProps: { from: "@/components/ui/block-handle", type: "$.BlockHandleProps" },
  linkPopoverProps: { from: "@/components/ui/link-popover", type: "$.LinkPopoverProps" },
  linkPreviewProps: { from: "@/components/ui/link-preview", type: "$.LinkPreviewProps" },
  pagePreviewProps: { from: "@/components/ui/page-preview", type: "$.PagePreviewProps" },
  findBarProps: { from: "@/components/ui/find-bar", type: "Props<typeof $.FindBar>" },
  codeLanguageMenuProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeLanguageMenu>" },
  pageHeaderProps: { from: "@/components/page-header", type: "$.PageHeaderProps" },
  pageOutlineProps: { from: "@/components/ui/page-outline", type: "$.PageOutlineProps" },
  embedProviderFields: { from: "@editor-components/embed", type: "$.EmbedProvider" },
  imageOptions: { from: "@editor-components/media", type: "Props<typeof $.defineImage>" },
  videoOptions: { from: "@editor-components/media", type: "Props<typeof $.defineVideo>" },
  fileOptions: { from: "@editor-components/media", type: "Props<typeof $.defineFile>" },
  emojiPickerButtonProps: { from: "@/components/ui/emoji-picker", type: "$.EmojiPickerButtonProps", rest: "`EmojiPicker`'s" },
  useMessageResult: { from: "@editor-components/message/react", type: "$.UseMessage", returned: true },
  characterCountOptions: { from: "@editor-components/character-count", type: "$.CharacterCountOptions" },
  useCharacterCountResult: { from: "@editor-components/character-count", type: "$.CharacterCountState", returned: true },
};

const site = fileURLToPath(new URL("..", import.meta.url));

export type PropRow = { name: string; type: string; default?: string; description?: string };

/** The tables, read from the types. */
export function propsTables(tables: Record<string, Spec> = TABLES): Record<string, PropRow[]> {
  const config = ts.getParsedCommandLineOfConfigFile(join(site, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  if (!config) throw new Error("apps/site/tsconfig.json doesn't parse");
  const entry = join(site, "src/docs/__props.ts");
  const specs = Object.entries(tables);
  const code = [
    "type Props<F extends (...args: never[]) => unknown> = NonNullable<Parameters<F>[0]>;",
    ...specs.map(([, spec], i) => `import type * as M${i} from "${spec.from}";\nexport type T${i} = ${spec.type.replaceAll("$", `M${i}`)};`),
  ].join("\n");
  const host = ts.createCompilerHost(config.options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (f) => f === entry || fileExists(f);
  host.readFile = (f) => (f === entry ? code : readFile(f));
  host.getSourceFile = (f, language, ...rest) => (f === entry ? ts.createSourceFile(f, code, language, true) : getSourceFile(f, language, ...rest));
  const program = ts.createProgram([entry], { ...config.options, noEmit: true, incremental: false }, host);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  if (!source) throw new Error("props: the entry isn't in the program");
  const errors = ts.getPreEmitDiagnostics(program, source).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  if (errors.length) throw new Error(`props: ${errors.join("\n")}`);

  const problems: string[] = [];
  const out: Record<string, PropRow[]> = {};
  source.statements
    .filter(ts.isTypeAliasDeclaration)
    .filter((decl) => decl.name.text.startsWith("T"))
    .forEach((decl, i) => {
      const [table, spec] = specs[i] as [string, Spec];
      const type = checker.getTypeAtLocation(decl.name);
      const rows: PropRow[] = [];
      let inherited = false;
      for (const prop of checker.getPropertiesOfType(type)) {
        const declaration = prop.declarations?.[0];
        // What React's element props bring is the element's to document, not ours.
        if (!declaration || declaration.getSourceFile().fileName.includes("/node_modules/")) {
          inherited = true;
          continue;
        }
        if (spec.omit?.includes(prop.name)) continue;
        const written = ts.isPropertySignature(declaration) || ts.isPropertyDeclaration(declaration) ? declaration.type : undefined;
        const typeText = (written?.getText() ?? checker.typeToString(checker.getTypeOfSymbolAtLocation(prop, declaration))).replace(/\s+/g, " ");
        let description = ts.displayPartsToString(prop.getDocumentationComment(checker)).replace(/\s+/g, " ").trim();
        const tag = prop.getJsDocTags(checker).find((t) => t.name === "default");
        let value = tag?.text ? ts.displayPartsToString(tag.text).trim() : undefined;
        const said = /(?:^|\s)Default:? ((?:`[^`]*`|[^.`])+)\.$/.exec(description);
        if (said?.[1] && !value) {
          value = said[1].trim();
          description = description.slice(0, said.index).trim();
        }
        if (!description && prop.name === "className") description = "Classes for its root element.";
        if (!description) problems.push(`${spec.from} ${spec.type}.${prop.name}`);
        const optional = (prop.flags & ts.SymbolFlags.Optional) !== 0;
        rows.push({
          name: prop.name,
          type: typeText,
          ...(value ? { default: value.startsWith("`") || /\s/.test(value) ? value : `\`${value}\`` } : {}),
          description: optional || spec.returned ? description : `Required. ${description}`,
        });
      }
      if (inherited && spec.rest) rows.push({ name: "…", type: "", description: `The rest of ${spec.rest} props.` });
      out[table] = rows;
    });
  if (problems.length) throw new Error(`These members have no doc comment, which their docs table needs:\n  ${problems.join("\n  ")}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tables = propsTables();
  const body = Object.entries(tables)
    .map(([name, rows]) => `export const ${name}: PropRow[] = ${JSON.stringify(rows, null, 2)};`)
    .join("\n\n");
  writeFileSync(
    join(site, "src/docs/props.ts"),
    `// Written by scripts/props.ts from the types' doc comments; change those, not this file.\nimport type { PropRow } from "@brianhung/docs-ui";\n\n${body}\n`,
  );
  console.log(`src/docs/props.ts: ${Object.keys(tables).length} tables`);
}
