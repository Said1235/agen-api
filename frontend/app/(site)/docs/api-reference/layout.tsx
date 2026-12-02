import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "API reference" };

export default function ReferenceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <p className="m-0 border-b border-line bg-paper px-4 py-2 text-sm sm:px-8">
        Generated from <code className="font-mono">/api/v1/openapi.json</code>. <Link className="text-signal underline" href="/docs">Back to the documentation</Link>
      </p>
      {children}
    </>
  );
}
