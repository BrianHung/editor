import { PackageManagers } from "@brianhung/docs-ui";
import Link from "next/link";
import { registryInstall, registryNeeds } from "@/docs/registry";
import { DOC_FOR_ITEM } from "@/docs/items";

/** A Manual tab's install step: every package `items` and the registry items they need import. */
export function RegistryInstall({ items }: { items: string }) {
  return <PackageManagers install={registryInstall(items)} />;
}

/** The registry items `items` needs besides themselves, each linked to its page. */
export function RegistryNeeds({ items }: { items: string }) {
  const needs = registryNeeds(items);
  if (!needs.length) return null;
  return (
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
  );
}
