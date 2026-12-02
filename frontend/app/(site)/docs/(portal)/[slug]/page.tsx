import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DOC_PAGES, bySlug } from "@/lib/docs/pages";
import { DocView } from "../DocView";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOC_PAGES.filter((p) => p.slug !== "introduction").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = bySlug((await params).slug);
  return { title: p?.title ?? "Documentation", description: p?.summary };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const page = bySlug((await params).slug);
  if (!page) notFound();
  return <DocView page={page} />;
}
