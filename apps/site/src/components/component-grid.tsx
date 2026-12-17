import Link from "next/link";
import { COMPONENTS } from "@/lib/source";

/** The Components page: every component's page, from the sidebar's Components group. */
export function ComponentGrid() {
  return (
    <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-x-8 lg:gap-x-16 lg:gap-y-6">
      {COMPONENTS.map((link) => (
        <Link key={link.id} href={link.href} className="inline-flex items-center gap-2 text-lg font-medium underline-offset-4 hover:underline md:text-base">
          {link.title}
        </Link>
      ))}
    </div>
  );
}
