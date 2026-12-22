import { AttrTable } from "@brianhung/docs-ui";
import { phraseRows } from "@/docs/props";

/** Every phrase there is to translate, and the package or component it comes from, read from their sources. */
export function PhraseTable() {
  return <AttrTable head={["Phrase", "From"]} rows={phraseRows} />;
}
