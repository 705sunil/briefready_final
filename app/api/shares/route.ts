import { NextRequest } from "next/server";
import { handleCreateShareRequest } from "@/lib/share-route-handlers";

export async function POST(req: NextRequest) {
  return handleCreateShareRequest(req);
}
