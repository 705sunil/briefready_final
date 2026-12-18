export type SeverityLevel = "High" | "Medium" | "Low";

export type EvidenceStatus = "verified" | "unverified";

export type CompletenessStatusLabel =
  | "Needs clarification"
  | "Almost ready"
  | "Ready for review";

export type RequestClassification =
  | "valid_project_request"
  | "incomplete_valid_project_idea"
  | "invalid_random_text"
  | "casual_conversation"
  | "unrelated_query"
  | "unsupported_or_unsafe"
  | "extremely_long_input";

export type ProjectCategory =
  | "Website"
  | "Mobile Application"
  | "Desktop Software"
  | "SaaS Product"
  | "AI Application"
  | "Automation System"
  | "Business Software"
  | "College Project"
  | "Event Management System"
  | "E-Commerce"
  | "Portfolio Website"
  | "Social Media Campaign"
  | "Graphic Design"
  | "UI/UX Design"
  | "Digital Marketing"
  | "Content Creation"
  | "Freelance Services"
  | "Custom Software Idea"
  | "General / Uncategorized";

export type QuestionStatus = "Pending" | "Sent" | "Answered" | "Resolved";

export type AnalysisModePreference = "auto" | "ai" | "demo";

export interface BriefItem {
  id: string;
  text: string;
}

export interface RequirementItem {
  id: string;
  text: string;
  sourceQuote: string | null;
  evidenceStatus: EvidenceStatus;
}

export interface ScopeRiskItem {
  id: string;
  title: string;
  severity: SeverityLevel;
  whyItMatters: string;
  sourceEvidence: string | null;
}

export interface AssumptionItem {
  id: string;
  feature: string;
  rationale: string;
  statusLabel: string;
}

export interface DeliverableItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface ClientQuestionItem {
  id: string;
  question: string;
  priority: SeverityLevel;
  reason: string;
  status: QuestionStatus;
  answerNotes: string;
}

export interface EvidenceItem {
  id: string;
  label: string;
  quote: string;
  verified: boolean;
}

export interface PriorityActionItem {
  id: string;
  title: string;
  priority: SeverityLevel;
  whyItMatters: string;
  suggestedAction: string;
}

export type ReadinessKey =
  | "objective"
  | "audience"
  | "features"
  | "deliverables"
  | "timeline"
  | "budget"
  | "platform"
  | "integrations";

export interface ReadinessChecklistItem {
  key: ReadinessKey;
  label: string;
  completed: boolean;
  confirmedBy: "request" | "user" | "pending";
  evidenceNote: string;
}

export interface CompletenessAssessment {
  score: number;
  statusLabel: CompletenessStatusLabel;
  summary: string;
  whyNotHigher: string[];
  toImprove: string[];
  isIndicativeOnly: true;
}

export interface AnalysisProviderInfo {
  mode: "ai" | "demo";
  providerName: string;
  model?: string;
  note: string;
}

export interface ProjectBrief {
  id: string;
  briefTitle: string;
  executiveSummary: string;
  projectObjective: string;
  targetAudience: string;
  projectCategory: ProjectCategory;
  validationClassification:
    | "valid_project_request"
    | "incomplete_valid_project_idea";
  contradictionsDetected: BriefItem[];
  sourceMode: "demo-preview" | "ai";
  sourceNote: string;
  analysisProvider: AnalysisProviderInfo;
  generatedAt: string;
  originalRequestText: string;
  completeness: CompletenessAssessment;
  priorityActions: PriorityActionItem[];
  readinessChecklist: ReadinessChecklistItem[];
  confirmedRequirements: RequirementItem[];
  unclearInformation: BriefItem[];
  missingDecisions: BriefItem[];
  scopeRisks: ScopeRiskItem[];
  assumptionsToConfirm: AssumptionItem[];
  deliverablesChecklist: DeliverableItem[];
  questionsForClient: ClientQuestionItem[];
  dependencies: BriefItem[];
  projectConstraints: BriefItem[];
  recommendedNextSteps: BriefItem[];
  originalRequestEvidence: EvidenceItem[];
  clientMessageDraft: string;
}
