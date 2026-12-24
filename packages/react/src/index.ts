export * as Editor from "./index.parts";
export {
  type UseKeymapOptions,
  useCommand,
  useCommandEffect,
  useCompartment,
  useEditable,
  useEditorState,
  useEditorView,
  useEffectListener,
  useExtension,
  useFocusChange,
  useKeymap,
  useMode,
} from "./hooks";
export { useEditorDispatch } from "./dispatcher";
export { ownedView, type ViewComponents, viewComponentsOf } from "./views";
export {
  type MarkViewComponentProps,
  type NodeProps,
  type NodeViewComponentProps,
  useNodeProps,
} from "./components";
export { type DocRange, elementAnchor, lineAnchor, rangeAnchor, rectOf, type VirtualAnchor } from "./anchor";
export { type UseCopy, type UseCopyOptions, useCopy } from "./hooks";
export { type CloseOptions, keepFocus, type PreventableEvent, preventEditorHandler } from "./keep-focus";
// What a part of the app's own needs to agree with the library's: a key the IME has, and keys as `aria-keyshortcuts` writes them.
export { ariaKeyShortcuts, type FieldKeyEvent, fieldKeyDown, isComposingKey } from "./field-keys";
export { PortalContainerProvider, type PortalContainerProviderProps, usePortalContainer } from "./portal";
export { type Phrase, usePhrase } from "./hooks";
export { joinProps, useNodeAttributes, useNodeParts, withStyle } from "./attributes";
export type { PartDataAttributes, PartProps, PartState, RenderProp } from "./part";
export { useTextDirection } from "./hooks";
