import Link from "next/link";
import { DOC_PAGES, type DocPage } from "@/lib/docs/pages";

export function DocView({ page }: { page: DocPage }) {
  const i = DOC_PAGES.findIndex((p) => p.slug === page.slug);
  const prev = DOC_PAGES[i - 1];
  const next = DOC_PAGES[i + 1];
  const href = (s: string) => (s === "introduction" ? "/docs" : `/docs/${s}`);
  return (
    <>
      <p className="m-0 text-sm text-ink-soft">{page.group}</p>
      <h1 className="mt-1 text-[36px] leading-[1.1] sm:text-[48px]">{page.title}</h1>
      <p className="mt-3 max-w-[60ch] text-[18px] text-ink-soft">{page.summary}</p>
      <div className="mt-6">{page.body()}</div>
      <nav aria-label="Pagination" className="mt-14 flex flex-wrap justify-between gap-3 border-t border-line pt-6 text-[15px]">
        {prev ? <Link className="text-signal underline" href={href(prev.slug)}>Previous: {prev.title}</Link> : <span />}
        {next ? <Link className="text-signal underline" href={href(next.slug)}>Next: {next.title}</Link> : <span />}
      </nav>
    </>
  );
}
