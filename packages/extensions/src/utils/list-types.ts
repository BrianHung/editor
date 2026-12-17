import type { BlockType } from "../block-types";

/** What a list's block type says, whichever schema makes the list: nested lists, flat ones, the to-do block. */
type ListTypeText = Pick<BlockType, "id" | "title" | "description" | "keywords" | "icon" | "markdown" | "keys">;

export const listTypes = {
  bullet: {
    id: "bulleted-list",
    title: "Bulleted list",
    description: "Create a simple bulleted list.",
    keywords: ["ul", "unordered"],
    icon: "bulletList",
    markdown: "-",
    keys: "Mod-Shift-8",
  },
  ordered: {
    id: "numbered-list",
    title: "Numbered list",
    description: "Create a list with numbering.",
    keywords: ["ol", "ordered"],
    icon: "orderedList",
    markdown: "1.",
    keys: "Mod-Shift-7",
  },
  task: {
    id: "to-do-list",
    title: "To-do list",
    description: "Track tasks with a to-do list.",
    keywords: ["todo", "checkbox", "task"],
    icon: "todoList",
    markdown: "[]",
  },
  toggle: {
    id: "toggle-list",
    title: "Toggle list",
    description: "Toggles can hide and show content inside.",
    keywords: ["collapse", "expand", "fold"],
    icon: "toggleList",
  },
} satisfies Record<string, ListTypeText>;
