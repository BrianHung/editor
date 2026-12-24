import { basicSetup } from "@editor-components/basic";
import { Compartment, phrases, union } from "@editor-components/core";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor, useCompartment } from "@editor-components/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

/** What changes with the language: its phrases, and the placeholder the app passes in. */
const language = Compartment.define("language");

const LANGUAGES = {
  en: {
    name: "English",
    label: "Page text",
    extension: union(phrases.of({}), placeholder({ text: "Type / for blocks" })),
  },
  de: {
    name: "Deutsch",
    label: "Seitentext",
    extension: union(
      phrases.of({
        "Basic blocks": "Grundblöcke",
        "Heading 1": "Überschrift 1",
        "Heading 2": "Überschrift 2",
        "Heading 3": "Überschrift 3",
        "Heading 4": "Überschrift 4",
        "Bulleted list": "Aufzählung",
        "Numbered list": "Nummerierte Liste",
        "To-do list": "Aufgabenliste",
        "Toggle list": "Aufklappliste",
        Quote: "Zitat",
        "Type to search": "Zum Suchen tippen",
        "No results": "Keine Ergebnisse",
      }),
      placeholder({ text: "/ für Blöcke eingeben" }),
    ),
  },
};
type Language = keyof typeof LANGUAGES;
const IDS: Language[] = ["en", "de"];

const extension = union(basicSetup(), editorText, language.of(LANGUAGES.en.extension));

/** Swaps the language's extension into the compartment, in a transaction, while it is mounted. */
function LanguageExtension({ lang }: { lang: Language }) {
  useCompartment(language, LANGUAGES[lang].extension);
  return null;
}

export function LanguageSwitchDemo() {
  const [lang, setLang] = useState<Language>("en");
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <div className="flex gap-2">
        {IDS.map((id) => (
          <Button key={id} size="sm" variant={id === lang ? "secondary" : "ghost"} aria-pressed={id === lang} onClick={() => setLang(id)}>
            {LANGUAGES[id].name}
          </Button>
        ))}
      </div>
      <Editor.Root extension={extension} defaultContent="<p></p>">
        <LanguageExtension lang={lang} />
        {/* A label is a prop, not a phrase: the app passes it in the language it shows. */}
        <Editor.Content aria-label={LANGUAGES[lang].label} className="min-h-24 pl-8" />
        <SlashMenu />
      </Editor.Root>
    </div>
  );
}
