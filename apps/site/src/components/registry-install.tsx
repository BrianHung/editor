import { PackageManagers } from "@brianhung/docs-ui";
import Link from "next/link";
import { registryDoc, registryInstall, registryNeeds, registryShadcn } from "@/docs/registry";

/** A Manual tab's install step: every package `items` and the registry items they need import. */
export function RegistryInstall({ items }: { items: string }) {
  return <PackageManagers install={registryInstall(items)} />;
}

/** The registry items `items` needs besides themselves, each linked to its page, and the shadcn/ui components it composes. */
export function RegistryNeeds({ items }: { items: string }) {
  const needs = registryNeeds(items);
  const shadcn = registryShadcn(items);
  return (
    <>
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
