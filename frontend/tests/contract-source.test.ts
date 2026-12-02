import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LIMIT_KEYS, VIEW_INTERFACE, WRITE_INTERFACE } from "@/lib/contracts/interface";
import { DOCUMENTED_LIMITS } from "@/lib/contracts/limits";
import { COMMITMENT_STATUSES, CRITERION_OUTCOMES, EVIDENCE_KINDS, OVERALL_OUTCOMES } from "@/lib/contracts/types";
import { REASON_WORDING, LIMITATION_WORDING } from "@/lib/wording";

/** Tests against the REAL contract source (contracts/agent_recall.py in this repository). */
const src = readFileSync(fileURLToPath(new URL("../../contracts/agent_recall.py", import.meta.url)), "utf8");

function publicMethods(): Record<string, { kind: string; params: string[] }> {
  const out: Record<string, { kind: string; params: string[] }> = {};
  const re = /@gl\.public\.(write|view)\s*\n\s*def (\w+)\(\s*self,?([^)]*)\)/g;
  for (const m of src.matchAll(re)) {
    const params = (m[3] ?? "").split(",").map((p) => p.trim()).filter(Boolean).map((p) => p.split(":")[0]!.trim());
    out[m[2]!] = { kind: m[1]!, params };
  }
  return out;
}
const constant = (name: string): string | undefined => new RegExp(`^${name} = (.+)$`, "m").exec(src)?.[1]?.trim();

describe("frontend interface equals the real contract", () => {
  const methods = publicMethods();
  it("exposes exactly the 8 writes and 6 views this app implements", () => {
    const writes = Object.keys(methods).filter((n) => methods[n]!.kind === "write").sort();
    const views = Object.keys(methods).filter((n) => methods[n]!.kind === "view").sort();
    expect(writes).toEqual(Object.keys(WRITE_INTERFACE).sort());
    expect(views).toEqual(Object.keys(VIEW_INTERFACE).sort());
  });
  it("matches every write's parameter names and order", () => {
    for (const [name, spec] of Object.entries(WRITE_INTERFACE)) {
      expect(methods[name]?.params, name).toEqual((spec as readonly (readonly [string, string])[]).map((x) => x[0]));
    }
  });
  it("matches every view's parameter names and order", () => {
    for (const [name, params] of Object.entries(VIEW_INTERFACE)) expect(methods[name]?.params, name).toEqual([...params]);
  });
});

describe("limits equal the contract's constants and keys", () => {
  it("every LIMIT_KEYS entry is returned by get_limits and equals the documented fallback", () => {
    for (const [front, key] of Object.entries(LIMIT_KEYS)) {
      const c = key.toUpperCase();
      expect(src, key).toContain(`"${key}": ${c}`);
      expect(Number(constant(c)), c).toBe(DOCUMENTED_LIMITS[front as keyof typeof LIMIT_KEYS]);
    }
  });
});

describe("vocabularies equal the contract's", () => {
  it("statuses", () => {
    const found = [...src.matchAll(/^STATUS_\w+ = "(\w+)"$/gm)].map((m) => m[1]!).sort();
    expect(found).toEqual([...COMMITMENT_STATUSES].sort());
  });
  it("evidence kinds, outcomes and overall outcomes", () => {
    const tuple = (name: string) => [...(new RegExp(`^${name} = \\(([^)]*)\\)`, "m").exec(src)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]!);
    expect(tuple("EVIDENCE_KINDS")).toEqual([...EVIDENCE_KINDS]);
    expect(tuple("OUTCOMES")).toEqual([...CRITERION_OUTCOMES]);
    expect(tuple("OVERALL_OUTCOMES")).toEqual([...OVERALL_OUTCOMES]);
  });
  it("every reason code and limitation has user-facing wording", () => {
    const block = /^REASONS_BY_OUTCOME = \{([\s\S]*?)^\}/m.exec(src)?.[1] ?? "";
    const codes = [...block.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!).filter((c) => !["MET", "NOT_MET", "INDETERMINATE"].includes(c));
    expect(codes.length).toBe(8);
    for (const c of codes) expect(REASON_WORDING[c], c).toBeTruthy();
    const lim = /^LIMITATIONS = \(([^)]*)\)/m.exec(src)?.[1] ?? "";
    for (const m of lim.matchAll(/"(\w+)"/g)) expect(LIMITATION_WORDING[m[1]!], m[1]).toBeTruthy();
  });
  it("schema version is 1 and adjudication evaluates every criterion (E12)", () => {
    expect(constant("SCHEMA_VERSION")).toBe("1");
    expect(src).toContain('"criteria": criteria,');
  });
});
