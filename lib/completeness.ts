import type {
  CompletenessAssessment,
  CompletenessStatusLabel,
  ReadinessChecklistItem,
  ScopeRiskItem,
} from "@/types/brief";

export function computeCompletenessAssessment(
  readinessChecklist: ReadinessChecklistItem[],
  unclearCount: number,
  missingCount: number,
  scopeRisks: ScopeRiskItem[]
): CompletenessAssessment {
  const total = readinessChecklist.length || 8;
  const confirmedCount = readinessChecklist.filter((item) => item.completed).length;
  const basePercent = (confirmedCount / total) * 100;

  const highRiskCount = scopeRisks.filter((r) => r.severity === "High").length;
  const penalty = Math.min(18, highRiskCount * 4 + Math.max(0, unclearCount - 1) * 2);
  const score = Math.max(12, Math.min(96, Math.round(basePercent - penalty + (confirmedCount === total ? 18 : 0))));

  let statusLabel: CompletenessStatusLabel = "Needs clarification";
  let summary =
    "Several foundational scope, timeline, or technical decisions are missing before quoting safely.";

  if (score >= 75) {
    statusLabel = "Ready for review";
    summary =
      "Most core project dimensions are confirmed; verify remaining assumptions and send final sign-off questions.";
  } else if (score >= 50) {
    statusLabel = "Almost ready";
    summary =
      "Core intent and initial scope are clear, but key commercial or technical specifics still need confirmation.";
  }

  const pendingItems = readinessChecklist.filter((item) => !item.completed);
  const whyNotHigher: string[] = [];

  if (pendingItems.length > 0) {
    const missingNames = pendingItems
      .slice(0, 3)
      .map((i) => i.label.toLowerCase())
      .join(", ");
    whyNotHigher.push(`Unconfirmed project decisions: ${missingNames}.`);
  }
  if (highRiskCount > 0) {
    whyNotHigher.push(
      `${highRiskCount} high-severity scope ${highRiskCount === 1 ? "risk" : "risks"} detected from omitted requirements.`
    );
  }
  if (unclearCount > 0) {
    whyNotHigher.push(
      `${unclearCount} subjective or ambiguous ${unclearCount === 1 ? "detail" : "details"} flagged in the request.`
    );
  }
  if (whyNotHigher.length === 0 && missingCount > 0) {
    whyNotHigher.push(`${missingCount} supporting implementation decisions remain open.`);
  }

  const toImprove = pendingItems.slice(0, 4).map((item) => `Confirm ${item.label}: ${item.evidenceNote}`);

  return {
    score,
    statusLabel,
    summary,
    whyNotHigher: whyNotHigher.slice(0, 3),
    toImprove,
    isIndicativeOnly: true,
  };
}
