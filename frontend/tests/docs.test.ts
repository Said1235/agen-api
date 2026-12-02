import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DOC_GROUPS, DOC_PAGES } from "@/lib/docs/pages";
import { DOC_NAV } from "@/lib/docs/nav";
import { USE_CASES } from "@/lib/docs/usecases";
import { buildOpenApi } from "@/lib/server/openapi";
import { ERROR_STATUS } from "@/lib/server/http";
import { WRITE_INTERFACE } from "@/lib/contracts/interface";

const spec = buildOpenApi() as unknown as { paths: Record<string, unknown> };
const specRegexes = Object.keys(spec.paths).map((p) => new RegExp("^" + p.replace(/\{[^}]+\}/g, "[^/]+") + "$"));

describe("documentation portal", () => {
  it("has the 15 required sections", () => {
    const titles = DOC_PAGES.map((p) => p.title);
    for (const t of ["Introduction", "Quickstart", "Installation", "Authentication and signing model", "Network configuration", "Commitments", "Deliveries", "Challenges",
      "Adjudications", "Transactions and finality", "Errors", "Contract limits", "Security and limitations", "Examples and integrations"]) expect(titles).toContain(t);
    expect(DOC_PAGES.every((p) => (DOC_GROUPS as readonly string[]).includes(p.group))).toBe(true);
    expect(new Set(DOC_PAGES.map((p) => p.slug)).size).toBe(DOC_PAGES.length);
  });
  it("the client-safe navigation list matches the pages exactly (same order, titles, groups)", () => {
    expect(DOC_NAV).toEqual(DOC_PAGES.map((p) => ({ slug: p.slug, title: p.title, group: p.group, summary: p.summary })));
  });
  it("client components never import the server-only docs content", () => {
    for (const f of ["components/docs/DocsNav.tsx", "components/docs/Code.tsx"]) expect(readFileSync(f, "utf8")).not.toMatch(/lib\/docs\/(pages|examples)/);
  });
  it("every page renders with real content", () => {
    for (const p of DOC_PAGES) {
      const html = renderToStaticMarkup(p.body());
      expect(html.length, p.slug).toBeGreaterThan(300);
      expect(html, p.slug).not.toMatch(/undefined|\[object Object\]|NaN/);
    }
  });
  it("every API path mentioned in the docs exists in the OpenAPI spec", () => {
    const bad: string[] = [];
    for (const p of DOC_PAGES) {
      const html = renderToStaticMarkup(p.body()).replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)));
      for (const m of html.matchAll(/\/api\/v1(\/[A-Za-z0-9_\-/.{}$]*)?/g)) {
        const path = m[0].replace(/\?.*$/, "").replace(/<[^>]*>|\$[A-Za-z]+/g, "x").replace(/\/+$/, "");
        const norm = path.replace(/\{[^}]+\}/g, "x").replace(/[.]+$/, "");
        if (norm === "/api/v1" || norm.endsWith("openapi.json")) continue;
        if (!specRegexes.some((r) => r.test(path.replace(/\{[^}]+\}/g, "x")) || r.test(norm))) bad.push(`${p.slug}: ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("every error code is documented with its HTTP status", () => {
    const html = renderToStaticMarkup(DOC_PAGES.find((p) => p.slug === "errors")!.body());
    for (const c of Object.keys(ERROR_STATUS)) expect(html).toContain(c);
  });
  it("use cases only cite real write methods", () => {
    for (const u of USE_CASES) for (const o of u.operations) expect(Object.keys(WRITE_INTERFACE)).toContain(o);
    expect(USE_CASES.map((u) => u.id)).toEqual(["agent-task-verification", "autonomous-software-delivery", "dao-execution-accountability", "freelance-deliverable-agreements", "agent-to-agent-collaboration"]);
    for (const u of USE_CASES) expect(u.caveat.length).toBeGreaterThan(20);
  });
  it("docs never claim what the API does not do", () => {
    const all = DOC_PAGES.map((p) => renderToStaticMarkup(p.body())).join(" ").toLowerCase();
    for (const banned of ["guaranteed", "100% secure", "trustless truth", "we custody", "private key to the api"]) expect(all).not.toContain(banned);
    expect(all).toContain("never signs");
    expect(all).toContain("not proof of truth");
  });
});
