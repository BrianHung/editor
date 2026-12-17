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
export { type UseCopy, type UseCopyOptions, useCopy } from "./copy";
export { type CloseOptions, defaultAction, keepFocus } from "./keep-focus";
export { type FieldKeyEvent, fieldKeyDown } from "./field-keys";
// What a part of the app's own needs from core to agree with the library's: a key the IME has, and keys as `aria-keyshortcuts` writes them.
export { ariaKeyShortcuts, isComposingKey } from "@editor-components/core/internal";
export { useIsomorphicLayoutEffect, useLatest } from "./layout-effect";
export { type SetRef, useMergedRef } from "./merged-ref";
export { PortalContainerProvider, type PortalContainerProviderProps, usePortalContainer } from "./portal";
export { type Say, usePhrase } from "./phrase";
export { useTextDirection } from "./direction";
