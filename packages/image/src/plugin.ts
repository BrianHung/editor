import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { ImageAttrs } from "./schema";

/** Options for `defineImage`. */
export interface ImageOptions {
  /**
   * Turn a pasted, dropped or chosen file into the URL the image keeps. Default: a `data:` URL, so
   * the document holds the image itself; pass your own to store files elsewhere.
   */
  upload?: (file: File) => Promise<string>;
  /** Which files are images to take. Default: any `image/*`. */
  accept?: (file: File) => boolean;
  /** What an image shows while its file uploads, for screen readers. Default "Uploading image". */
  uploadingLabel?: string;
}

/** A file as a `data:` URL: the default `upload`. */
export const readAsDataURL = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const isImageFile = (file: File) => file.type.startsWith("image/");

interface Upload {
  id: object;
  pos: number;
  preview: string;
  /** It replaces the image of the block at `pos`, rather than going in as a new one. */
  replace?: boolean;
}

type Meta = { add: Upload[] } | { done: object } | { picker: number | null };

interface ImageState {
  options: Required<ImageOptions>;
  /** The placeholders of files still uploading, as widgets where each image will go. */
  uploads: DecorationSet;
  /** The image block whose picker (Upload, Link) is open. */
  picker: number | null;
}

export const imageKey = new PluginKey<ImageState>("image");

/** The attribute an image block uploading a new file gets, with the file's preview URL. */
export const PREVIEW_ATTR = "data-image-preview";

function placeholder(preview: string, label: string) {
  const dom = document.createElement("div");
  dom.setAttribute("data-image-uploading", "");
  dom.setAttribute("role", "status");
  dom.setAttribute("aria-label", label);
  dom.contentEditable = "false";
  const img = dom.appendChild(document.createElement("img"));
  img.src = preview;
  img.alt = "";
  return dom;
}

const isImageBlock = (state: EditorState, pos: number | null) => pos !== null && state.doc.nodeAt(pos)?.type.name === "image_block";

/** The image block whose picker is open, if one is. */
export function imagePicker(state: EditorState): number | null {
  return imageKey.getState(state)?.picker ?? null;
}

/** Positions of images still uploading, each where its image will go. */
export function imageUploads(state: EditorState): number[] {
  return (
    imageKey
      .getState(state)
      ?.uploads.find()
      .map((d) => d.from) ?? []
  );
}

/** Open or close an image block's picker. */
export const setImagePicker = (tr: Transaction, pos: number | null) => tr.setMeta(imageKey, { picker: pos } satisfies Meta);

/**
 * Where an image block goes for a selection or a point: in place of an empty line (kept below it,
 * for the next words), or after the block the point is in.
 */
export function blockImagePoint(state: EditorState, pos: number): number | null {
  const type = state.schema.nodes.image_block;
  if (!type) return null;
  const $pos = state.doc.resolve(pos);
  let depth = $pos.depth;
  while (depth > 0 && !$pos.node(depth).isTextblock) depth--;
  if (depth === 0) return insertPoint(state.doc, pos, type);
  const empty = $pos.node(depth).content.size === 0;
  return insertPoint(state.doc, empty ? $pos.before(depth) : $pos.after(depth), type);
}

/**
 * Upload image files and put each in as a block where it was dropped or pasted, showing a
 * placeholder there meanwhile. Uses `defineImage`'s `upload`. A file that fails to upload leaves
 * nothing behind. Resolves when every file is in.
 */
export async function uploadImages(view: EditorView, files: Iterable<File>, { pos, alt = null }: { pos?: number; alt?: string | null } = {}): Promise<void> {
  const plugin = imageKey.getState(view.state);
  if (!plugin) return;
  const { upload, accept } = plugin.options;
  const images = [...files].filter(accept);
  const at = blockImagePoint(view.state, pos ?? view.state.selection.from);
  if (!images.length || at === null) return;
  const uploads = images.map((file) => ({ file, id: {}, pos: at, preview: URL.createObjectURL(file) }));
  view.dispatch(view.state.tr.setMeta(imageKey, { add: uploads.map(({ id, pos, preview }) => ({ id, pos, preview })) } satisfies Meta));
  await Promise.all(
    uploads.map(async ({ file, id, preview }) => {
      let src: string | null = null;
      try {
        src = await upload(file);
      } catch {
        // Nothing to show for a file that didn't upload; its placeholder goes.
      }
      if (view.isDestroyed) return URL.revokeObjectURL(preview);
      const state = imageKey.getState(view.state);
      const found = state?.uploads.find(undefined, undefined, (spec) => spec.id === id)[0];
      const tr = view.state.tr.setMeta(imageKey, { done: id } satisfies Meta);
      const type = view.state.schema.nodes.image_block!;
      // A placeholder whose place was deleted is a cancelled upload.
      if (found && src) tr.insert(found.from, type.create({ src, alt } satisfies Partial<ImageAttrs>));
      view.dispatch(tr);
      // The image draws from its own URL now; give the preview's memory back once it has.
      setTimeout(() => URL.revokeObjectURL(preview), 1000);
    }),
  );
}

/**
 * Upload a file as the image of the image block at `pos`: a replacement, or the first image of one
 * waiting for it. The block shows the file meanwhile (`data-image-uploading`, the file's preview
 * URL in `PREVIEW_ATTR`). Returns whether it took the new image.
 */
export async function replaceImage(view: EditorView, pos: number, file: File, { alt }: { alt?: string | null } = {}): Promise<boolean> {
  const plugin = imageKey.getState(view.state);
  if (!plugin || view.state.doc.nodeAt(pos)?.type.name !== "image_block" || !plugin.options.accept(file)) return false;
  const id = {};
  const preview = URL.createObjectURL(file);
  view.dispatch(view.state.tr.setMeta(imageKey, { add: [{ id, pos, preview, replace: true }] } satisfies Meta));
  let src: string | null = null;
  try {
    src = await plugin.options.upload(file);
  } catch {
    // The block keeps what it had.
  }
  if (view.isDestroyed) return false;
  const found = imageKey.getState(view.state)?.uploads.find(undefined, undefined, (spec) => spec.id === id)[0];
  const tr = view.state.tr.setMeta(imageKey, { done: id } satisfies Meta);
  if (found && src) {
    tr.setNodeAttribute(found.from, "src", src);
    if (alt !== undefined) tr.setNodeAttribute(found.from, "alt", alt);
  }
  view.dispatch(tr);
  setTimeout(() => URL.revokeObjectURL(preview), 1000);
  return !!(found && src);
}

/** A lone URL that names an image by its extension, or a `data:image` URL. */
export function isImageURL(text: string): boolean {
  const url = text.trim();
  if (/\s/.test(url)) return false;
  if (/^data:image\/[\w.+-]+[;,]/i.test(url)) return true;
  return /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)(?:[?#]\S*)?$/i.test(url);
}

function imageFiles(data: DataTransfer | null, accept: (file: File) => boolean): File[] {
  return data ? [...data.files].filter(accept) : [];
}

/** The plugin behind `defineImage`: uploads with placeholders, paste and drop of files, the picker's state. */
export function imagePlugin(options: ImageOptions = {}) {
  const resolved: Required<ImageOptions> = {
    upload: options.upload ?? readAsDataURL,
    accept: options.accept ?? isImageFile,
    uploadingLabel: options.uploadingLabel ?? "Uploading image",
  };
  return new Plugin<ImageState>({
    key: imageKey,
    state: {
      init: () => ({ options: resolved, uploads: DecorationSet.empty, picker: null }),
      apply(tr, prev, _old, state) {
        let { uploads, picker } = prev;
        if (tr.docChanged) {
          uploads = uploads.map(tr.mapping, tr.doc);
          if (picker !== null) {
            const mapped = tr.mapping.mapResult(picker, 1);
            picker = mapped.deleted ? null : mapped.pos;
          }
        }
        const meta = tr.getMeta(imageKey) as Meta | undefined;
        if (meta && "add" in meta) {
          uploads = uploads.add(
            tr.doc,
            meta.add.map(({ id, pos, preview, replace }) =>
              replace
                ? // The block itself shows the preview: its view reads it from these attributes.
                  Decoration.node(pos, pos + tr.doc.nodeAt(pos)!.nodeSize, { "data-image-uploading": "", [PREVIEW_ATTR]: preview }, { id })
                : Decoration.widget(pos, () => placeholder(preview, resolved.uploadingLabel), { id, side: 1, key: preview }),
            ),
          );
        } else if (meta && "done" in meta) {
          uploads = uploads.remove(uploads.find(undefined, undefined, (spec) => spec.id === meta.done));
        } else if (meta && "picker" in meta) {
          picker = meta.picker;
        }
        if (!isImageBlock(state, picker)) picker = null;
        return uploads === prev.uploads && picker === prev.picker ? prev : { options: resolved, uploads, picker };
      },
    },
    props: {
      decorations: (state) => imageKey.getState(state)?.uploads,
      handlePaste(view, event) {
        const data = event.clipboardData;
        if (!data || !view.state.schema.nodes.image_block) return false;
        // A copied web image comes with its HTML too: keep its URL rather than upload a copy.
        const html = data.getData("text/html");
        if (html && /<img[\s>]/i.test(html)) return false;
        const files = imageFiles(data, resolved.accept);
        if (files.length) {
          void uploadImages(view, files);
          return true;
        }
        // An image's address pasted on an empty line becomes the image; anywhere else it stays text.
        const text = data.getData("text/plain");
        const { $from, empty } = view.state.selection;
        if (!html && empty && $from.parent.isTextblock && !$from.parent.content.size && isImageURL(text)) {
          const at = blockImagePoint(view.state, $from.pos);
          if (at === null) return false;
          view.dispatch(view.state.tr.insert(at, view.state.schema.nodes.image_block.create({ src: text.trim() })).scrollIntoView());
          return true;
        }
        return false;
      },
      handleDrop(view, event, _slice, moved) {
        if (moved || !view.state.schema.nodes.image_block) return false;
        const files = imageFiles(event.dataTransfer, resolved.accept);
        if (!files.length) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void uploadImages(view, files, { pos: pos ?? view.state.selection.from });
        event.preventDefault();
        return true;
      },
    },
  });
}
