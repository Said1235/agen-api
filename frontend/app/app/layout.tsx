import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "../providers";
import { TopBar } from "@/components/TopBar";

export const metadata: Metadata = { title: "Application" };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <TopBar />
      <main id="main" className="mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </Providers>
  );
}
