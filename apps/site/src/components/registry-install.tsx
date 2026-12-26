import { Code, PackageManagers } from "@brianhung/docs-ui";
import Link from "next/link";
import { registryCss, registryDoc, registryInstall, registryNeeds, registryShadcn } from "@/docs/registry";

/** A Manual tab's install step: every package `items` and the registry items they need import. */
export function RegistryInstall({ items }: { items: string }) {
  return <PackageManagers install={registryInstall(items)} />;
}

/** What `items` add to the app's CSS file, as `shadcn add` writes it; nothing when they add none. */
export function RegistryCss({ items }: { items: string }) {
  const css = registryCss(items);
  return css ? (
    <>
      <p>
        Add its CSS to your CSS file, an <code>@import</code> beside your others and the rest after them:
      </p>
      <Code title="app/globals.css" lang="css">
        {css}
      </Code>
    </>
  ) : null;
}

/**
 * The registry items `items` needs besides themselves, each linked to its page, the shadcn/ui
 * components it composes, and the CSS the CLI would add to the app's CSS file.
 */
export function RegistryNeeds({ items }: { items: string }) {
  const needs = registryNeeds(items);
  const shadcn = registryShadcn(items);
  return (
    <>
      <RegistryCss items={items} />
      {!!needs.length && (
        <p>
          Add the items it needs the same way:{" "}
          {needs.map((name, i) => {
            const doc = registryDoc(name);
            return (
              <span key={name}>
                {i ? ", " : ""}
                {doc ? (
                  <Link href={doc}>
                    <code>{name}</code>
                  </Link>
                ) : (
                  <code>{name}</code>
                )}
              </span>
            );
          })}
          .
        </p>
      )}
      {!!shadcn.length && (
        <p>
          It builds on your shadcn/ui components: <code>npx shadcn@latest add {shadcn.join(" ")}</code>.
        </p>
      )}
    </>
  );
}
