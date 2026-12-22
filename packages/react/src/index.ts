export * as Editor from "./index.parts";
export {
  shallowEqual,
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
export {
  type MarkViewComponentProps,
  type NodeProps,
  type NodeViewComponentProps,
  useNodeProps,
} from "./components";
export { type DocRange, elementAnchor, lineAnchor, rangeAnchor, rectOf, type VirtualAnchor } from "./anchor";
export { type UseCopy, type UseCopyOptions, useCopy } from "./hooks";
export { type CloseOptions, defaultAction, keepFocus } from "./keep-focus";
// What a part of the app's own needs to agree with the library's: a key the IME has, and keys as `aria-keyshortcuts` writes them.
export { ariaKeyShortcuts, type FieldKeyEvent, fieldKeyDown, isComposingKey } from "./field-keys";
export { useIsomorphicLayoutEffect, useLatest } from "./hooks";
export { type SetRef, useMergedRef } from "./hooks";
export { PortalContainerProvider, type PortalContainerProviderProps, usePortalContainer } from "./portal";
export { type Say, usePhrase } from "./hooks";
export { useTextDirection } from "./hooks";
