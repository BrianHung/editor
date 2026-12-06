import { defineFacet, type Extension, type Facet, facetValue } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { keymap } from "prosemirror-keymap";
import { type EditorState, NodeSelection, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isMedia, type MediaBlockSpec, mediaBlocks, mediaSpec } from "./blocks";
import { mediaKeys } from "./keymap";
import { pastedURL, pasteURL } from "./paste";

/** A file as a `data:` URL: the default `upload`. */
export const readAsDataURL = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** How far a file has uploaded, as an `XMLHttpRequest`'s progress event says it. */
export interface MediaUploadProgress {
  loaded: number;
  total: number;
}

/**
 * The app's upload: send a file to its storage and give back the URL the block keeps. Call
 * `onProgress` as it goes, for blocks that show it. A rejected promise is a failed upload.
 */
export type MediaUpload = (file: File, options: { onProgress: (progress: MediaUploadProgress) => void }) => Promise<{ src: string }>;

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own (`MediaBlockSpec.upload`). The last one added wins; without one, files become `data:` URLs.
 */
export const mediaUpload: Facet<MediaUpload, MediaUpload | undefined> = defineFacet<MediaUpload, MediaUpload | undefined>({
  static: true,
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/** The app's upload, for every media block: `defineMediaUpload(async (file) => ({ src: await put(file) }))`. */
export const defineMediaUpload = (upload: MediaUpload): Extension<never, never> => mediaUpload.of(upload);

interface Upload {
  id: object;
  pos: number;
  preview: string;
  /** The file's type, for a placeholder that shows it (`image/png`). */
  type: string;
  label: string;
  /** It uploads into the block at `pos`, rather than going in as a new one. */
  replace?: boolean;
  /** The file, kept for Retry while the block shows a failure. */
  file?: File;
  /** The share uploaded, 0 to 1, once the upload has said. */
  progress?: number;
  /** It failed; the block says so, with Retry. */
  failed?: boolean;
  /**
   * The attributes the file's (`fileAttrs`) replaced, when it replaces a block's source: the new
   * ones go in at once outside the history, and with the source as one undo step once it is up.
   */
  before?: Record<string, unknown>;
}

type Meta = { add: Upload[] } | { done: object } | { update: Upload } | { picker: number | null };

interface MediaState {
  /** Files still uploading: widgets where each new block will go, or a mark on the block it uploads into. */
  uploads: DecorationSet;
  /** The block whose picker is open. */
  picker: number | null;
}

export const mediaKey = new PluginKey<MediaState>("media");

/** Each upload's widget key: two widgets with one key are one decoration to ProseMirror. */
let widgets = 0;

/** The attribute a media block uploading a new file gets, with the file's preview URL. */
export const PREVIEW_ATTR = "data-media-preview";
/** The attribute a media block uploading a file gets, with the share uploaded (`"0.42"`) once known. */
export const PROGRESS_ATTR = "data-media-progress";
/** The attribute a media block whose file failed to upload gets; `retryMediaUpload` tries again. */
export const FAILED_ATTR = "data-media-failed";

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

/** The decoration of an upload into the block at `upload.pos` of `doc`. */
function blockDecoration(doc: Node, upload: Upload) {
  const node = doc.nodeAt(upload.pos);
  if (!node) return null;
  const attrs: Record<string, string> = upload.failed ? { [FAILED_ATTR]: "" } : { "data-media-uploading": "", [PREVIEW_ATTR]: upload.preview };
  if (!upload.failed && upload.progress !== undefined) attrs[PROGRESS_ATTR] = String(upload.progress);
  return Decoration.node(upload.pos, upload.pos + node.nodeSize, attrs, { id: upload.id, upload });
}

/** The media block whose picker is open, if one is. */
export const mediaPicker = (state: EditorState): number | null => mediaKey.getState(state)?.picker ?? null;

/** Positions of files still uploading: where each new block will go, or the block a file goes into. Failed ones are left out. */
export const mediaUploads = (state: EditorState): number[] =>
  mediaKey
    .getState(state)
    ?.uploads.find(undefined, undefined, (spec) => !spec.upload?.failed)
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

/** How a block's files upload: its own `upload`, else the app's (`defineMediaUpload`), else as `data:` URLs. */
function uploaderOf(state: EditorState, spec: MediaBlockSpec): (file: File, onProgress: (progress: MediaUploadProgress) => void) => Promise<string> {
  const upload = spec.upload ?? facetValue(state, mediaUpload);
  return upload ? async (file, onProgress) => (await upload(file, { onProgress })).src : readAsDataURL;
}
const labelOf = (spec: MediaBlockSpec) => spec.uploadingLabel ?? "Uploading";

/** The upload decoration with `id`, if it is still there. */
const findUpload = (state: EditorState, id: object) => mediaKey.getState(state)?.uploads.find(undefined, undefined, (s) => s.id === id)[0];

/**
 * Upload a file into the block its decoration (`id`) is on, saying how far it has got, and set its
 * source. A block that took the file's attributes before (`fileAttrs`) shows a failure, with Retry;
 * any other keeps what it had. Resolves with whether the source is set.
 */
async function uploadInto(view: EditorView, spec: MediaBlockSpec, upload: Upload & { file: File }, attrs: Record<string, unknown>): Promise<boolean> {
  const { id, file, preview } = upload;
  let src: string | null = null;
  let last = -1;
  const onProgress = ({ loaded, total }: MediaUploadProgress) => {
    const found = !view.isDestroyed && findUpload(view.state, id);
    const share = total > 0 ? Math.min(1, Math.max(0, loaded / total)) : 0;
    // Whole percents: a progress event per packet needn't be a transaction per packet.
    if (!found || Math.round(share * 100) === last) return;
    last = Math.round(share * 100);
    view.dispatch(view.state.tr.setMeta(mediaKey, { update: { ...upload, pos: found.from, progress: last / 100 } } satisfies Meta));
  };
  try {
    src = await uploaderOf(view.state, spec)(file, onProgress);
  } catch {
    // Said below, on the block that keeps the file, or nothing changes.
  }
  if (view.isDestroyed) {
    URL.revokeObjectURL(preview);
    return false;
  }
  const found = findUpload(view.state, id);
  const tr = view.state.tr;
  const failed = !!(found && !src && spec.fileAttrs);
  if (found && src) {
    let next = { ...attrs, [spec.source ?? "src"]: src };
    if (upload.before) {
      // A replaced source: the file's attributes go back for a moment, outside the history, so the
      // new ones and the source are one undo step that gives the old file back.
      const node = view.state.doc.nodeAt(found.from)!;
      next = { ...Object.fromEntries(Object.keys(upload.before).map((name) => [name, node.attrs[name]])), ...next };
      const restore = view.state.tr;
      for (const [name, value] of Object.entries(upload.before)) restore.setNodeAttribute(found.from, name, value);
      if (restore.docChanged) view.dispatch(restore.setMeta("addToHistory", false));
    } else {
      // One change with the block going in: Undo takes the block out, not its source.
      tr.setMeta("addToHistory", false);
    }
    const at = upload.before ? view.state.tr : tr;
    for (const [name, value] of Object.entries(next)) at.setNodeAttribute(found.from, name, value);
    view.dispatch(at.setMeta(mediaKey, { done: id } satisfies Meta));
  } else {
    if (failed) tr.setMeta(mediaKey, { update: { ...upload, pos: found!.from, failed: true, progress: undefined } } satisfies Meta);
    else tr.setMeta(mediaKey, { done: id } satisfies Meta);
    view.dispatch(tr);
  }
  // The block draws from its own URL now; give the preview's memory back once it has. A failed
  // upload keeps it for Retry, until the block gives the upload up.
  if (!failed) setTimeout(() => URL.revokeObjectURL(preview), 1000);
  return !!(found && src);
}

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video, any other file as a file block), where it was dropped or pasted. A block that
 * takes its file's attributes (`fileAttrs`) goes in at once and shows the upload; for any other, a
 * placeholder shows where it will go. A file no block takes is left out. Resolves when every file
 * is in, with whether any was taken.
 */
export async function uploadMedia(
  view: EditorView,
  files: Iterable<File>,
  { pos, attrs = {} }: { pos?: number; attrs?: Record<string, unknown> } = {},
): Promise<boolean> {
  if (!mediaKey.getState(view.state)) return false;
  const { state } = view;
  const tr = state.tr;
  const adds: Upload[] = [];
  const now: { spec: MediaBlockSpec; upload: Upload & { file: File } }[] = [];
  const later: { spec: MediaBlockSpec; file: File; id: object; preview: string }[] = [];
  // Blocks that go in at once go one after another, from where the first goes.
  let next: number | null = null;
  for (const file of files) {
    const spec = specFor(state, file);
    if (!spec) continue;
    const at = mediaInsertPoint(state, pos ?? state.selection.from, spec.name);
    if (at == null) continue;
    const id = {};
    const preview = URL.createObjectURL(file);
    if (spec.fileAttrs) {
      const block = state.schema.nodes[spec.name]!.create({ ...attrs, ...spec.fileAttrs(file) });
      const where: number = next ?? tr.mapping.map(at);
      tr.insert(where, block);
      next = where + block.nodeSize;
      const upload = { id, pos: where, preview, type: file.type, label: labelOf(spec), replace: true, file };
      adds.push(upload);
      now.push({ spec, upload });
    } else {
      adds.push({ id, pos: tr.mapping.map(at), preview, type: file.type, label: labelOf(spec) });
      later.push({ spec, file, id, preview });
    }
  }
  if (!adds.length) return false;
  view.dispatch(tr.setMeta(mediaKey, { add: adds } satisfies Meta).scrollIntoView());
  await Promise.all([
    ...now.map(({ spec, upload }) => uploadInto(view, spec, upload, {})),
    ...later.map(async ({ file, spec, id, preview }) => {
      let src: string | null = null;
      try {
        src = await uploaderOf(view.state, spec)(file, () => {});
      } catch {
        // Nothing to show for a file that didn't upload; its placeholder goes.
      }
      if (view.isDestroyed) return URL.revokeObjectURL(preview);
      const found = findUpload(view.state, id);
      const done = view.state.tr.setMeta(mediaKey, { done: id } satisfies Meta);
      // A placeholder whose place was deleted is a cancelled upload.
      if (found && src) done.insert(found.from, view.state.schema.nodes[spec.name]!.create({ ...attrs, [spec.source ?? "src"]: src }));
      view.dispatch(done);
      // The block draws from its own URL now; give the preview's memory back once it has.
      setTimeout(() => URL.revokeObjectURL(preview), 1000);
    }),
  ]);
  return true;
}

/**
 * Upload a file as the source of the media block at `pos`: a replacement, or the first file of one
 * waiting for it. The block shows the file meanwhile (`data-media-uploading`, its preview URL in
 * `PREVIEW_ATTR`, how far it has got in `PROGRESS_ATTR`) and takes the file's attributes at once
 * (`fileAttrs`). Returns whether it took the file.
 */
export async function replaceMedia(view: EditorView, pos: number, file: File, attrs: Record<string, unknown> = {}): Promise<boolean> {
  const node = view.state.doc.nodeAt(pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  if (!node || !mediaKey.getState(view.state) || !spec?.accept?.(file)) return false;
  const fileAttrs = spec.fileAttrs?.(file) ?? {};
  // Replacing a source is undone in one step, old file and attributes together; a block waiting
  // for its first file takes them as it is.
  const before = node.attrs[spec.source ?? "src"] ? Object.fromEntries(Object.keys(fileAttrs).map((name) => [name, node.attrs[name]])) : undefined;
  const upload = { id: {}, pos, preview: URL.createObjectURL(file), type: file.type, label: labelOf(spec), replace: true, file, before };
  // A failed upload into this block gives way to this one.
  const failed = mediaKey.getState(view.state)!.uploads.find(pos, pos + 1, (s) => !!s.upload?.failed)[0];
  if (failed) {
    view.dispatch(view.state.tr.setMeta(mediaKey, { done: failed.spec.id } satisfies Meta));
    URL.revokeObjectURL((failed.spec.upload as Upload).preview);
  }
  const tr = view.state.tr;
  for (const [name, value] of Object.entries(fileAttrs)) tr.setNodeAttribute(pos, name, value);
  if (before) tr.setMeta("addToHistory", false);
  view.dispatch(tr.setMeta(mediaKey, { add: [upload] } satisfies Meta));
  return uploadInto(view, spec, upload, attrs);
}

/** Upload again the file that failed to upload into the media block at `pos`. Returns whether it uploaded. */
export async function retryMediaUpload(view: EditorView, pos: number): Promise<boolean> {
  const failed = mediaKey.getState(view.state)?.uploads.find(pos, pos + 1, (s) => !!s.upload?.failed)[0];
  const node = view.state.doc.nodeAt(pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  const upload = failed?.spec.upload as Upload | undefined;
  if (!failed || !spec || !upload?.file) return false;
  const again = { ...upload, file: upload.file, pos, failed: false, progress: undefined };
  view.dispatch(view.state.tr.setMeta(mediaKey, { update: again } satisfies Meta));
  return uploadInto(view, spec, again, {});
}

/** The shared plugins of media blocks: uploads with placeholders, files pasted and dropped, the picker's state, and the keys. */
export function mediaPlugins(specs: readonly MediaBlockSpec[]): Plugin[] {
  const names = new Set(specs.map((spec) => spec.name));
  const isBlock = (state: EditorState, pos: number | null) => pos !== null && names.has(state.doc.nodeAt(pos)?.type.name ?? "");
  const files = (state: EditorState, data: DataTransfer | null) => Array.from(data?.files ?? []).filter((file) => specFor(state, file));
  const plugin = new Plugin<MediaState>({
    key: mediaKey,
    view: (editor) => ({
      // Failed uploads hold their previews for Retry; nothing will retry them now.
      destroy() {
        const failed = mediaKey.getState(editor.state)?.uploads.find(undefined, undefined, (spec) => !!spec.upload?.failed) ?? [];
        for (const decoration of failed) URL.revokeObjectURL((decoration.spec.upload as Upload).preview);
      },
    }),
    state: {
      init: () => ({ uploads: DecorationSet.empty, picker: null }),
      apply(tr, prev, _old, state) {
        let { uploads, picker } = prev;
        if (tr.docChanged) uploads = uploads.map(tr.mapping, tr.doc);
        const meta = tr.getMeta(mediaKey) as Meta | undefined;
        if (meta && "add" in meta) {
          uploads = uploads.add(
            tr.doc,
            meta.add.flatMap((upload) => {
              // The block itself shows the upload: its view reads it from these attributes.
              if (upload.replace) return blockDecoration(tr.doc, upload) ?? [];
              return Decoration.widget(upload.pos, () => placeholder(upload), { id: upload.id, side: 1, key: `media-upload-${++widgets}` });
            }),
          );
        } else if (meta && "update" in meta) {
          const old = uploads.find(undefined, undefined, (spec) => spec.id === meta.update.id);
          const next = old.length ? blockDecoration(tr.doc, { ...meta.update, pos: old[0]!.from }) : null;
          if (next) uploads = uploads.remove(old).add(tr.doc, [next]);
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
        if (taken.length) {
          void uploadMedia(view, taken);
          return true;
        }
        const url = pastedURL(data);
        return !!url && pasteURL(view, url);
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
