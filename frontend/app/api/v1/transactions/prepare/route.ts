import { handle, methodNotAllowed, preflight } from "@/lib/server/http";
import { prepare } from "@/lib/server/handlers";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";
export const POST = handle(prepare);
export const OPTIONS = preflight;
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
