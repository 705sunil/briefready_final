import type { EstimationProposalAiPayload } from "@/lib/ai/schemas";
import type { ProjectBrief, SeverityLevel } from "@/types/brief";
import type {
  EffortDisplayUnit,
  EstimationDraft,
  EstimationTask,
  PaymentMilestoneItem,
  PricingMode,
  ProposalDocument,
  SupportedCurrency,
  TimelinePhaseItem,
} from "@/types/workspace";

export interface PricingPreferences {
  currency: SupportedCurrency;
  pricingMode: PricingMode;
  rateAmount: number | null;
  contingencyPercent: number;
  effortUnit: EffortDisplayUnit;
  hoursPerDay: number;
}

export const DEFAULT_PRICING_PREFERENCES: PricingPreferences = {
  currency: "INR",
  pricingMode: "hourly",
  rateAmount: null,
  contingencyPercent: 15,
  effortUnit: "hours",
  hoursPerDay: 6,
};

const CURRENCY_META: Record<
  SupportedCurrency,
  { symbol: string; locale: string }
> = {
  INR: { symbol: "₹", locale: "en-IN" },
  USD: { symbol: "$", locale: "en-US" },
  EUR: { symbol: "€", locale: "en-IE" },
  GBP: { symbol: "£", locale: "en-GB" },
};

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatCurrencyAmount(
  amount: number,
  currency: SupportedCurrency = "INR"
): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.INR;
  return `${meta.symbol}${safe.toLocaleString(meta.locale)}`;
}

function roundHours(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val * 10) / 10;
}

function formatDaysLabel(hours: number, hoursPerDay: number): string {
  const safeHpd = Math.max(1, hoursPerDay || 6);
  const days = Math.round((hours / safeHpd) * 10) / 10;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function formatRangeNumber(min: number, max: number, suffix: string): string {
  const cleanMin = Math.round(min * 10) / 10;
  const cleanMax = Math.round(max * 10) / 10;
  if (cleanMin === cleanMax) return `${cleanMin} ${suffix}`;
  return `${cleanMin}–${cleanMax} ${suffix}`;
}

export function buildTimelineScheduleFromTasks(
  tasks: EstimationTask[],
  hoursPerDay = 6
): {
  schedule: TimelinePhaseItem[];
  durationRange: string;
  criticalTasks: string[];
} {
  if (tasks.length === 0) {
    return {
      schedule: [],
      durationRange: "0 days (no tasks listed)",
      criticalTasks: [],
    };
  }

  const phaseOrder: string[] = [];
  const byPhase = new Map<string, EstimationTask[]>();
  for (const t of tasks) {
    const label = t.phaseLabel?.trim() || "Implementation";
    if (!byPhase.has(label)) {
      phaseOrder.push(label);
      byPhase.set(label, []);
    }
    byPhase.get(label)!.push(t);
  }

  let totalMinHours = 0;
  let totalMaxHours = 0;
  const schedule: TimelinePhaseItem[] = [];

  phaseOrder.forEach((phase, idx) => {
    const group = byPhase.get(phase) ?? [];
    const pMin = group.reduce((s, t) => s + Math.max(0, t.minHours), 0);
    const pMax = group.reduce((s, t) => s + Math.max(t.minHours, t.maxHours), 0);
    totalMinHours += pMin;
    totalMaxHours += pMax;

    const deps = Array.from(
      new Set(group.flatMap((t) => t.dependencies).filter(Boolean))
    );
    const safeHpd = Math.max(1, hoursPerDay || 6);
    const minDays = Math.max(0, Math.round((pMin / safeHpd) * 10) / 10);
    const maxDays = Math.max(minDays, Math.round((pMax / safeHpd) * 10) / 10);

    schedule.push({
      id: `phase-${idx + 1}`,
      phase,
      tasks: group.map((t) => t.name),
      durationRange:
        minDays === 0 && maxDays === 0
          ? "0 days (0 hrs)"
          : formatRangeNumber(minDays, maxDays, "working days (indicative)"),
      dependsOn:
        deps.length > 0
          ? deps.slice(0, 3).join("; ")
          : idx === 0
            ? "Client kickoff & confirmed brief"
            : phaseOrder[idx - 1],
      hasCriticalTask: group.some((t) => t.isCriticalPath),
    });
  });

  const safeHpd = Math.max(1, hoursPerDay || 6);
  const totalMinDays = totalMinHours / safeHpd;
  const totalMaxDays = totalMaxHours / safeHpd;

  let durationRange = "0 days (indicative)";
  if (totalMaxDays > 0) {
    if (totalMaxDays <= 7) {
      durationRange = `${formatRangeNumber(
        Math.max(1, Math.ceil(totalMinDays)),
        Math.max(1, Math.ceil(totalMaxDays)),
        "working days (indicative)"
      )}`;
    } else {
      // Assume ~5 working days per week including feedback buffers
      const minWeeks = Math.max(1, Math.round((totalMinDays / 5) * 10) / 10);
      const maxWeeks = Math.max(minWeeks, Math.round((totalMaxDays / 5) * 10) / 10);
      durationRange = `${formatRangeNumber(minWeeks, maxWeeks, "weeks")} (~${Math.ceil(
        totalMinDays
      )}–${Math.ceil(totalMaxDays)} working days, indicative)`;
    }
  }

  const criticalTasks = tasks
    .filter((t) => t.isCriticalPath)
    .map((t) => t.name);

  return { schedule, durationRange, criticalTasks };
}

export function computeCostSummaries(params: {
  pricingMode: PricingMode;
  currency: SupportedCurrency;
  rateAmount: number | null | undefined;
  contingencyPercent: number;
  totalMinHours: number;
  totalMaxHours: number;
}): {
  baseMin: number | null;
  baseMax: number | null;
  contingencyMin: number | null;
  contingencyMax: number | null;
  baseCostSummary: string;
  contingencyCostSummary: string;
  costRange: string;
} {
  const {
    pricingMode,
    currency,
    rateAmount,
    contingencyPercent,
    totalMinHours,
    totalMaxHours,
  } = params;

  const pct = Number.isFinite(contingencyPercent)
    ? Math.max(0, Math.min(100, contingencyPercent))
    : 0;

  if (rateAmount === null || rateAmount === undefined || !Number.isFinite(rateAmount) || rateAmount < 0) {
    return {
      baseMin: null,
      baseMax: null,
      contingencyMin: null,
      contingencyMax: null,
      baseCostSummary:
        "Rate not specified — enter your hourly or fixed project rate to compute base cost.",
      contingencyCostSummary: `Optional ${pct}% contingency will be calculated separately once your rate is entered.`,
      costRange:
        "Not specified — enter your hourly or fixed rate to calculate estimated cost",
    };
  }

  const baseMin =
    pricingMode === "fixed" ? rateAmount : totalMinHours * rateAmount;
  const baseMax =
    pricingMode === "fixed"
      ? rateAmount
      : Math.max(totalMinHours, totalMaxHours) * rateAmount;

  const contingencyMin = baseMin * (pct / 100);
  const contingencyMax = baseMax * (pct / 100);

  const fmtMin = formatCurrencyAmount(baseMin, currency);
  const fmtMax = formatCurrencyAmount(baseMax, currency);
  const rateFmt = formatCurrencyAmount(rateAmount, currency);

  const baseRangeText = fmtMin === fmtMax ? fmtMin : `${fmtMin} – ${fmtMax}`;
  const baseCostSummary =
    pricingMode === "fixed"
      ? `${fmtMin} (fixed rate entered)`
      : `${baseRangeText} (${totalMinHours}–${totalMaxHours} hrs × ${rateFmt}/hr)`;

  const contMinFmt = formatCurrencyAmount(contingencyMin, currency);
  const contMaxFmt = formatCurrencyAmount(contingencyMax, currency);
  const contRangeText =
    contMinFmt === contMaxFmt ? contMinFmt : `${contMinFmt} – ${contMaxFmt}`;

  const contingencyCostSummary =
    pct === 0
      ? `Optional contingency: 0% (${formatCurrencyAmount(0, currency)})`
      : `Optional ${pct}% contingency buffer (separate): +${contRangeText}`;

  const totalMinFmt = formatCurrencyAmount(baseMin + contingencyMin, currency);
  const totalMaxFmt = formatCurrencyAmount(baseMax + contingencyMax, currency);
  const totalRangeText =
    totalMinFmt === totalMaxFmt ? totalMinFmt : `${totalMinFmt} – ${totalMaxFmt}`;

  const costRange =
    pct > 0
      ? `${baseRangeText} base (+ ${contRangeText} optional ${pct}% contingency = ${totalRangeText} total indicative)`
      : `${baseRangeText} (indicative, 0% contingency)`;

  return {
    baseMin,
    baseMax,
    contingencyMin,
    contingencyMax,
    baseCostSummary,
    contingencyCostSummary,
    costRange,
  };
}

export function buildPaymentMilestones(params: {
  complexity: EstimationDraft["complexity"];
  currency: SupportedCurrency;
  baseMin: number | null;
  baseMax: number | null;
}): PaymentMilestoneItem[] {
  const { complexity, currency, baseMin, baseMax } = params;

  const formatShare = (pct: number): string => {
    if (baseMin === null || baseMax === null) {
      return `${pct}% of confirmed fee (rate not set)`;
    }
    const minAmt = formatCurrencyAmount(baseMin * (pct / 100), currency);
    const maxAmt = formatCurrencyAmount(baseMax * (pct / 100), currency);
    return minAmt === maxAmt ? `${minAmt} (${pct}%)` : `${minAmt} – ${maxAmt} (${pct}%)`;
  };

  if (complexity === "Low") {
    return [
      {
        id: "ms-1",
        title: "Milestone 1 — Kickoff Deposit",
        percentage: 50,
        dueTrigger: "Upon proposal sign-off & receipt of client assets",
        amountLabel: formatShare(50),
      },
      {
        id: "ms-2",
        title: "Milestone 2 — Final Delivery & Handover",
        percentage: 50,
        dueTrigger: "Upon QA sign-off and final deployment/asset delivery",
        amountLabel: formatShare(50),
      },
    ];
  }

  return [
    {
      id: "ms-1",
      title: "Milestone 1 — Discovery & Kickoff Deposit",
      percentage: 30,
      dueTrigger: "Upon proposal acceptance & before sprint start",
      amountLabel: formatShare(30),
    },
    {
      id: "ms-2",
      title: "Milestone 2 — Core Build & Staging Review",
      percentage: 40,
      dueTrigger: "Upon staging build walkthrough & core deliverable review",
      amountLabel: formatShare(40),
    },
    {
      id: "ms-3",
      title: "Milestone 3 — QA Completion & Final Launch",
      percentage: 30,
      dueTrigger: "Upon final revision sign-off and production handover",
      amountLabel: formatShare(30),
    },
  ];
}

/**
 * Pure recalculation whenever tasks, rate, currency, unit, or contingency change.
 */
export function recalculateEstimationDraft(draft: EstimationDraft): EstimationDraft {
  const tasks = (draft.tasks ?? []).map((t) => {
    const minHours = roundHours(t.minHours);
    const maxHours = Math.max(minHours, roundHours(t.maxHours));
    return { ...t, minHours, maxHours };
  });

  const hoursPerDay = Math.max(1, draft.hoursPerDay ?? 6);
  const effortUnit: EffortDisplayUnit = draft.effortUnit ?? "hours";
  const pricingMode: PricingMode = draft.pricingMode ?? "hourly";
  const currency: SupportedCurrency = draft.currency ?? "INR";
  const rateAmount = draft.rateAmount ?? null;
  const contingencyPercent = draft.contingencyPercent ?? 15;

  const totalMinHours = roundHours(
    tasks.reduce((sum, t) => sum + t.minHours, 0)
  );
  const totalMaxHours = roundHours(
    tasks.reduce((sum, t) => sum + Math.max(t.minHours, t.maxHours), 0)
  );

  const effortRange =
    effortUnit === "days"
      ? `${formatDaysLabel(totalMinHours, hoursPerDay)} – ${formatDaysLabel(
          totalMaxHours,
          hoursPerDay
        )} (${totalMinHours}–${totalMaxHours} hrs @ ${hoursPerDay}h/day, indicative)`
      : `${formatRangeNumber(totalMinHours, totalMaxHours, "hours")} (indicative)`;

  const timeline = buildTimelineScheduleFromTasks(tasks, hoursPerDay);
  const cost = computeCostSummaries({
    pricingMode,
    currency,
    rateAmount,
    contingencyPercent,
    totalMinHours,
    totalMaxHours,
  });

  const missingSet = new Set(
    draft.missingForAccurateEstimate.filter(
      (item) => !/^Freelancer rate:/i.test(item)
    )
  );
  if (rateAmount === null || rateAmount === undefined) {
    missingSet.add(
      "Freelancer rate: Enter your hourly rate or fixed fee to calculate cost."
    );
  }

  return {
    ...draft,
    isIndicativeOnly: true,
    effortUnit,
    hoursPerDay,
    pricingMode,
    currency,
    rateAmount,
    contingencyPercent,
    totalMinHours,
    totalMaxHours,
    effortRange: tasks.length > 0 ? effortRange : draft.effortRange,
    durationRange:
      tasks.length > 0 ? timeline.durationRange : draft.durationRange,
    timelineDisclaimer:
      draft.timelineDisclaimer ??
      "Indicative estimate only — delivery dates depend on client feedback speed, asset readiness, and confirmed scope.",
    baseCostSummary: cost.baseCostSummary,
    contingencyCostSummary: cost.contingencyCostSummary,
    costRange: cost.costRange,
    tasks,
    timelineSchedule:
      tasks.length > 0 ? timeline.schedule : draft.timelineSchedule,
    criticalTasks:
      tasks.length > 0 ? timeline.criticalTasks : draft.criticalTasks,
    missingForAccurateEstimate: Array.from(missingSet),
  };
}

export function syncProposalWithEstimation(
  proposal: ProposalDocument,
  estimate: EstimationDraft
): ProposalDocument {
  const recalculated = recalculateEstimationDraft(estimate);
  const cost = computeCostSummaries({
    pricingMode: recalculated.pricingMode ?? "hourly",
    currency: recalculated.currency ?? "INR",
    rateAmount: recalculated.rateAmount ?? null,
    contingencyPercent: recalculated.contingencyPercent ?? 15,
    totalMinHours: recalculated.totalMinHours ?? 0,
    totalMaxHours: recalculated.totalMaxHours ?? 0,
  });

  const milestones = buildPaymentMilestones({
    complexity: recalculated.complexity,
    currency: recalculated.currency ?? "INR",
    baseMin: cost.baseMin,
    baseMax: cost.baseMax,
  });

  const baseNote =
    cost.baseMin === null
      ? "Not specified — enter your hourly or fixed rate in Cost Estimation before quoting."
      : `${recalculated.costRange} (Excludes third-party licenses/hosting unless explicitly stated.)`;

  return {
    ...proposal,
    timelineSchedule: recalculated.timelineSchedule ?? proposal.timelineSchedule,
    estimatedCostSummary: cost.costRange,
    budgetNote: baseNote,
    paymentMilestones: milestones,
    missingInputs: recalculated.missingForAccurateEstimate,
  };
}

function inferHoursForRequirement(
  reqText: string,
  category: ProjectBrief["projectCategory"]
): { min: number; max: number; priority: SeverityLevel; critical: boolean; phase: string } {
  const lower = reqText.toLowerCase();
  if (/(checkout|payment|stripe|razorpay|subscription|auth|login|inventory|multi-?vendor|crm|erp)/i.test(lower)) {
    return {
      min: 8,
      max: 16,
      priority: "High",
      critical: true,
      phase: "Core Build & Integrations",
    };
  }
  if (/(e-?commerce|storefront|mobile app|dashboard|portal|booking|registration|api)/i.test(lower)) {
    return {
      min: 6,
      max: 12,
      priority: "High",
      critical: true,
      phase: "Core Build",
    };
  }
  if (category === "Graphic Design" || category === "Content Creation" || category === "Social Media Campaign") {
    return {
      min: 4,
      max: 8,
      priority: "Medium",
      critical: true,
      phase: "Creative Production",
    };
  }
  return {
    min: 4,
    max: 8,
    priority: "Medium",
    critical: false,
    phase: "Core Build",
  };
}

function isDeploymentRelevant(category: ProjectBrief["projectCategory"]): boolean {
  return (
    category !== "Graphic Design" &&
    category !== "Content Creation" &&
    category !== "Social Media Campaign" &&
    category !== "Digital Marketing" &&
    category !== "UI/UX Design"
  );
}

function buildRuleBasedTasks(brief: ProjectBrief): EstimationTask[] {
  const tasks: EstimationTask[] = [];
  const isSoftwareLike = isDeploymentRelevant(brief.projectCategory);
  const isSparse =
    brief.validationClassification === "incomplete_valid_project_idea" ||
    brief.confirmedRequirements.length <= 1;

  // 1. Discovery & Scoping Alignment
  tasks.push({
    id: makeId("task", tasks.length),
    name: "Discovery, Scope Alignment & Wireframe / Plan Sign-off",
    description: isSparse
      ? "Clarify missing goals, confirm scope boundaries, and align on Phase 1 structure before build begins."
      : "Review confirmed requirements, finalize user flows, and collect required client assets/credentials.",
    priority: "High",
    dependencies: ["Client brief sign-off", "Existing brand assets or references"],
    minHours: isSparse ? 3 : 2,
    maxHours: isSparse ? 6 : 4,
    isCriticalPath: true,
    phaseLabel: "1. Discovery & Setup",
    sourceRequirement: brief.confirmedRequirements[0]?.text ?? null,
    uncertaintyNote:
      brief.missingDecisions.length > 0
        ? `${brief.missingDecisions.length} open decision(s) may shift scope during discovery.`
        : "Low uncertainty if feedback arrives on schedule.",
  });

  // 2. Tasks strictly mapped from CONFIRMED requirements only (never inventing extra features)
  brief.confirmedRequirements.forEach((req, idx) => {
    const inferred = inferHoursForRequirement(req.text, brief.projectCategory);
    const shortName =
      req.text.length > 68 ? `${req.text.slice(0, 65).trim()}...` : req.text;
    tasks.push({
      id: makeId("task", tasks.length),
      name: `Implement: ${shortName}`,
      description: req.text,
      priority: idx === 0 ? "High" : inferred.priority,
      dependencies: ["Discovery, Scope Alignment & Wireframe / Plan Sign-off"],
      minHours: inferred.min,
      maxHours: inferred.max,
      isCriticalPath: idx === 0 || inferred.critical,
      phaseLabel: `2. ${inferred.phase}`,
      sourceRequirement: req.text,
      uncertaintyNote:
        req.evidenceStatus === "verified"
          ? "Backed by verbatim request quote; technical complexity depends on final design/assets."
          : "Verify exact acceptance criteria with client before sprint lock.",
    });
  });

  // 3. Deliverable-specific QA / Testing
  tasks.push({
    id: makeId("task", tasks.length),
    name: isSoftwareLike
      ? "QA Testing & Responsive / Edge-Case Verification"
      : "Quality Review & Format Proofing",
    description: isSoftwareLike
      ? "Cross-device responsive testing, functional QA on confirmed flows, and bug fixes."
      : "Proofreading, visual consistency check, and export format verification.",
    priority: "High",
    dependencies: tasks.slice(1).map((t) => t.name),
    minHours: brief.confirmedRequirements.length >= 3 ? 4 : 2,
    maxHours: brief.confirmedRequirements.length >= 3 ? 8 : 5,
    isCriticalPath: true,
    phaseLabel: "3. Testing, Revisions & Handover",
    sourceRequirement: null,
    uncertaintyNote: "QA hours grow if client introduces late change requests.",
  });

  // 4. Client Review & Revision Cycle
  tasks.push({
    id: makeId("task", tasks.length),
    name: "Client Review & Included Revision Round(s)",
    description:
      "Up to 2 consolidated revision rounds on approved Phase 1 deliverables before final sign-off.",
    priority: "Medium",
    dependencies: [tasks[tasks.length - 1].name],
    minHours: 2,
    maxHours: 5,
    isCriticalPath: false,
    phaseLabel: "3. Testing, Revisions & Handover",
    sourceRequirement: null,
    uncertaintyNote: "Exceeding 2 revision rounds or changing approved scope requires a separate change order.",
  });

  // 5. Deployment / Handover where relevant
  if (isDeploymentRelevant(brief.projectCategory)) {
    tasks.push({
      id: makeId("task", tasks.length),
      name: "Production Deployment & Handover",
      description:
        "Deploy build to client hosting/domain or distribute beta build, run smoke checks, and share handover guide.",
      priority: "High",
      dependencies: [
        "QA Testing & Responsive / Edge-Case Verification",
        "Client hosting / store account access",
      ],
      minHours: 2,
      maxHours: 4,
      isCriticalPath: true,
      phaseLabel: "3. Testing, Revisions & Handover",
      sourceRequirement: null,
      uncertaintyNote: "Requires timely DNS, server, or app store account credentials from client.",
    });
  } else {
    tasks.push({
      id: makeId("task", tasks.length),
      name: "Final Asset Packaging & Handover",
      description: "Deliver organized source files and final export formats.",
      priority: "Medium",
      dependencies: ["Client Review & Included Revision Round(s)"],
      minHours: 1,
      maxHours: 2,
      isCriticalPath: false,
      phaseLabel: "3. Testing, Revisions & Handover",
      sourceRequirement: null,
      uncertaintyNote: "Depends on final client approval.",
    });
  }

  return tasks;
}

export function buildStructuredEstimateAndProposal(
  brief: ProjectBrief,
  pricing: Partial<PricingPreferences> = {}
): { estimation: EstimationDraft; proposal: ProposalDocument } {
  const mergedPricing: PricingPreferences = {
    ...DEFAULT_PRICING_PREFERENCES,
    ...pricing,
  };

  const tasks = buildRuleBasedTasks(brief);
  const reqCount = brief.confirmedRequirements.length;
  const highRiskCount = brief.scopeRisks.filter((r) => r.severity === "High").length;

  let complexity: EstimationDraft["complexity"] = "Medium";
  if (
    brief.projectCategory === "SaaS Product" ||
    brief.projectCategory === "Mobile Application" ||
    brief.projectCategory === "AI Application" ||
    reqCount >= 5 ||
    highRiskCount >= 2
  ) {
    complexity = "High";
  } else if (
    (brief.projectCategory === "Portfolio Website" ||
      brief.projectCategory === "Graphic Design" ||
      brief.projectCategory === "Content Creation" ||
      reqCount <= 1) &&
    highRiskCount === 0
  ) {
    complexity = "Low";
  }

  const unclearExcludedScope = [
    ...brief.unclearInformation.map((u) => `Unclear (clarify first): ${u.text}`),
    ...brief.missingDecisions.map((m) => `Missing decision: ${m.text}`),
    ...brief.contradictionsDetected.map((c) => `Contradiction: ${c.text}`),
  ];

  const missingForAccurateEstimate: string[] = brief.readinessChecklist
    .filter((r) => !r.completed)
    .map((r) => `${r.label}: ${r.evidenceNote}`);

  if (
    mergedPricing.rateAmount === null ||
    mergedPricing.rateAmount === undefined
  ) {
    missingForAccurateEstimate.unshift(
      "Freelancer rate: Enter your hourly rate or fixed fee to calculate cost."
    );
  }

  const rawEstimation: EstimationDraft = {
    isIndicativeOnly: true,
    generatedAt: new Date().toISOString(),
    sourceMode: "demo",
    providerName: "Rule-Based Preview",
    complexity,
    effortUnit: mergedPricing.effortUnit,
    hoursPerDay: mergedPricing.hoursPerDay,
    pricingMode: mergedPricing.pricingMode,
    currency: mergedPricing.currency,
    rateAmount: mergedPricing.rateAmount,
    contingencyPercent: mergedPricing.contingencyPercent,
    effortRange: "",
    durationRange: "",
    costRange: "",
    tasks,
    dependencies:
      brief.dependencies.length > 0
        ? brief.dependencies.map((d) => d.text)
        : ["Timely client feedback, copy/media assets, and third-party account access."],
    assumptions: [
      ...brief.assumptionsToConfirm.map(
        (a) => `${a.feature} (${a.statusLabel})`
      ),
      "Only confirmed requirements in Scope of Work are included in this estimate; unclear items are excluded until confirmed.",
    ],
    unclearExcludedScope,
    missingForAccurateEstimate,
  };

  const estimation = recalculateEstimationDraft(rawEstimation);

  const timelineReadiness = brief.readinessChecklist.find(
    (r) => r.key === "timeline"
  );
  const timelineNote = timelineReadiness?.completed
    ? `Client requested: ${timelineReadiness.evidenceNote}. Estimated task-wise build duration is ${estimation.durationRange} (subject to milestone sign-offs; not a guaranteed calendar date).`
    : `Not specified in client request — based on the task breakdown, indicative duration is ${estimation.durationRange} from kickoff (not a guaranteed delivery date).`;

  const exclusions = [
    ...brief.assumptionsToConfirm.map((a) => `${a.feature} (${a.statusLabel})`),
    ...unclearExcludedScope,
  ];

  const baseProposal: ProposalDocument = {
    generatedAt: new Date().toISOString(),
    sourceMode: "demo",
    providerName: "Rule-Based Preview",
    isIndicativeEstimate: true,
    projectOverview: `${brief.executiveSummary} Primary objective: ${brief.projectObjective} Target audience: ${brief.targetAudience}`,
    scopeOfWork:
      brief.confirmedRequirements.length > 0
        ? brief.confirmedRequirements.map((r) => r.text.trim()).filter(Boolean)
        : ["Discovery & scoping alignment required — no detailed confirmed requirements yet."],
    proposedSolution: `Deliver a focused Phase 1 ${brief.projectCategory} structured around ${
      brief.confirmedRequirements.length || 1
    } confirmed requirement(s) in sequential milestones: Discovery & Alignment, Core Execution, and QA, Revisions & Handover. Unclear or conflicting items remain separated from committed scope until clarified.`,
    deliverables:
      brief.deliverablesChecklist.length > 0
        ? brief.deliverablesChecklist.map((d) => d.text.trim()).filter(Boolean)
        : ["Confirmed Phase 1 deliverable checklist upon discovery sign-off."],
    assumptions: estimation.assumptions,
    exclusions:
      exclusions.length > 0
        ? exclusions
        : ["Any features, pages, integrations, or revisions not explicitly listed in Confirmed Requirements."],
    timelineNote,
    timelineSchedule: estimation.timelineSchedule,
    budgetNote: "",
    estimatedCostSummary: estimation.costRange,
    revisionPolicy:
      "Includes up to 2 consolidated rounds of revisions during the review milestone for items already in Confirmed Scope. New features or post-approval direction changes will be scoped as a paid change order.",
    clientResponsibilities: estimation.dependencies,
    nextSteps:
      brief.recommendedNextSteps.length > 0
        ? brief.recommendedNextSteps.map((s) => s.text)
        : [
            "Confirm all open client clarification questions and missing decisions.",
            "Confirm your hourly/fixed commercial rate and approve Milestone 1 deposit terms.",
            "Schedule kickoff call and share required brand assets / account access.",
          ],
    missingInputs: estimation.missingForAccurateEstimate,
    approvalSection: `Client Approval: Replying "Approved" or signing below confirms the Confirmed Requirements, Deliverables, Exclusions, Revision Policy, and Payment Milestones for ${brief.briefTitle}. Any unconfirmed items listed under Exclusions are outside this Phase 1 agreement unless added via written change order.`,
  };

  const proposal = syncProposalWithEstimation(baseProposal, estimation);
  return { estimation, proposal };
}

export function mapAiEstimationAndProposal(params: {
  payload: EstimationProposalAiPayload;
  brief: ProjectBrief;
  provider: string;
  pricing?: Partial<PricingPreferences>;
}): { estimation: EstimationDraft; proposal: ProposalDocument } {
  const { payload, brief, provider, pricing = {} } = params;
  const baseRule = buildStructuredEstimateAndProposal(brief, pricing);

  const tasks: EstimationTask[] = payload.tasks.map((t, idx) => {
    const minHours = roundHours(t.min_hours);
    const maxHours = Math.max(minHours, roundHours(t.max_hours));
    return {
      id: makeId("ai-task", idx),
      name: t.name,
      description: t.description,
      priority: t.priority,
      dependencies: t.dependencies,
      minHours,
      maxHours,
      isCriticalPath: t.is_critical_path,
      phaseLabel: t.phase_label,
      sourceRequirement: t.source_requirement,
      uncertaintyNote: t.uncertainty_note || "Indicative AI estimate — verify before quoting.",
    };
  });

  const estimation = recalculateEstimationDraft({
    ...baseRule.estimation,
    sourceMode: "ai",
    providerName: provider,
    complexity: payload.complexity,
    tasks,
    assumptions:
      payload.assumptions.length > 0
        ? payload.assumptions
        : baseRule.estimation.assumptions,
    timelineDisclaimer: `${payload.timeline_notes} (Indicative estimate only — not a guaranteed calendar date.)`,
  });

  const mergedExclusions = Array.from(
    new Set([
      ...payload.exclusions,
      ...(baseRule.estimation.unclearExcludedScope ?? []),
    ])
  );

  const proposal = syncProposalWithEstimation(
    {
      ...baseRule.proposal,
      sourceMode: "ai",
      providerName: provider,
      proposedSolution: payload.proposed_solution,
      assumptions: estimation.assumptions,
      exclusions:
        mergedExclusions.length > 0
          ? mergedExclusions
          : baseRule.proposal.exclusions,
      revisionPolicy: payload.revision_policy,
      clientResponsibilities:
        payload.client_responsibilities.length > 0
          ? payload.client_responsibilities
          : baseRule.proposal.clientResponsibilities,
      nextSteps:
        payload.next_steps.length > 0
          ? payload.next_steps
          : baseRule.proposal.nextSteps,
      timelineNote: `${payload.timeline_notes} Total indicative task duration: ${estimation.durationRange}.`,
    },
    estimation
  );

  return { estimation, proposal };
}

export function normalizeEstimationDraft(draft: EstimationDraft): EstimationDraft {
  return recalculateEstimationDraft(draft);
}

export function normalizeProposalDocument(
  proposal: ProposalDocument,
  brief: ProjectBrief,
  estimation?: EstimationDraft | null
): ProposalDocument {
  const hydrated: ProposalDocument = {
    ...proposal,
    sourceMode: proposal.sourceMode ?? "demo",
    providerName: proposal.providerName ?? "Rule-Based Preview",
    isIndicativeEstimate: true,
    proposedSolution:
      proposal.proposedSolution ??
      `Deliver a structured ${brief.projectCategory} focused on confirmed requirements while keeping open decisions out of Phase 1 commitments.`,
    assumptions:
      proposal.assumptions ??
      brief.assumptionsToConfirm.map((a) => `${a.feature} (${a.statusLabel})`),
    revisionPolicy:
      proposal.revisionPolicy ??
      "Includes up to 2 consolidated review rounds on confirmed deliverables; new features require a separate change order.",
    nextSteps:
      proposal.nextSteps ??
      brief.recommendedNextSteps.map((s) => s.text),
    missingInputs:
      proposal.missingInputs ?? estimation?.missingForAccurateEstimate ?? [],
  };

  if (estimation && !hydrated.paymentMilestones) {
    return syncProposalWithEstimation(hydrated, estimation);
  }
  return hydrated;
}

export function formatProposalForCopy(
  projectName: string,
  proposal: ProposalDocument,
  estimation?: EstimationDraft | null
): string {
  const lines: string[] = [
    `# Project Proposal — ${projectName}`,
    `Generated: ${new Date(proposal.generatedAt).toLocaleDateString()}`,
    `Source: ${
      proposal.sourceMode === "ai"
        ? `AI Analysis (${proposal.providerName ?? "AI"}) — Indicative`
        : "Rule-Based Preview (Non-AI) — Indicative"
    }`,
    "",
    "## 1. Project Overview",
    proposal.projectOverview,
    "",
    "## 2. Client Requirements (Confirmed Scope)",
    ...proposal.scopeOfWork.map((s) => `- ${s}`),
    "",
    "## 3. Proposed Solution",
    proposal.proposedSolution ?? "Structured phased implementation.",
    "",
    "## 4. Deliverables",
    ...proposal.deliverables.map((d) => `- ${d}`),
    "",
    "## 5. Timeline",
    proposal.timelineNote,
  ];

  if (proposal.timelineSchedule && proposal.timelineSchedule.length > 0) {
    lines.push("", "Task-Wise Phases:");
    for (const p of proposal.timelineSchedule) {
      lines.push(
        `- ${p.phase}: ${p.durationRange}${p.hasCriticalTask ? " [Critical Path]" : ""} — Tasks: ${p.tasks.join(", ")}`
      );
    }
  }

  if (estimation?.tasks && estimation.tasks.length > 0) {
    lines.push("", "## Task Breakdown & Effort (Indicative)");
    for (const t of estimation.tasks) {
      lines.push(
        `- [${t.priority}${t.isCriticalPath ? " · Critical" : ""}] ${t.name}: ${t.minHours}–${t.maxHours} hrs | Deps: ${t.dependencies.join(", ") || "None"}`
      );
    }
    lines.push(`Total Effort: ${estimation.effortRange}`);
  }

  lines.push(
    "",
    "## 6. Estimated Cost",
    proposal.budgetNote,
    ...(estimation
      ? [
          `- Base Cost: ${estimation.baseCostSummary ?? "Rate not specified"}`,
          `- Contingency: ${estimation.contingencyCostSummary ?? "Optional contingency not calculated"}`,
        ]
      : []),
    "",
    "## 7. Assumptions",
    ...(proposal.assumptions?.length
      ? proposal.assumptions.map((a) => `- ${a}`)
      : ["- Scope applies only to confirmed items listed above."]),
    "",
    "## 8. Exclusions (Not Included Without Change Order)",
    ...proposal.exclusions.map((e) => `- ${e}`),
    "",
    "## 9. Revision Policy",
    proposal.revisionPolicy ??
      "Up to 2 consolidated revision rounds on confirmed deliverables.",
    "",
    "## 10. Payment Milestones",
    ...(proposal.paymentMilestones?.length
      ? proposal.paymentMilestones.map(
          (m) => `- ${m.title}: ${m.amountLabel} — ${m.dueTrigger}`
        )
      : ["- Confirmed after commercial rate is finalized."]),
    "",
    "## 11. Client Responsibilities",
    ...proposal.clientResponsibilities.map((c) => `- ${c}`),
    "",
    "## 12. Next Steps",
    ...(proposal.nextSteps?.length
      ? proposal.nextSteps.map((n, idx) => `${idx + 1}. ${n}`)
      : ["1. Review open questions and approve kickoff."]),
    "",
    "## Approval",
    proposal.approvalSection
  );

  return lines.join("\n");
}
