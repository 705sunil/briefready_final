import type { ProjectBrief } from "@/types/brief";

export interface BriefSectionNavItem {
  id: string;
  label: string;
}

export const DASHBOARD_SECTION_NAV: readonly BriefSectionNavItem[] = [
  { id: "overview", label: "Overview" },
  { id: "completeness-meter", label: "Completeness" },
  { id: "priority-action-center", label: "Action Center" },
  { id: "readiness-checklist", label: "Readiness" },
  { id: "confirmed-requirements", label: "Requirements" },
  { id: "unclear-information", label: "Unclear Info" },
  { id: "missing-decisions", label: "Missing Decisions" },
  { id: "scope-risks", label: "Risk Radar" },
  { id: "assumptions-to-confirm", label: "Assumptions" },
  { id: "deliverables-checklist", label: "Deliverables" },
  { id: "client-questions", label: "Questions" },
  { id: "client-communication", label: "Client Message" },
  { id: "original-evidence", label: "Evidence" },
] as const;

export function formatConfirmedRequirementsSection(brief: ProjectBrief): string {
  const lines = ["## Confirmed Requirements"];
  if (brief.confirmedRequirements.length === 0) {
    lines.push("- (None listed)");
  } else {
    for (const req of brief.confirmedRequirements) {
      if (!req.text.trim()) continue;
      const evidenceNote =
        req.evidenceStatus === "verified" && req.sourceQuote
          ? ` [Source quote: "${req.sourceQuote}"]`
          : " [Evidence unavailable]";
      lines.push(`- ${req.text.trim()}${evidenceNote}`);
    }
  }
  return lines.join("\n");
}

export function formatSimpleListSection(
  title: string,
  items: { text: string }[]
): string {
  const lines = [`## ${title}`];
  const nonEmpty = items.filter((item) => item.text.trim().length > 0);
  if (nonEmpty.length === 0) {
    lines.push("- (None listed)");
  } else {
    for (const item of nonEmpty) {
      lines.push(`- ${item.text.trim()}`);
    }
  }
  return lines.join("\n");
}

export function formatScopeRisksSection(brief: ProjectBrief): string {
  const lines = ["## Scope Risk Radar"];
  if (brief.scopeRisks.length === 0) {
    lines.push("- (None listed)");
  } else {
    for (const risk of brief.scopeRisks) {
      if (!risk.title.trim() && !risk.whyItMatters.trim()) continue;
      lines.push(`- [${risk.severity} Risk] ${risk.title.trim()}`);
      if (risk.whyItMatters.trim()) {
        lines.push(`  Explanation: ${risk.whyItMatters.trim()}`);
      }
      if (risk.sourceEvidence) {
        lines.push(`  Related evidence: "${risk.sourceEvidence}"`);
      }
    }
  }
  return lines.join("\n");
}

export function formatAssumptionsSection(brief: ProjectBrief): string {
  const lines = ["## Assumptions to Confirm"];
  if (brief.assumptionsToConfirm.length === 0) {
    lines.push("- (None listed)");
  } else {
    for (const asm of brief.assumptionsToConfirm) {
      if (!asm.feature.trim()) continue;
      lines.push(`- ${asm.feature.trim()} [${asm.statusLabel}]`);
      if (asm.rationale.trim()) {
        lines.push(`  Note: ${asm.rationale.trim()}`);
      }
    }
  }
  return lines.join("\n");
}

export function formatDeliverablesSection(brief: ProjectBrief): string {
  const lines = ["## Deliverables Checklist"];
  if (brief.deliverablesChecklist.length === 0) {
    lines.push("- (None listed)");
  } else {
    for (const del of brief.deliverablesChecklist) {
      if (del.text.trim()) {
        lines.push(`- [${del.completed ? "x" : " "}] ${del.text.trim()}`);
      }
    }
  }
  return lines.join("\n");
}

export function formatClientQuestionsSection(brief: ProjectBrief): string {
  const lines = ["## Questions for the Client"];
  if (brief.questionsForClient.length === 0) {
    lines.push("- (None listed)");
  } else {
    brief.questionsForClient.forEach((q, idx) => {
      if (!q.question.trim()) return;
      lines.push(`${idx + 1}. [${q.priority} Priority | ${q.status}] ${q.question.trim()}`);
      if (q.reason.trim()) {
        lines.push(`   Why clarify: ${q.reason.trim()}`);
      }
      if (q.answerNotes.trim()) {
        lines.push(`   Client answer / notes: ${q.answerNotes.trim()}`);
      }
    });
  }
  return lines.join("\n");
}

export function formatEvidenceSection(brief: ProjectBrief): string {
  const lines = ["## Original Request Evidence"];
  if (brief.originalRequestEvidence.length === 0) {
    lines.push("- (Evidence unavailable)");
  } else {
    for (const evi of brief.originalRequestEvidence) {
      if (!evi.quote.trim()) continue;
      const badge = evi.verified ? "Verified quote" : "Evidence unverified";
      lines.push(`- ${evi.label.trim()} (${badge}): "${evi.quote.trim()}"`);
    }
  }
  return lines.join("\n");
}

export function formatBriefForCopy(brief: ProjectBrief): string {
  const lines: string[] = [];

  lines.push(`${brief.briefTitle} — BriefReady`);
  lines.push(`Category: ${brief.projectCategory}`);
  lines.push(`Generated: ${new Date(brief.generatedAt).toLocaleDateString()}`);
  lines.push("");
  lines.push("## Overview");
  lines.push(`- Summary: ${brief.executiveSummary}`);
  lines.push(`- Objective: ${brief.projectObjective}`);
  lines.push(`- Target Audience: ${brief.targetAudience}`);
  lines.push(
    `- Indicative Completeness Score: ${brief.completeness.score}% (${brief.completeness.statusLabel}) — indicative estimate`
  );
  if (brief.completeness.whyNotHigher.length > 0) {
    lines.push("- Why score is not higher:");
    for (const reason of brief.completeness.whyNotHigher) {
      lines.push(`  - ${reason}`);
    }
  }
  lines.push("");

  lines.push("## What Needs Your Attention (Priority Action Center)");
  for (const act of brief.priorityActions) {
    lines.push(`- [${act.priority}] ${act.title}`);
    lines.push(`  Why it matters: ${act.whyItMatters}`);
    lines.push(`  Suggested next action: ${act.suggestedAction}`);
  }
  lines.push("");

  lines.push("## Project Readiness Checklist");
  for (const item of brief.readinessChecklist) {
    lines.push(
      `- [${item.completed ? "x" : " "}] ${item.label} (${
        item.confirmedBy === "user"
          ? "User confirmed"
          : item.confirmedBy === "request"
            ? "Supported by request"
            : "Pending"
      })`
    );
  }
  lines.push("");

  lines.push(formatConfirmedRequirementsSection(brief));
  lines.push("");
  lines.push(formatSimpleListSection("Unclear Information", brief.unclearInformation));
  lines.push("");
  lines.push(formatSimpleListSection("Missing Decisions", brief.missingDecisions));
  lines.push("");
  lines.push(formatScopeRisksSection(brief));
  lines.push("");
  lines.push(formatAssumptionsSection(brief));
  lines.push("");
  lines.push(formatSimpleListSection("Dependencies", brief.dependencies));
  lines.push("");
  lines.push(formatSimpleListSection("Project Constraints", brief.projectConstraints));
  lines.push("");
  lines.push(formatDeliverablesSection(brief));
  lines.push("");
  lines.push(formatClientQuestionsSection(brief));
  lines.push("");
  lines.push(formatEvidenceSection(brief));
  lines.push("");
  lines.push(formatSimpleListSection("Recommended Next Steps", brief.recommendedNextSteps));
  lines.push("");
  lines.push("## Client Communication Draft");
  lines.push(brief.clientMessageDraft);

  return lines.join("\n");
}
