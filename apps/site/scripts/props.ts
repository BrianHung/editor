// Writes src/docs/props.ts, the docs' props and options tables, from the TypeScript types the registry
// and the packages export: each member's name, its type as written, its default (`@default`, or a
// closing "Default …." sentence) and its doc comment. A member without a doc comment fails the run.
// For each set of headless parts (PARTS) it also writes, per part, its props and the `data-*`
// attributes its element is rendered with (described in DATA), and the list of parts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { DOC_FOR_ITEM } from "../src/docs/items.ts";
import { cssVariables, tokenTables } from "./tokens.ts";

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
  formattingToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "Props<typeof $.FormattingToolbar>" },
  bubbleToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "$.BubbleToolbarProps" },
  blockHandleProps: { from: "@/components/ui/block-handle", type: "$.BlockHandleProps" },
  linkPopoverProps: { from: "@/components/ui/link-popover", type: "$.LinkPopoverProps" },
  linkPreviewProps: { from: "@/components/ui/link-preview", type: "$.LinkPreviewProps" },
  pagePreviewProps: { from: "@/components/ui/page-preview", type: "$.PagePreviewProps" },
  findBarProps: { from: "@/components/ui/find-bar", type: "Props<typeof $.FindBar>" },
  codeLanguageMenuProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeLanguageMenu>" },
  pageHeaderProps: { from: "@/components/ui/page-header", type: "$.PageHeaderProps" },
  pageOutlineProps: { from: "@/components/ui/page-outline", type: "$.PageOutlineProps" },
  embedProviderFields: { from: "@editor-components/embed", type: "$.EmbedProvider" },
  imageOptions: { from: "@editor-components/media", type: "Props<typeof $.defineImage>" },
  videoOptions: { from: "@editor-components/media", type: "Props<typeof $.defineVideo>" },
  fileOptions: { from: "@editor-components/media", type: "Props<typeof $.defineFile>" },
  emojiPickerButtonProps: { from: "@/components/ui/emoji-picker", type: "$.EmojiPickerButtonProps", rest: "`EmojiPicker`'s" },
  aiChatProps: { from: "@/components/ai-chat", type: "$.AiChatProps" },
  aiEditProps: { from: "@/components/ai-edit", type: "$.AiEditProps" },
  mockChatTransportOptions: { from: "@/components/mock-chat-transport", type: "$.MockChatTransportOptions" },
  useMessageResult: { from: "@editor-components/message/react", type: "$.UseMessage", returned: true },
  characterCountOptions: { from: "@editor-components/character-count", type: "$.CharacterCountOptions" },
  useCharacterCountResult: { from: "@editor-components/character-count", type: "$.CharacterCountState", returned: true },
  // The registry items' own pages
  autocompleteMenuProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuProps" },
  autocompleteMenuRootProps: { from: "@/components/ui/autocomplete-menu-state", type: "$.AutocompleteMenuRootProps" },
  autocompleteMenuPositionerProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuPositionerProps" },
  autocompleteMenuPopupProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuPopupProps", rest: "a `div`'s" },
  autocompleteMenuListProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuListProps", rest: "`Autocomplete.List`'s" },
  autocompleteMenuPendingProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuPendingProps", rest: "a `div`'s" },
  autocompleteMenuCloseItemProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuCloseItemProps", rest: "`AutocompleteMenu.Item`'s" },
  menuCompletion: { from: "@/components/ui/autocomplete-row", type: "$.MenuCompletion" },
  completion: { from: "@editor-components/autocomplete", type: "$.Completion" },
  completionResult: { from: "@editor-components/autocomplete", type: "$.CompletionResult" },
  blockMenuItemsProps: { from: "@/components/ui/block-menu", type: "$.BlockMenuItemsProps" },
  blockActionsButtonProps: { from: "@/components/ui/block-menu", type: "Props<typeof $.BlockActionsButton>" },
  lastEdited: { from: "@/components/ui/block-menu-sections", type: "$.LastEdited" },
  blockChoicesOptions: { from: "@/components/ui/block-types", type: "$.BlockChoicesOptions" },
  blockChoice: { from: "@/components/ui/block-types", type: "$.BlockChoice" },
  colorMenuProps: { from: "@/components/ui/color-menu", type: "$.ColorMenuProps" },
  colorItemsProps: { from: "@/components/ui/color-menu", type: "$.ColorItemsProps" },
  paletteStyleProps: { from: "@/components/ui/color-palette", type: "Props<typeof $.PaletteStyle>" },
  datePickerProps: { from: "@/components/ui/date-picker", type: "Props<typeof $.DatePicker>" },
  diagramActionsProps: { from: "@/components/ui/diagram-viewer", type: "$.DiagramActionsProps" },
  diagramViewerProps: { from: "@/components/ui/diagram-viewer", type: "$.DiagramViewerProps" },
  editorIconProps: { from: "@/components/ui/editor-icons", type: "$.EditorIconProps" },
  editorMenuContentProps: { from: "@/components/ui/editor-menu", type: "$.EditorMenuContentProps", rest: "Base UI's `Menu.Popup`'s" },
  editorMenuItemProps: { from: "@/components/ui/editor-menu", type: "$.EditorMenuItemProps", rest: "Base UI's `Menu.Item`'s" },
  editorTooltipProps: { from: "@/components/ui/editor-tooltip", type: "$.EditorTooltipProps" },
  mediaToolbarProps: { from: "@/components/ui/media-controls", type: "$.MediaToolbarProps" },
  mediaPickerProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaPicker>" },
  mediaPickerTab: { from: "@/components/ui/media-controls", type: "$.MediaPickerTab" },
  mediaLinkFormProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaLinkForm>" },
  mediaUploadButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaUploadButton>" },
  pasteMenuProps: { from: "@/components/ui/paste-menu", type: "Props<typeof $.PasteMenu>" },
  // (end of the registry items)
  // The headless parts
  useAutocompleteResult: { from: "@editor-components/autocomplete/react", type: "$.UseAutocomplete", returned: true },
  useBubbleMenuResult: { from: "@editor-components/toolbar/react", type: "$.UseBubbleMenu", returned: true },
  useComposerResult: { from: "@editor-components/composer/react", type: "$.UseComposer", returned: true },
  useFindResult: { from: "@editor-components/find/react", type: "$.UseFind", returned: true },
  useLinkPopoverResult: { from: "@editor-components/link-popover/react", type: "$.UseLinkPopover", returned: true },
  useBlockHandleResult: { from: "@editor-components/block-handle/react", type: "$.UseBlockHandle", returned: true },
  useTableControlsResult: { from: "@editor-components/table/react", type: "$.UseTableControls", returned: true },
  useMathEditorResult: { from: "@editor-components/math/react", type: "$.UseMathEditor", returned: true },
  useMediaBlockResult: { from: "@editor-components/media/react", type: "$.UseMediaBlock", returned: true },
  // (end of the headless parts)
};

/** Headless parts: a namespace a package exports (`Toolbar` from `@editor-components/toolbar/react`), by table prefix. */
const PARTS: Record<string, { from: string; namespace: string }> = {
  editor: { from: "@editor-components/react", namespace: "Editor" },
  autocomplete: { from: "@editor-components/autocomplete/react", namespace: "Autocomplete" },
  toolbar: { from: "@editor-components/toolbar/react", namespace: "Toolbar" },
  composer: { from: "@editor-components/composer/react", namespace: "Composer" },
  message: { from: "@editor-components/message/react", namespace: "Message" },
  find: { from: "@editor-components/find/react", namespace: "Find" },
  linkPopover: { from: "@editor-components/link-popover/react", namespace: "LinkPopover" },
  blockHandle: { from: "@editor-components/block-handle/react", namespace: "BlockHandle" },
  tableControls: { from: "@editor-components/table/react", namespace: "TableControls" },
  mathEditor: { from: "@editor-components/math/react", namespace: "MathEditor" },
  mediaBlock: { from: "@editor-components/media/react", namespace: "MediaBlock" },
};

/**
 * What each `data-*` attribute says, by `Namespace.Part.attribute`, `Namespace.attribute` or `attribute`,
 * the most specific first. `data-slot` names the part, so a stylesheet can select it.
 */
const DATA: Record<string, string> = {
  "data-slot": "Names the part, for a stylesheet to select.",
  "data-active": "Present while what it controls is on.",
  "data-disabled": "Present while it can't be used.",
  "data-highlighted": "Present while it is the highlighted option.",
  "data-selected": "Present while it is selected.",
  "data-pending": "Present while results are on their way.",
  "data-empty": "Present while it has no text.",
  "data-focused": "Present while the text has focus.",
  "data-open": "Present while it is open.",
  "data-dragging": "Present while it is being dragged.",
  "data-invalid": "Present while its value can't be used.",
  "data-streaming": "Present while more text is coming.",
  "data-copied": "Present for a moment after a copy.",
  "data-near": "Present while the pointer is near.",
  "data-submenu": "Present on a submenu's list.",
  "data-mark": "The mark it toggles.",
  "data-block": "The node it sets.",
  "data-axis": "Which way it moves: `row` or `column`.",
  "data-status": "Where its file is: `empty`, `uploading`, `failed`, `stale` (its uploader went away) or `ready`.",
  "data-state": "Where its upload is: `uploading`, `failed` or `stale`.",
  "data-node": "The node it draws: `image`, `video`, `file` or `embed`.",
  "data-align": "Where the block sits in the column: `start`, `center` or `end`.",
  "data-layout": "`wide` or `full` when the block spans past the text column.",
  "data-fill": "Present when the block fills the column's width, as a player or a page does.",
  "data-caption": "`hidden` while the caption is empty and the cursor isn't in it.",
  "data-resizing": "Present while it is being resized.",
  "data-side": "The side it resizes from: `left`, `right` or `bottom`.",
  "data-placeholder": "The placeholder, while the cursor is in an empty caption.",
  "data-option": "The option it turns on and off: `caseSensitive`, `wholeWord` or `regex`.",
  "MediaBlock.Root.data-empty": "Present while the block has no file yet.",
  "Composer.data-id": "The file's id.",
  "Composer.data-image": "Present when the file has an image preview.",
  "Composer.data-pasted": "Present when the file is text that was pasted.",
  "Composer.data-expanded": "Present while `Composer.Expand` gives the box more room.",
  "Composer.Attachment.data-status": "Where its upload is: `uploading`, `failed` or `done`.",
  "data-unstyled": "Present when it draws nothing of its own.",
  "Composer.data-multiline": "Present while the text runs past one line.",
  "Composer.data-editing": "Present while editing a sent message.",
  "Composer.data-pending": "Present while a send is pending.",
  "Composer.data-refused": "Present while one of the `sendRules` holds the message back. Also on `Send`.",
  "Composer.data-attachments": "Present while the tray has files.",
  "Composer.data-menu-anchor": "What the menus open against: `caret`, `box` or `element`.",
};

const site = fileURLToPath(new URL("..", import.meta.url));

export type PropRow = { name: string; type: string; default?: string; description?: string };

/** JSDoc tags a description may carry; any other `@word` that starts a line is the text's own. */
const TAGS = new Set(["default", "deprecated", "example", "param", "returns", "see", "since", "throws", "internal", "remarks"]);

/**
 * A symbol's doc comment as one line. TypeScript reads a line that starts with `@` as a tag, which cuts
 * the text at "… from" + a new line starting `@editor-components/…`; those are put back.
 */
function docOf(symbol: ts.Symbol, checker: ts.TypeChecker): string {
  let text = ts.displayPartsToString(symbol.getDocumentationComment(checker));
  for (const tag of symbol.getJsDocTags(checker)) {
    if (TAGS.has(tag.name)) continue;
    text += ` @${tag.name}${tag.text ? ` ${ts.displayPartsToString(tag.text)}` : ""}`;
  }
  return text
    .replace(/\s+/g, " ")
    .replace(/@(\S+) \//g, "@$1/")
    .trim();
}

/** The tables, read from the types. */
export function propsTables(tables: Record<string, Spec> = TABLES): Record<string, PropRow[] | string[][]> {
  const config = ts.getParsedCommandLineOfConfigFile(join(site, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  if (!config) throw new Error("apps/site/tsconfig.json doesn't parse");
  const entry = join(site, "src/docs/__props.ts");
  const specs = Object.entries(tables);
  const code = [
    "type Props<F extends (...args: never[]) => unknown> = NonNullable<Parameters<F>[0]>;",
    ...specs.map(([, spec], i) => `import type * as M${i} from "${spec.from}";\nexport type T${i} = ${spec.type.replaceAll("$", `M${i}`)};`),
    ...Object.values(PARTS).map(({ from, namespace }, i) => `import type { ${namespace} as P${i} } from "${from}";\nexport type N${i} = typeof P${i};`),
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
  const out: Record<string, PropRow[] | string[][]> = {};
  const rowsOf = (type: ts.Type, spec: Spec) => {
    const rows: PropRow[] = [];
    let inherited = false;
    for (const prop of checker.getPropertiesOfType(type)) {
      const declaration = prop.declarations?.[0];
      // What React's element props bring is the element's to document, not ours.
      if (!declaration || declaration.getSourceFile().fileName.includes("/node_modules/")) {
        // Base UI's `render`, which every part takes, is ours to point at.
        if (prop.name === "render" && declaration?.getSourceFile().fileName.includes("@base-ui/react"))
          rows.push({
            name: "render",
            type: "ReactElement | ((props, state) => ReactElement)",
            description: "What to draw in the part's place, as Base UI's `render`.",
          });
        else inherited = true;
        continue;
      }
      if (spec.omit?.includes(prop.name)) continue;
      const written = ts.isPropertySignature(declaration) || ts.isPropertyDeclaration(declaration) ? declaration.type : undefined;
      const typeText = (written?.getText() ?? checker.typeToString(checker.getTypeOfSymbolAtLocation(prop, declaration))).replace(/\s+/g, " ");
      let description = docOf(prop, checker);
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
    return rows;
  };
  /** The generated alias `name`, which the entry above declares for each table and namespace. */
  const alias = (name: string) => {
    const decl = source.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === name);
    if (!decl) throw new Error(`${entry}: no type ${name}`);
    return decl.name;
  };
  specs.forEach(([table, spec], i) => {
    out[table] = rowsOf(checker.getTypeAtLocation(alias(`T${i}`)), spec);
  });

  Object.entries(PARTS).forEach(([key, { from, namespace }], i) => {
    const parts: string[][] = [];
    for (const part of checker.getPropertiesOfType(checker.getTypeAtLocation(alias(`N${i}`)))) {
      if (!/^[A-Z]/.test(part.name)) continue;
      // A part the namespace re-exports (`export { Attachment } from "./attachments"`) has its docs and code where it is declared.
      const own = part.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(part) : part;
      const declaration = own.valueDeclaration ?? own.declarations?.[0];
      if (!declaration) continue;
      const type = checker.getTypeOfSymbolAtLocation(own, declaration);
      const props = type.getCallSignatures()[0]?.getParameters()[0];
      if (!props) continue;
      const name = `${namespace}.${part.name}`;
      const about = docOf(own, checker);
      if (!about) problems.push(`${from} ${name}`);
      parts.push([`\`${name}\``, about]);
      out[`${key}${part.name}Props`] = rowsOf(checker.getTypeOfSymbolAtLocation(props, declaration), { from, type: name, rest: "its element's" });
      const data = new Map<string, string>();
      // Base UI's `useRender` writes each key of `state` as `data-<key>`.
      const inState = (node: ts.Node) =>
        ts.isObjectLiteralExpression(node.parent) && ts.isPropertyAssignment(node.parent.parent) && node.parent.parent.name.getText() === "state";
      const visit = (node: ts.Node) => {
        const attr = ts.isJsxAttribute(node)
          ? node.name.getText()
          : (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && inState(node)
            ? `data-${node.name.getText().toLowerCase()}`
            : ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)
              ? node.name.text
              : "";
        if (attr.startsWith("data-") && !data.has(attr)) {
          const init = ts.isJsxAttribute(node) || ts.isPropertyAssignment(node) ? node.initializer : undefined;
          const literal = init && ts.isStringLiteral(init) ? init.text : undefined;
          const said = DATA[`${name}.${attr}`] ?? DATA[`${namespace}.${attr}`] ?? DATA[attr];
          if (attr === "data-slot" && literal) data.set(attr, `\`${literal}\`. ${said}`);
          else if (said) data.set(attr, said);
          else problems.push(`${from} ${name} ${attr} (describe it in DATA)`);
        }
        ts.forEachChild(node, visit);
      };
      visit(declaration);
      out[`${key}${part.name}Data`] = [...data].map(([attr, said]) => [`\`${attr}\``, said]);
    }
    out[`${key}Parts`] = parts.sort(([a], [b]) => Number(b?.endsWith(".Root`")) - Number(a?.endsWith(".Root`")));
  });
  if (problems.length) throw new Error(`These members have no doc comment, which their docs table needs:\n  ${problems.join("\n  ")}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tables = propsTables();
  const body = Object.entries(tables)
    .map(([name, rows]) => `export const ${name}: ${Array.isArray(rows[0]) ? "string[][]" : "PropRow[]"} = ${JSON.stringify(rows, null, 2)};`)
    .join("\n\n");
  const tokens = `/** The design tokens by family, from tokens.css (scripts/tokens.ts). */\nexport const tokenTables: Record<string, string[][]> = ${JSON.stringify(tokenTables(), null, 2)};

/** The CSS variables each page's parts read, by page and part (scripts/tokens.ts). */
export const cssVariables: Record<string, Record<string, string[][]>> = ${JSON.stringify(cssVariables(DOC_FOR_ITEM), null, 2)};`;
  writeFileSync(
    join(site, "src/docs/props.ts"),
    `// Written by scripts/props.ts from the types' doc comments; change those, not this file.\nimport type { PropRow } from "@brianhung/docs-ui";\n\n${body}\n\n${tokens}\n`,
  );
  console.log(`src/docs/props.ts: ${Object.keys(tables).length} tables`);
}
