import { type ReactElement, useRef } from "react";
import { useComposer } from "@/components/message-composer";

/** A hidden file input whose files go to the box's tray, and what opens it: for a host's attach button or menu item. */
export function useFilePicker(): [open: () => void, input: ReactElement] {
  const { addFiles } = useComposer();
  const input = useRef<HTMLInputElement>(null);
  return [
    () => input.current?.click(),
    <input
      key="picker"
      ref={input}
      type="file"
      multiple
      hidden
      onChange={(e) => {
        addFiles(e.target.files ?? []);
        e.target.value = "";
      }}
    />,
  ];
}
