import type { ReactNode } from "react";

export const H2 = ({ children, id }: { children: ReactNode; id?: string }) => <h2 id={id} className="mb-3 mt-12 scroll-mt-24 text-[28px] leading-tight">{children}</h2>;
export const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 mt-8 text-xl">{children}</h3>;
export const P = ({ children }: { children: ReactNode }) => <p className="my-3 max-w-[68ch] text-[16.5px] leading-relaxed text-ink-soft">{children}</p>;
export const Ul = ({ children }: { children: ReactNode }) => <ul className="my-3 max-w-[68ch] list-disc pl-5 text-[16.5px] leading-relaxed text-ink-soft [&>li]:mt-1.5">{children}</ul>;
export const Ic = ({ children }: { children: ReactNode }) => <code className="rounded bg-[#e6edf0] px-1.5 py-0.5 font-mono text-[14px] text-ink">{children}</code>;

const TONES = { info: "border-l-signal", warn: "border-l-amber", danger: "border-l-brick" } as const;
export function Callout({ title, tone = "info", children }: { title: string; tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <aside className={`my-6 max-w-[68ch] rounded-md border border-line border-l-4 bg-paper px-4 py-3 ${TONES[tone]}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-1 text-[15.5px] leading-relaxed text-ink-soft">{children}</div>
    </aside>
  );
}

export function Endpoint({ method, path, children }: { method: "GET" | "POST"; path: string; children?: ReactNode }) {
  return (
    <div className="my-4 rounded-lg border border-line bg-paper p-4">
      <p className="m-0 flex flex-wrap items-center gap-3">
        <span className={`rounded px-2 py-0.5 font-mono text-[13px] font-semibold text-white ${method === "GET" ? "bg-petrol" : "bg-signal"}`}>{method}</span>
        <code className="break-all font-mono text-[14.5px]">{path}</code>
      </p>
      {children && <div className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">{children}</div>}
    </div>
  );
}

/** Responsive table: scrolls inside its own container. */
export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="my-5 max-w-full overflow-x-auto rounded-lg border border-line bg-paper">
      <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
        <thead><tr>{head.map((h) => <th key={h} className="border-b border-line bg-mist px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-t border-line px-3 py-2 align-top text-ink-soft">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
