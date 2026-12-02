"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { utf8Bytes } from "@/lib/validation/bytes";

export function cx(...p: (string | false | null | undefined)[]): string {
  return p.filter(Boolean).join(" ");
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "quiet" };
export function Button({ variant = "primary", className, ...p }: BtnProps) {
  const base =
    "inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
  const styles = {
    primary: "border-petrol bg-petrol text-white hover:bg-[#184f52]",
    secondary: "border-petrol bg-paper text-petrol hover:bg-mist",
    danger: "border-brick bg-brick text-white hover:bg-[#8a3f35]",
    quiet: "border-transparent bg-transparent text-signal hover:bg-mist",
  }[variant];
  return <button type="button" className={cx(base, styles, className)} {...p} />;
}

export function Notice({ tone = "info", children, title }: { tone?: "info" | "warn" | "error"; children: ReactNode; title?: string }) {
  const t = {
    info: "border-line border-l-signal text-ink",
    warn: "border-amber border-l-amber text-amber-ink",
    error: "border-brick border-l-brick text-brick",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cx("rounded-md border border-l-4 bg-paper px-3 py-2.5 text-sm", t)}>
      {title && <p className="font-semibold">{title}</p>}
      <div>{children}</div>
    </div>
  );
}

export function TechValue({ value, label, head = 8, tail = 4 }: { value: string; label?: string; head?: number; tail?: number }) {
  const [copied, setCopied] = useState(false);
  const short = value.length > head + tail + 2 ? `${value.slice(0, head)}…${value.slice(-tail)}` : value;
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <span className="font-mono text-[14px]" title={value} aria-label={`${label ?? "Value"} ${value}`}>
        {short}
      </span>
      <button
        type="button"
        aria-label={`Copy ${label ?? "value"}`}
        className="rounded p-1 text-signal hover:bg-mist"
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? (
          <span className="text-xs font-semibold">Copied</span>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="5" y="5" width="9" height="9" rx="1.5" />
            <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" />
          </svg>
        )}
      </button>
    </span>
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-[13px] text-ink-soft">{hint}</p>}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-[13px] text-brick">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputCls =
  "w-full rounded-md border border-[#b9c7cd] bg-paper px-3 py-2.5 text-[15px] aria-[invalid=true]:border-brick";

export function ByteCounter({ value, max, id }: { value: string; max: number; id: string }) {
  const n = utf8Bytes(value);
  return (
    <p id={id} className={cx("mt-1 text-right text-[13px]", n > max ? "text-brick" : "text-ink-soft")}>
      {n.toLocaleString("en-US")} / {max.toLocaleString("en-US")} bytes
    </p>
  );
}

export type Tone = "petrol" | "brick" | "amber" | "slate" | "ink";
const TONE: Record<Tone, string> = {
  petrol: "text-petrol", brick: "text-brick", amber: "text-amber-ink", slate: "text-ink-soft", ink: "text-ink",
};
export function StatusMark({ tone, icon, children }: { tone: Tone; icon: "check" | "cross" | "dash" | "dot"; children: ReactNode }) {
  const p = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 2, "aria-hidden": true } as const;
  return (
    <span className={cx("inline-flex items-center gap-1.5 font-semibold", TONE[tone])}>
      {icon === "check" && <svg {...p}><path d="M3 8.5l3.2 3.2L13 4.5" /></svg>}
      {icon === "cross" && <svg {...p}><path d="M4 4l8 8M12 4l-8 8" /></svg>}
      {icon === "dash" && <svg {...p}><path d="M3.5 8h9" /></svg>}
      {icon === "dot" && <svg {...p}><circle cx="8" cy="8" r="3" /></svg>}
      {children}
    </span>
  );
}

/** Native <dialog>: focus trap, Escape and backdrop come from the platform. */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onClose={onClose}
      onCancel={onClose}
      className="m-auto w-[min(92vw,560px)] rounded-xl border border-line bg-paper p-0 shadow-xl"
    >
      {open && (
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <h2 id="modal-title" className="mb-3 text-[25px] leading-tight">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
