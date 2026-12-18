import { NextRequest } from "next/server";
import { handleDecideSuggestionRequest } from "@/lib/share-route-handlers";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ shareId: string; feedbackId: string }> }
) {
  const { shareId, feedbackId } = await context.params;
  return handleDecideSuggestionRequest(req, shareId, feedbackId);
}
