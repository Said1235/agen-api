import type { ReactNode } from "react";

export type RailState = "done" | "current" | "upcoming" | "exit";

/** One node of the lifecycle rail. Pure and shared by the app dossier and the public site preview. */
export function RailItem({ state, title, children }: { state: RailState; title: string; children: ReactNode }) {
  return (
    <li className="rail-item" data-state={state} aria-current={state === "current" ? "step" : undefined}>
      <span className="rail-dot" aria-hidden="true">
        {(state === "done" || state === "exit") && (
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#fff" strokeWidth="2.2"><path d="M2.5 6.8l2.7 2.7 5.3-6" /></svg>
        )}
      </span>
      <h3 className={`mb-1.5 text-xl leading-snug ${state === "upcoming" ? "text-ink-soft" : ""}`}>{title}</h3>
      <div className="max-w-[62ch] text-[16px]">{children}</div>
    </li>
  );
}
