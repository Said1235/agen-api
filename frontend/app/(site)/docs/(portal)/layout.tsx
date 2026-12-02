import type { ReactNode } from "react";
import { DocsNav } from "@/components/docs/DocsNav";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-10 sm:px-8 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
        <details className="rounded-lg border border-line bg-paper lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 font-semibold">Documentation menu</summary>
          <div className="px-4 pt-2"><DocsNav /></div>
        </details>
        <div className="hidden lg:block"><DocsNav /></div>
      </aside>
      <article className="min-w-0">{children}</article>
    </div>
  );
}
