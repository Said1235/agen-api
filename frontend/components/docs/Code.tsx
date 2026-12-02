"use client";

import { useState } from "react";

/** Dark code panel with a copy button. Horizontal scroll stays inside the block; never the page. */
export function Code({ code, lang = "bash", title }: { code: string; lang?: string; title?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <figure className="my-5 overflow-hidden rounded-lg border border-[#2a3f4a] bg-[#14232b] text-[#e6eef1]">
      <figcaption className="flex min-h-10 items-center justify-between gap-3 border-b border-[#2a3f4a] px-4 text-[13px] text-[#9fb4bd]">
        <span>{title ?? lang}</span>
        <button
          type="button"
          className="min-h-8 rounded px-2 font-semibold text-[#cfe3ea] hover:bg-[#1f3440]"
          onClick={() => { void navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}
          aria-label={`Copy ${title ?? lang} code`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </figcaption>
      <pre className="m-0 max-h-[34rem] overflow-auto p-4 text-[13.5px] leading-relaxed" tabIndex={0}><code className="font-mono">{code}</code></pre>
    </figure>
  );
}
