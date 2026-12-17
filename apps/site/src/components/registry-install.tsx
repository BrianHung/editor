import { PackageManagers } from "@brianhung/docs-ui";
import Link from "next/link";
import { registryInstall, registryNeeds, registryShadcn } from "@/docs/registry";
import { DOC_FOR_ITEM } from "@/docs/items";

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
          {needs.map((name, i) => (
            <span key={name}>
              {i ? ", " : ""}
              <Link href={`/docs/${DOC_FOR_ITEM[name] ?? name}/`}>
                <code>{name}</code>
              </Link>
            </span>
          ))}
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
