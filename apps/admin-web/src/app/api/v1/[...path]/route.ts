import { NextRequest } from "next/server";
import { response } from "@/lib/auth/http";
import { forwardBusinessRequest } from "@/lib/gateway/forward";

type Context = { params: Promise<{ path: string[] }> };
async function handler(request: NextRequest, context: Context) {
  return forwardBusinessRequest(request, (await context.params).path);
}
export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = (request: NextRequest) => response(request, 405, "Method not allowed", { code: "METHOD_NOT_ALLOWED", path: request.nextUrl.pathname, details: null });
