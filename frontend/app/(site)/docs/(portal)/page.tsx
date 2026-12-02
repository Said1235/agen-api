import type { Metadata } from "next";
import { bySlug } from "@/lib/docs/pages";
import { DocView } from "./DocView";

export const metadata: Metadata = { title: "Documentation" };

export default function DocsIndex() {
  return <DocView page={bySlug("introduction")!} />;
}
