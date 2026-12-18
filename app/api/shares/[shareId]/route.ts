import { NextRequest } from "next/server";
import {
  handleGetOwnerShareRequest,
  handlePatchOwnerShareRequest,
} from "@/lib/share-route-handlers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  return handleGetOwnerShareRequest(req, shareId);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  return handlePatchOwnerShareRequest(req, shareId);
}
