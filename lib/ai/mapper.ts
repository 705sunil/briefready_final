import type { AiAnalysisPayload } from "@/lib/ai/schemas";
import { verifyExactQuote } from "@/lib/ai/verify-evidence";
import { computeCompletenessAssessment } from "@/lib/completeness";
import { buildClientMessageDraft } from "@/lib/demo-brief-generator";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import type {
  BriefItem,
  ClientQuestionItem,
  EvidenceItem,
  ProjectBrief,
  ReadinessChecklistItem,
  ReadinessKey,
  RequirementItem,
  ScopeRiskItem,
} from "@/types/brief";

const DEFAULT_READINESS_LABELS: Record<ReadinessKey, string> = {
  objective: "Project objective",
  audience: "Target audience",
  features: "Required features",
  deliverables: "Deliverables",
  timeline: "Timeline",
  budget: "Budget",
  platform: "Platform",
  integrations: "Integrations",
};

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

export function mapAiPayloadToProjectBrief(params: {
  payload: AiAnalysisPayload;
  originalRequestText: string;
  validationClassification:
    | "valid_project_request"
    | "incomplete_valid_project_idea";
  contradictions: string[];
  provider: "openai" | "gemini";
  model: string;
}): ProjectBrief {
  const {
    payload,
    originalRequestText,
    validationClassification,
    contradictions,
    provider,
    model,
  } = params;

  const confirmedRequirements: RequirementItem[] =
    payload.confirmed_requirements.map((req, idx) => {
      const candidate = verifyExactQuote(originalRequestText, req.source_quote);
      const verifiedQuote = isMeaningfulEvidenceQuote(originalRequestText, candidate)
        ? candidate
        : null;
      return {
        id: makeId("ai-req", idx),
        text: req.requirement,
        sourceQuote: verifiedQuote,
        evidenceStatus: verifiedQuote ? "verified" : "unverified",
      };
    });

  const evidenceMap = new Map<string, EvidenceItem>();
  payload.original_request_evidence.forEach((evi, idx) => {
    const candidate = verifyExactQuote(originalRequestText, evi.quote);
    if (candidate && isMeaningfulEvidenceQuote(originalRequestText, candidate)) {
      evidenceMap.set(candidate, {
        id: makeId("ai-evi", idx),
        label: evi.label,
        quote: candidate,
        verified: true,
      });
    }
  });

  const scopeRisks: ScopeRiskItem[] = payload.risks.map((risk, idx) => {
    const exactQuote = verifyExactQuote(originalRequestText, risk.source_quote);
    const meaningfulQuote =
      exactQuote && isMeaningfulEvidenceQuote(originalRequestText, exactQuote)
        ? exactQuote
        : null;
    return {
      id: makeId("ai-risk", idx),
      title: risk.title,
      severity: risk.severity,
      whyItMatters: risk.explanation,
      sourceEvidence: meaningfulQuote,
    };
  });

  for (const contradiction of contradictions) {
    scopeRisks.unshift({
      id: makeId("ai-contra", scopeRisks.length),
      title: "Contradictory technical or scope requirements detected",
      severity: "High",
      whyItMatters: contradiction,
      sourceEvidence: null,
    });
  }

  const readinessByKey = new Map(
    payload.readiness_status.map((item) => [item.key, item])
  );
  const readinessChecklist: ReadinessChecklistItem[] = (
    Object.keys(DEFAULT_READINESS_LABELS) as ReadinessKey[]
  ).map((key) => {
    const entry = readinessByKey.get(key);
    const completed = Boolean(entry?.completed);
    return {
      key,
      label: entry?.label || DEFAULT_READINESS_LABELS[key],
      completed,
      confirmedBy: completed ? "request" : "pending",
      evidenceNote:
        entry?.evidence_note ||
        (completed
          ? "Supported by request details."
          : "Not specified in the original request."),
    };
  });

  const unclearInformation: BriefItem[] = payload.unclear_requirements.map(
    (text, idx) => ({ id: makeId("ai-unc", idx), text })
  );
  const missingDecisions: BriefItem[] = payload.missing_decisions.map(
    (text, idx) => ({ id: makeId("ai-mis", idx), text })
  );

  const questionsForClient: ClientQuestionItem[] = payload.client_questions.map(
    (q, idx) => ({
      id: makeId("ai-q", idx),
      question: q.question,
      priority: q.priority,
      reason: q.reason,
      status: "Pending",
      answerNotes: "",
    })
  );

  const completeness = computeCompletenessAssessment(
    readinessChecklist,
    unclearInformation.length,
    missingDecisions.length,
    scopeRisks
  );
  if (payload.indicative_completeness.why_not_higher.length > 0) {
    completeness.whyNotHigher =
      payload.indicative_completeness.why_not_higher.slice(0, 3);
  }
  if (payload.indicative_completeness.to_improve.length > 0) {
    completeness.toImprove = payload.indicative_completeness.to_improve.slice(0, 4);
  }

  const providerLabel = provider === "openai" ? "OpenAI" : "Google Gemini";

  return {
    id: `ai-brief-${Date.now()}`,
    briefTitle: payload.project_title,
    executiveSummary: payload.project_summary,
    projectObjective: payload.project_objective,
    targetAudience: payload.target_audience,
    projectCategory: payload.project_category,
    validationClassification,
    contradictionsDetected: contradictions.map((text, idx) => ({
      id: makeId("contra", idx),
      text,
    })),
    sourceMode: "ai",
    sourceNote: `Live AI Analysis via ${providerLabel} (${model}). Schema-validated with Zod and checked for verbatim source quotes.`,
    analysisProvider: {
      mode: "ai",
      providerName: providerLabel,
      model,
      note: `Generated by ${providerLabel} (${model})`,
    },
    generatedAt: new Date().toISOString(),
    originalRequestText,
    completeness,
    priorityActions: payload.priority_actions.slice(0, 3).map((act, idx) => ({
      id: makeId("ai-act", idx),
      title: act.title,
      priority: act.priority,
      whyItMatters: act.why_it_matters,
      suggestedAction: act.suggested_next_action,
    })),
    readinessChecklist,
    confirmedRequirements,
    unclearInformation,
    missingDecisions,
    scopeRisks,
    assumptionsToConfirm: payload.assumptions.map((asm, idx) => ({
      id: makeId("ai-asm", idx),
      feature: asm.feature,
      rationale: asm.rationale,
      statusLabel: "Not specified — confirm before including",
    })),
    deliverablesChecklist: payload.deliverables.map((text, idx) => ({
      id: makeId("ai-del", idx),
      text,
      completed: false,
    })),
    questionsForClient,
    dependencies: payload.dependencies.map((text, idx) => ({
      id: makeId("ai-dep", idx),
      text,
    })),
    projectConstraints: payload.project_constraints.map((text, idx) => ({
      id: makeId("ai-con", idx),
      text,
    })),
    recommendedNextSteps: payload.recommended_next_steps.map((text, idx) => ({
      id: makeId("ai-step", idx),
      text,
    })),
    originalRequestEvidence: Array.from(evidenceMap.values()),
    clientMessageDraft: buildClientMessageDraft(
      payload.project_title,
      questionsForClient,
      missingDecisions
    ),
  };
}
