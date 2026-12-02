"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOC_GROUPS, DOC_NAV } from "@/lib/docs/nav";

export function DocsNav() {
  const path = usePathname();
  const items = (group: string) => [
    ...DOC_NAV.filter((p) => p.group === group).map((p) => ({ href: p.slug === "introduction" ? "/docs" : `/docs/${p.slug}`, label: p.title })),
    ...(group === "Reference" ? [{ href: "/docs/api-reference", label: "API reference (interactive)" }] : []),
  ];
  return (
    <nav aria-label="Documentation" className="text-[15px]">
      {DOC_GROUPS.map((g) => (
        <div key={g} className="mb-6">
          <p className="mb-1.5 text-[13px] font-semibold text-ink-soft">{g}</p>
          <ul className="m-0 list-none p-0">
            {items(g).map((i) => {
              const active = path === i.href;
              return (
                <li key={i.href}>
                  <Link href={i.href} aria-current={active ? "page" : undefined}
                    className={`flex min-h-10 items-center border-l-2 px-3 ${active ? "border-petrol bg-paper font-semibold text-petrol" : "border-line text-ink-soft hover:border-ink hover:text-ink"}`}>
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
