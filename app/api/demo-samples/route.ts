import { NextResponse } from "next/server";
import { buildDemoSeedProjects } from "@/lib/demo-seed-projects";

/**
 * Public, strictly read-only curated demo sample endpoint.
 * Never touches private user tables (`briefready_projects`) or uses service-role credentials.
 */
export async function GET() {
  const projects = buildDemoSeedProjects();
  return NextResponse.json({
    source: "curated-demo-showcase",
    readOnly: true,
    projects,
  });
}
