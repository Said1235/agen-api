import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1200px] px-4 sm:px-8 ${className}`}>{children}</div>;
}

export function PageHeader({ title, lead }: { title: string; lead: string }) {
  return (
    <Container className="pb-8 pt-14 sm:pt-20">
      <h1 className="max-w-[20ch] text-[38px] leading-[1.08] sm:text-[56px]">{title}</h1>
      <p className="mt-5 max-w-[62ch] text-[18px] text-ink-soft">{lead}</p>
    </Container>
  );
}

export function Section({ id, title, lead, children, tint = false }: { id?: string; title: string; lead?: string; children: ReactNode; tint?: boolean }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className={tint ? "border-y border-line bg-paper" : ""}>
      <Container className="py-14 sm:py-20">
        <h2 id={id ? `${id}-h` : undefined} className="max-w-[24ch] text-[28px] leading-[1.15] sm:text-[39px]">{title}</h2>
        {lead && <p className="mt-4 max-w-[62ch] text-[18px] text-ink-soft">{lead}</p>}
        <div className="mt-10">{children}</div>
      </Container>
    </section>
  );
}

export const ctaPrimary = "inline-flex min-h-12 items-center justify-center rounded-md border border-petrol bg-petrol px-6 text-base font-semibold text-white hover:bg-[#184f52]";
export const ctaSecondary = "inline-flex min-h-12 items-center justify-center rounded-md border border-petrol bg-paper px-6 text-base font-semibold text-petrol hover:bg-mist";
