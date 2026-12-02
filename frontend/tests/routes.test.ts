import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    if (f === "node_modules" || f === ".next") continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(join(root, "app")).concat(walk(join(root, "components")));
const routes = walk(join(root, "app"))
  .filter((f) => f.endsWith("/page.tsx"))
  .map((f) => "/" + relative(join(root, "app"), f).replace(/\/?page\.tsx$/, "").split("/").filter((s) => !/^\(.*\)$/.test(s)).join("/"))
  .map((r) => (r === "/" ? "/" : r.replace(/\/$/, "")));
const toRegex = (r: string) => new RegExp("^" + r.replace(/\[[^\]]+\]/g, "[^/]+") + "$");

describe("routes and links", () => {
  it("defines the public site and application routes", () => {
    for (const r of ["/", "/how-it-works", "/protocol", "/faq", "/docs", "/docs/[slug]", "/docs/api-reference", "/app", "/app/create", "/app/recovery", "/app/commitments/[id]"]) expect(routes, r).toContain(r);
  });
  it("every internal link points to an existing route", () => {
    const bad: string[] = [];
    for (const f of files.filter((x) => x.endsWith(".tsx"))) {
      const text = readFileSync(f, "utf8");
      const hrefs = [
        ...text.matchAll(/href=\{?"(\/[^"#?]*)"/g), ...text.matchAll(/href: "(\/[^"#?]*)"/g),
        ...text.matchAll(/href=\{`(\/[^`#?]*)`/g), ...text.matchAll(/push\(`(\/[^`]*)`/g),
      ].map((m) => m[1]!.replace(/\$\{[^}]*\}/g, "x"));
      for (const h of hrefs) {
        // API links point at Route Handlers, not pages.
        if (h.startsWith("/api/")) { if (!existsSync(join(root, "app", h, "route.ts"))) bad.push(`${relative(root, f)} -> ${h}`); continue; }
        if (!routes.some((r) => toRegex(r).test(h))) bad.push(`${relative(root, f)} -> ${h}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("has no leftover links to the old route layout", () => {
    for (const f of files) {
      const t = readFileSync(f, "utf8");
      expect(t.includes('"/c/') || t.includes("`/c/") || t.includes('"/new"'), f).toBe(false);
    }
  });
  it("the application never sends data to a third party", () => {
    for (const f of files.filter((x) => !x.includes("/api/"))) expect(/(?<![A-Za-z])fetch\(|XMLHttpRequest|sendBeacon|analytics|gtag/i.test(readFileSync(f, "utf8")), f).toBe(false);
  });
});
