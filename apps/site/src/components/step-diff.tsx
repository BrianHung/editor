import { Code } from "@brianhung/docs-ui";

type Line = { kind: " " | "+" | "-"; text: string };

/**
 * A line as the diff compares it. Each step's file names its component and summary for its step
 * (`NotionPageStep2`, "Step 2: …"); in your file they stay one component, so they aren't a change.
 */
const same = (line: string) => line.replace(/Step ?\d+.*$/, "Step");

/** `before` turned into `after`, line by line: the longest run of lines they share stays, the rest is removed or added. */
function diffLines(beforeLines: string[], after: string[]): Line[] {
  const before = beforeLines.map(same);
  const compared = after.map(same);
  // shared(i, j): how many lines before[i..] and after[j..] have in common, in order.
  const width = after.length + 1;
  const table = new Array<number>((before.length + 1) * width).fill(0);
  const shared = (i: number, j: number) => table[i * width + j] ?? 0;
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--)
      table[i * width + j] = before[i] === compared[j] ? shared(i + 1, j + 1) + 1 : Math.max(shared(i + 1, j), shared(i, j + 1));
  const lines: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === compared[j]) {
      lines.push({ kind: " ", text: after[j] ?? "" });
      i++;
      j++;
    } else if (i < before.length && (j === after.length || shared(i + 1, j) >= shared(i, j + 1))) lines.push({ kind: "-", text: beforeLines[i++] ?? "" });
    else lines.push({ kind: "+", text: after[j++] ?? "" });
  }
  return lines;
}

/** The changed lines with `context` lines around each, and `@@` where unchanged lines are left out. */
function hunks(lines: Line[], context: number): string {
  const near = lines.map((_, at) => lines.slice(Math.max(0, at - context), at + context + 1).some((line) => line.kind !== " "));
  const out: string[] = [];
  lines.forEach((line, at) => {
    if (near[at]) out.push(`${line.kind}${line.text}`);
    else if (near[at - 1] || (at === 0 && out.length === 0)) out.push("@@");
  });
  return out.join("\n");
}

/**
 * What a guide's step changes in its file: the step before's file and this one's, as a diff of the
 * lines added and removed, with a few lines around each. Both are the example files the previews run.
 */
export function StepDiff({ before, after, title, context = 2 }: { before: string; after: string; title?: string; context?: number }) {
  const diff = hunks(diffLines(before.trimEnd().split("\n"), after.trimEnd().split("\n")), context);
  return (
    <Code title={title} lang="diff">
      {diff}
    </Code>
  );
}
