import { ApiError, handle, preflight } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

const notFound = handle(async ({ url }) => {
  throw new ApiError("NOT_FOUND", `No endpoint at ${url.pathname}. See /api/v1/openapi.json.`);
});
export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const DELETE = notFound;
export const PATCH = notFound;
export const OPTIONS = preflight;
