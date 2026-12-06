import { facetValue } from "@editor-components/core";
import { keymap } from "prosemirror-keymap";
import { type EditorState, NodeSelection, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isMedia, type MediaBlockSpec, mediaBlocks, mediaSpec } from "./blocks";
import { mediaKeys } from "./keymap";

/** A file as a `data:` URL: the default `upload`. */
export const readAsDataURL = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

interface Upload {
  id: object;
  pos: number;
  preview: string;
  /** The file's type, for a placeholder that shows it (`image/png`). */
  type: string;
  label: string;
  /** It replaces the source of the block at `pos`, rather than going in as a new one. */
  replace?: boolean;
}

type Meta = { add: Upload[] } | { done: object } | { picker: number | null };

interface MediaState {
  /** Files still uploading: widgets where each new block will go, or a mark on the block it replaces. */
  uploads: DecorationSet;
  /** The block whose picker is open. */
  picker: number | null;
}

export const mediaKey = new PluginKey<MediaState>("media");

/** Each upload's widget key: two widgets with one key are one decoration to ProseMirror. */
let widgets = 0;

/** The attribute a media block uploading a new file gets, with the file's preview URL. */
export const PREVIEW_ATTR = "data-media-preview";

/** What shows where a new block's file is uploading: the file itself, dimmed. */
function placeholder({ preview, type, label }: Upload) {
  const dom = document.createElement("div");
  dom.setAttribute("data-media-uploading", "");
  dom.setAttribute("role", "status");
  dom.setAttribute("aria-label", label);
  dom.contentEditable = "false";
  if (type.startsWith("image/")) {
    const img = dom.appendChild(document.createElement("img"));
    img.src = preview;
    img.alt = "";
  } else if (type.startsWith("video/")) {
    const video = dom.appendChild(document.createElement("video"));
    video.src = preview;
    video.muted = true;
    video.preload = "metadata";
  }
  return dom;
}

/** The media block whose picker is open, if one is. */
export const mediaPicker = (state: EditorState): number | null => mediaKey.getState(state)?.picker ?? null;

/** Positions of files still uploading: where each new block will go, or the block a file replaces. */
export const mediaUploads = (state: EditorState): number[] =>
  mediaKey
    .getState(state)
    ?.uploads.find()
    .map((d) => d.from) ?? [];

/** Open the picker of the media block at `pos` in `tr`, or close it with `null`. */
export const setMediaPicker = (tr: Transaction, pos: number | null) => tr.setMeta(mediaKey, { picker: pos } satisfies Meta);

/**
 * Where a block goes for a point: in place of an empty line (kept below it, for the next words), or
 * after the block the point is in. Inside columns and other containers, it stays in theirs.
 */
export function mediaInsertPoint(state: EditorState, pos: number, name: string): number | null {
  const type = state.schema.nodes[name];
  if (!type) return null;
  const $pos = state.doc.resolve(pos);
  let depth = $pos.depth;
  while (depth > 0 && !$pos.node(depth).isTextblock) depth--;
  if (depth === 0) return insertPoint(state.doc, pos, type);
  const empty = $pos.node(depth).content.size === 0;
  return insertPoint(state.doc, empty ? $pos.before(depth) : $pos.after(depth), type);
}

/**
 * Whether the cursor is on an empty line a pasted link may stand in place of: an empty textblock
 * that isn't code or a media block's caption.
 */
export function onEmptyLine(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  const line = $from.parent;
  return empty && $from.depth > 0 && line.isTextblock && !line.type.spec.code && line.content.size === 0 && !isMedia(state, line);
}

/** The first media block that takes a file. */
const specFor = (state: EditorState, file: File) => facetValue(state, mediaBlocks).find((spec) => spec.accept?.(file));

const uploadOf = (spec: MediaBlockSpec) => spec.upload ?? readAsDataURL;
const labelOf = (spec: MediaBlockSpec) => spec.uploadingLabel ?? "Uploading";

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video), where it was dropped or pasted, with a placeholder there meanwhile. A file no
 * block takes is left out, and one that fails to upload leaves nothing behind. Resolves when every
 * file is in, with whether any was taken.
 */
export async function uploadMedia(
  view: EditorView,
  files: Iterable<File>,
  { pos, attrs = {} }: { pos?: number; attrs?: Record<string, unknown> } = {},
): Promise<boolean> {
  if (!mediaKey.getState(view.state)) return false;
  const taken = [...files].flatMap((file) => {
    const spec = specFor(view.state, file);
    const at = spec && mediaInsertPoint(view.state, pos ?? view.state.selection.from, spec.name);
    return spec && at != null ? [{ file, spec, id: {}, pos: at, preview: URL.createObjectURL(file) }] : [];
  });
  if (!taken.length) return false;
  view.dispatch(
    view.state.tr.setMeta(mediaKey, {
      add: taken.map(({ id, pos, preview, file, spec }) => ({ id, pos, preview, type: file.type, label: labelOf(spec) })),
    } satisfies Meta),
  );
  await Promise.all(
    taken.map(async ({ file, spec, id, preview }) => {
      let src: string | null = null;
      try {
        src = await uploadOf(spec)(file);
      } catch {
        // Nothing to show for a file that didn't upload; its placeholder goes.
      }
      if (view.isDestroyed) return URL.revokeObjectURL(preview);
      const found = mediaKey.getState(view.state)?.uploads.find(undefined, undefined, (s) => s.id === id)[0];
      const tr = view.state.tr.setMeta(mediaKey, { done: id } satisfies Meta);
      // A placeholder whose place was deleted is a cancelled upload.
      if (found && src) tr.insert(found.from, view.state.schema.nodes[spec.name]!.create({ ...attrs, [spec.source ?? "src"]: src }));
      view.dispatch(tr);
      // The block draws from its own URL now; give the preview's memory back once it has.
      setTimeout(() => URL.revokeObjectURL(preview), 1000);
    }),
  );
  return true;
}

/**
 * Upload a file as the source of the media block at `pos`: a replacement, or the first file of one
 * waiting for it. The block shows the file meanwhile (`data-media-uploading`, its preview URL in
 * `PREVIEW_ATTR`). Returns whether it took the file.
 */
export async function replaceMedia(view: EditorView, pos: number, file: File, attrs: Record<string, unknown> = {}): Promise<boolean> {
  const node = view.state.doc.nodeAt(pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  if (!mediaKey.getState(view.state) || !spec?.accept?.(file)) return false;
  const id = {};
  const preview = URL.createObjectURL(file);
  view.dispatch(view.state.tr.setMeta(mediaKey, { add: [{ id, pos, preview, type: file.type, label: labelOf(spec), replace: true }] } satisfies Meta));
  let src: string | null = null;
  try {
    src = await uploadOf(spec)(file);
  } catch {
    // The block keeps what it had.
  }
  if (view.isDestroyed) return false;
  const found = mediaKey.getState(view.state)?.uploads.find(undefined, undefined, (s) => s.id === id)[0];
  const tr = view.state.tr.setMeta(mediaKey, { done: id } satisfies Meta);
  if (found && src) for (const [name, value] of Object.entries({ ...attrs, [spec.source ?? "src"]: src })) tr.setNodeAttribute(found.from, name, value);
  view.dispatch(tr);
  setTimeout(() => URL.revokeObjectURL(preview), 1000);
  return !!(found && src);
}

/** The shared plugins of media blocks: uploads with placeholders, files pasted and dropped, the picker's state, and the keys. */
export function mediaPlugins(specs: readonly MediaBlockSpec[]): Plugin[] {
  const names = new Set(specs.map((spec) => spec.name));
  const isBlock = (state: EditorState, pos: number | null) => pos !== null && names.has(state.doc.nodeAt(pos)?.type.name ?? "");
  const files = (state: EditorState, data: DataTransfer | null) => Array.from(data?.files ?? []).filter((file) => specFor(state, file));
  const plugin = new Plugin<MediaState>({
    key: mediaKey,
    state: {
      init: () => ({ uploads: DecorationSet.empty, picker: null }),
      apply(tr, prev, _old, state) {
        let { uploads, picker } = prev;
        if (tr.docChanged) uploads = uploads.map(tr.mapping, tr.doc);
        const meta = tr.getMeta(mediaKey) as Meta | undefined;
        if (meta && "add" in meta) {
          uploads = uploads.add(
            tr.doc,
            meta.add.map((upload) =>
              upload.replace
                ? // The block itself shows the preview: its view reads it from these attributes.
                  Decoration.node(
                    upload.pos,
                    upload.pos + tr.doc.nodeAt(upload.pos)!.nodeSize,
                    { "data-media-uploading": "", [PREVIEW_ATTR]: upload.preview },
                    { id: upload.id },
                  )
                : Decoration.widget(upload.pos, () => placeholder(upload), { id: upload.id, side: 1, key: `media-upload-${++widgets}` }),
            ),
          );
        } else if (meta && "done" in meta) {
          uploads = uploads.remove(uploads.find(undefined, undefined, (spec) => spec.id === meta.done));
        }
        if (meta && "picker" in meta) picker = meta.picker;
        else if (picker !== null) {
          const mapped = tr.mapping.mapResult(picker);
          // It stays open while its block is selected; a click or key elsewhere closes it.
          const { selection } = state;
          picker = mapped.deleted || (tr.selectionSet && !(selection instanceof NodeSelection && selection.from === mapped.pos)) ? null : mapped.pos;
        }
        if (!isBlock(state, picker)) picker = null;
        return uploads === prev.uploads && picker === prev.picker ? prev : { uploads, picker };
      },
    },
    props: {
      decorations: (state) => mediaKey.getState(state)?.uploads,
      handlePaste(view, event) {
        const data = event.clipboardData;
        // A copied web image comes with its HTML too: keep its URL rather than upload a copy.
        if (!data || /<img[\s>]/i.test(data.getData("text/html"))) return false;
        const taken = files(view.state, data);
        if (!taken.length) return false;
        void uploadMedia(view, taken);
        return true;
      },
      handleDrop(view, event, _slice, moved) {
        if (moved) return false;
        const taken = files(view.state, event.dataTransfer);
        if (!taken.length) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void uploadMedia(view, taken, { pos: pos ?? view.state.selection.from });
        event.preventDefault();
        return true;
      },
    },
  });
  return [plugin, keymap(mediaKeys((node) => names.has(node.type.name)))];
}
