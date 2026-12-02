"use client";

import type { EvidenceItem, EvidenceKind } from "@/lib/contracts/types";
import type { FieldErrors } from "@/lib/validation/validate";
import { utf8Bytes } from "@/lib/validation/bytes";
import { Button, Notice, inputCls } from "./ui";

const KIND_LABEL: Record<EvidenceKind, string> = {
  TEXT: "Text",
  STRUCTURED: "Structured data",
  CONTENT_HASH: "Content hash",
  ARTIFACT: "Artifact description",
  EXTERNAL_REFERENCE: "External reference",
};

export function kindLabel(k: string): string {
  return KIND_LABEL[k as EvidenceKind] ?? k;
}

interface Props {
  items: EvidenceItem[];
  onChange: (items: EvidenceItem[]) => void;
  kinds: readonly EvidenceKind[];
  /** Prefix for generated ids, so executor ids and challenge ids are easy to tell apart. */
  idPrefix: string;
  maxItems: number;
  errors: FieldErrors;
  heading: string;
}

export function EvidenceEditor({ items, onChange, kinds, idPrefix, maxItems, errors, heading }: Props) {
  const first = kinds[0];
  const add = () => {
    if (!first || items.length >= maxItems) return;
    let n = items.length + 1;
    while (items.some((i) => i.id === `${idPrefix}${n}`)) n++;
    onChange([...items, { id: `${idPrefix}${n}`, kind: first, content: "" }]);
  };
  const patch = (i: number, p: Partial<EvidenceItem>) => onChange(items.map((it, idx) => (idx === i ? { ...it, ...p } : it)));
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-sm font-semibold">{heading}</legend>
      <p className="mb-3 text-[13px] text-ink-soft">
        Evidence is text. Files are not uploaded: describe an artifact or paste its hash. Up to {maxItems} items.
      </p>
      <ul className="m-0 grid list-none gap-3 p-0">
        {items.map((it, i) => (
          <li key={i} className="rounded-md border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
              <div>
                <label htmlFor={`${idPrefix}-id-${i}`} className="mb-1 block text-[13px] font-semibold">Id</label>
                <input id={`${idPrefix}-id-${i}`} className={`${inputCls} font-mono text-sm`} value={it.id} aria-invalid={!!errors[`evidence.${i}.id`]}
                  onChange={(e) => patch(i, { id: e.target.value })} />
              </div>
              <div>
                <label htmlFor={`${idPrefix}-kind-${i}`} className="mb-1 block text-[13px] font-semibold">Kind</label>
                <select id={`${idPrefix}-kind-${i}`} className={inputCls} value={it.kind} onChange={(e) => patch(i, { kind: e.target.value as EvidenceKind })}>
                  {kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                </select>
              </div>
            </div>
            <label htmlFor={`${idPrefix}-c-${i}`} className="mb-1 mt-3 block text-[13px] font-semibold">Content</label>
            <textarea id={`${idPrefix}-c-${i}`} rows={3} className={inputCls} value={it.content} aria-invalid={!!errors[`evidence.${i}.content`]}
              onChange={(e) => patch(i, { content: e.target.value })} />
            <p className="mt-1 text-right text-[13px] text-ink-soft">{utf8Bytes(it.content).toLocaleString("en-US")} bytes</p>
            {it.kind === "EXTERNAL_REFERENCE" && (
              <div className="mt-2"><Notice tone="warn">Saved as a reference only. AgentCall does not open or check this link.</Notice></div>
            )}
            {(["id", "kind", "content"] as const).map((f) => errors[`evidence.${i}.${f}`] && (
              <p key={f} role="alert" className="mt-1 text-[13px] text-brick">{errors[`evidence.${i}.${f}`]}</p>
            ))}
            <div className="mt-2"><Button variant="quiet" onClick={() => onChange(items.filter((_, idx) => idx !== i))}>Remove item</Button></div>
          </li>
        ))}
      </ul>
      {(errors.evidence || errors.evidenceTotal) && <p role="alert" className="mt-2 text-[13px] text-brick">{errors.evidence ?? errors.evidenceTotal}</p>}
      <div className="mt-3"><Button variant="secondary" onClick={add} disabled={items.length >= maxItems}>Add evidence</Button></div>
    </fieldset>
  );
}
