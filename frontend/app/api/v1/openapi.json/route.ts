import { buildOpenApi } from "@/lib/server/openapi";
import { preflight } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(buildOpenApi(), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=300" },
  });
}
export const OPTIONS = preflight;
