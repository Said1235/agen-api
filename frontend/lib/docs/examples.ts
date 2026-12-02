import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Reads a runnable example at build time so the docs can never drift from the code that is tested. */
export function example(file: string): string {
  return readFileSync(join(process.cwd(), "examples", file), "utf8").trimEnd();
}
export function sdkSource(): string {
  return readFileSync(join(process.cwd(), "sdk", "agentcall.ts"), "utf8").trimEnd();
}
