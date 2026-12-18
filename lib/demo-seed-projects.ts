import { analyzeRequestWithDemoRules } from "@/lib/demo-brief-generator";
import { buildStructuredEstimateAndProposal } from "@/lib/estimation-proposal-engine";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import { analyzeScopeDiffWithDemoRules } from "@/lib/scope-diff-engine";
import type { SavedProject } from "@/types/workspace";

/**
 * Deterministic sample projects seeded strictly into the isolated Demo Judge account.
 * Never exposed to real authenticated users.
 */
export function buildDemoSeedProjects(): SavedProject[] {
  const now = "2026-12-15T10:00:00.000Z";

  // 1. E-Commerce Storefront with Scope Diff, Estimate, and Proposal
  const ecomReq = SAMPLE_REQUESTS[0].text;
  const ecomBrief = analyzeRequestWithDemoRules(ecomReq, "valid_project_request");
  ecomBrief.briefTitle = "Nordic Craft Clothing Storefront (Demo)";
  const ecomDiff = analyzeScopeDiffWithDemoRules(
    "Build an online store with 25 clothing products, ₹75,000 budget, and catalog filters within 6 weeks.",
    "Build an online store with 500 clothing products, ₹1,20,000 budget, Razorpay checkout, and catalog filters within 3 weeks."
  );
  const ecomWork = buildStructuredEstimateAndProposal(ecomBrief, {
    currency: "INR",
    pricingMode: "hourly",
    rateAmount: 2000,
    contingencyPercent: 15,
  });

  // 2. Mobile Application
  const mobileReq = SAMPLE_REQUESTS[1].text;
  const mobileBrief = analyzeRequestWithDemoRules(mobileReq, "valid_project_request");
  mobileBrief.briefTitle = "Habit & Workout Companion App (Demo)";
  const mobileWork = buildStructuredEstimateAndProposal(mobileBrief, {
    currency: "USD",
    pricingMode: "hourly",
    rateAmount: 65,
    contingencyPercent: 20,
  });

  // 3. Portfolio Website (incomplete idea -> In Discovery)
  const portReq =
    "I need a clean portfolio website for a wedding photographer with bio, galleries, and inquiry form.";
  const portBrief = analyzeRequestWithDemoRules(
    portReq,
    "incomplete_valid_project_idea"
  );
  portBrief.briefTitle = "Photographer Portfolio Showcase (Demo)";
  const portWork = buildStructuredEstimateAndProposal(portBrief);

  return [
    {
      id: "demo-seed-ecommerce",
      name: ecomBrief.briefTitle,
      status: "Ready for Proposal",
      createdAt: now,
      updatedAt: "2026-12-16T14:30:00.000Z",
      originalRequestText: ecomReq,
      brief: ecomBrief,
      versions: [
        {
          versionId: "ver-demo-ecom-1",
          createdAt: now,
          label: "Initial scoped brief",
          originalRequestText: ecomReq,
          briefSnapshot: ecomBrief,
        },
      ],
      scopeDiffs: [ecomDiff],
      proposal: ecomWork.proposal,
      meetingNotes: [],
      estimation: ecomWork.estimation,
    },
    {
      id: "demo-seed-mobile-app",
      name: mobileBrief.briefTitle,
      status: "In Discovery",
      createdAt: now,
      updatedAt: "2026-12-16T11:15:00.000Z",
      originalRequestText: mobileReq,
      brief: mobileBrief,
      versions: [
        {
          versionId: "ver-demo-mob-1",
          createdAt: now,
          label: "Initial mobile discovery brief",
          originalRequestText: mobileReq,
          briefSnapshot: mobileBrief,
        },
      ],
      scopeDiffs: [],
      proposal: mobileWork.proposal,
      meetingNotes: [],
      estimation: mobileWork.estimation,
    },
    {
      id: "demo-seed-portfolio",
      name: portBrief.briefTitle,
      status: "Draft",
      createdAt: now,
      updatedAt: "2026-12-15T18:00:00.000Z",
      originalRequestText: portReq,
      brief: portBrief,
      versions: [
        {
          versionId: "ver-demo-port-1",
          createdAt: now,
          label: "Initial portfolio draft",
          originalRequestText: portReq,
          briefSnapshot: portBrief,
        },
      ],
      scopeDiffs: [],
      proposal: portWork.proposal,
      meetingNotes: [],
      estimation: portWork.estimation,
    },
  ];
}
