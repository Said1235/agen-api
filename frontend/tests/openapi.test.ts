import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "@/lib/server/openapi";
import { POST as preparePOST } from "@/app/api/v1/transactions/prepare/route";
import { call } from "./helpers/api";

const spec = buildOpenApi() as unknown as { paths: Record<string, Record<string, { operationId: string; responses: Record<string, unknown> }>>; components: { schemas: Record<string, { enum?: string[]; oneOf?: { example: unknown }[] }> } };
const root = fileURLToPath(new URL("../app/api/v1", import.meta.url));

function routeFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) routeFiles(p, out); else if (f === "route.ts") out.push(p);
  }
  return out;
}

describe("OpenAPI 3.1 specification", () => {
  it("is a valid OpenAPI 3.1 document", async () => {
    const res = await validate(spec as never);
    expect(res.errors ?? []).toEqual([]);
    expect(res.valid).toBe(true);
    expect((spec as unknown as { openapi: string }).openapi).toBe("3.1.0");
  });
  it("documents exactly the endpoints and methods the code implements", () => {
    const implemented: string[] = [];
    for (const f of routeFiles(root)) {
      const rel = "/api/v1/" + relative(root, f).replace(/\/?route\.ts$/, "").replace(/\[([^\].]+)\]/g, "{$1}");
      if (rel.includes("[...") || rel.includes("openapi.json")) continue;
      const src = readFileSync(f, "utf8");
      const real = ["GET", "POST"].filter((m) => new RegExp(`export const ${m} = handle\\(`).test(src));
      for (const m of real) implemented.push(`${m} ${rel.replace(/\/$/, "")}`);
    }
    const documented = Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`));
    expect(documented.sort()).toEqual(implemented.sort());
  });
  it("every operation has an id, and an error response for failures", () => {
    const ids = new Set<string>();
    for (const [p, ops] of Object.entries(spec.paths)) for (const [m, op] of Object.entries(ops)) {
      expect(op.operationId, `${m} ${p}`).toBeTruthy();
      expect(ids.has(op.operationId), op.operationId).toBe(false);
      ids.add(op.operationId);
      expect(Object.keys(op.responses).some((c) => Number(c) >= 400), `${m} ${p}`).toBe(true);
    }
  });
  it("the ErrorCode enum equals the codes the server can return", () => {
    const src = readFileSync(fileURLToPath(new URL("../lib/server/http.ts", import.meta.url)), "utf8");
    const block = /export type ApiErrorCode =([\s\S]*?);/.exec(src)![1]!;
    const codes = [...block.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!).sort();
    expect([...(spec.components.schemas.ErrorCode!.enum ?? [])].sort()).toEqual(codes);
  });
  it("every documented prepare example is accepted by the real endpoint", async () => {
    const variants = spec.components.schemas.PrepareRequest!.oneOf!;
    expect(variants.length).toBe(8);
    for (const v of variants) {
      const body = { ...(v.example as Record<string, unknown>), checkState: false };
      const r = await call(preparePOST, "/x", { body });
      expect(r.status, JSON.stringify(v.example).slice(0, 80)).toBe(200);
      expect(r.json.data.method).toBe((v.example as { method: string }).method);
    }
  });
  it("is served as JSON by its route", async () => {
    const { GET } = await import("@/app/api/v1/openapi.json/route");
    const res = GET();
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(((await res.json()) as { openapi: string }).openapi).toBe("3.1.0");
  });
});
