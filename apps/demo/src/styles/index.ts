import { people } from "@/components/sample-data";
import registryJson from "../../registry.json";
import { ChatGPTComposer } from "@/registry/styles/chatgpt/chatgpt-composer";
import { ClaudeBox } from "@/registry/styles/claude/claude-composer";
import { linearMentionSections } from "@/registry/styles/linear/linear-menus";
import { notionMentions } from "@/registry/styles/notion/notion-menus";
import { SlackComposer } from "@/registry/styles/slack/slack-composer";
import { ChatGPTScene } from "./chatgpt/scene";
import { ClaudeScene } from "./claude/scene";
import { ld } from "./kit";
import { LinearScene } from "./linear/scene";
import { NotionScene } from "./notion/scene";
import { SlackScene } from "./slack/scene";
import type { Style, StyleId } from "./style";

export type { SceneView, Style, StyleComposerProps, StyleId } from "./style";

/** The styles, the first the default. */
export const STYLES: [Style, ...Style[]] = [
  {
    id: "notion",
    label: "Notion",
    block: "notion-page",
    Scene: NotionScene,
    mentions: notionMentions(people),
    tooltip: { delay: 360, side: "bottom" },
    surface: { background: ld("#fff", "#191919"), color: ld("#2c2c2b", "#f0efed") },
  },
  {
    id: "linear",
    label: "Linear",
    block: "linear-issue",
    Scene: LinearScene,
    mentions: linearMentionSections,
    placeholder: "Leave a comment...",
    tooltip: { delay: 470 },
    surface: { background: ld("lch(97.94 0.5 282)", "lch(5.52 0.4 272)"), color: ld("lch(19.588 1.25 282)", "lch(90.451 1.2 272)") },
  },
  {
    id: "slack",
    label: "Slack",
    block: "slack-composer",
    Scene: SlackScene,
    Composer: SlackComposer,
    placeholder: "Message #general",
    tooltip: { delay: 0 },
    surface: { background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3") },
  },
  {
    id: "claude",
    label: "Claude",
    block: "claude-composer",
    Scene: ClaudeScene,
    Composer: ClaudeBox,
    chat: true,
    tooltip: { delay: 300 },
    surface: { background: ld("#fff", "#191919"), color: ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)") },
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    block: "chatgpt-composer",
    Scene: ChatGPTScene,
    Composer: ChatGPTComposer,
    placeholder: "Ask ChatGPT",
    chat: true,
    tooltip: { delay: 170, side: "bottom" },
    surface: { background: ld("#fff", "#212121"), color: ld("#0d0d0d", "#fff") },
  },
];

export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0];

const registry = import.meta.glob<string>("../../registry/*.{ts,tsx}", { eager: true, query: "?raw", import: "default" });
const blocks = import.meta.glob<string>("../../registry/blocks/*/*", { eager: true, query: "?raw", import: "default" });
/** A style's sheet, its variables and few rules: its block's `<id>.css`, which `npx shadcn add` writes as `components/<id>.css`. */
export const styleSheet = (id: StyleId) => blocks[`../../registry/blocks/${styleById(id).block}/${id}.css`] ?? "";

export interface BlockFile {
  /** Where `npx shadcn add` writes it: `components/notion-page.tsx`. */
  name: string;
  code: string;
  lang: "tsx" | "ts" | "css";
}

const copies = import.meta.glob<string>("../../registry/styles/*/*.{ts,tsx}", { eager: true, query: "?raw", import: "default" });

/** A registry item's files, as `npx shadcn add` writes them: a `registry:ui` file to components/ui.
 * With a style, its copy of each file it restyles, as the style's registry serves it. */
export function registryFiles(item: string, style?: StyleId): BlockFile[] {
  const files = registryJson.items.find((entry) => entry.name === item)?.files ?? [];
  return files.map(({ path, type }) => {
    const file = path.slice("registry/".length);
    const name = `components/${type === "registry:ui" ? "ui/" : ""}${file}`;
    const code = (style && copies[`../../registry/styles/${style}/${file.split("/").pop()}`]) || registry[`../../${path}`] || "";
    return { name, code: code.replace(/^\/\/ [a-z]+'s copy of .*\n/, ""), lang: file.endsWith(".ts") ? "ts" : "tsx" };
  });
}

/** A block's files, its main component first, as `npx shadcn add` writes them. */
export function blockFiles(block: Style["block"]): BlockFile[] {
  const prefix = `../../registry/blocks/${block}/`;
  return Object.entries(blocks)
    .filter(([path]) => path.startsWith(prefix))
    .map(([path, code]) => {
      const file = path.slice(prefix.length);
      return { name: `components/${file}`, code, lang: file.endsWith(".css") ? "css" : file.endsWith(".ts") ? "ts" : "tsx" } satisfies BlockFile;
    })
    .sort((a, b) => +(b.name === `components/${block}.tsx`) - +(a.name === `components/${block}.tsx`));
}

/** The command that adds a block, once components.json names the registry `@editor`. */
export const installCommand = (block: Style["block"]) => `npx shadcn@latest add @editor/${block}`;
