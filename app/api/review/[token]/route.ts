import { NextRequest } from "next/server";
import {
  handleGetClientPortalRequest,
  handlePostClientPortalRequest,
} from "@/lib/share-route-handlers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  return handleGetClientPortalRequest(token, undefined, req);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  return handlePostClientPortalRequest(req, token);
}
