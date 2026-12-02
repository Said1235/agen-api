import { handle, methodNotAllowed, preflight } from "@/lib/server/http";
import { getAdjudication } from "@/lib/server/handlers";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";
export const GET = handle(getAdjudication);
export const OPTIONS = preflight;
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
