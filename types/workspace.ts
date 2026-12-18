import type { ProjectBrief, SeverityLevel } from "@/types/brief";

export type ProjectStatus =
  | "Draft"
  | "In Discovery"
  | "Ready for Proposal"
  | "Shared"
  | "Under Review"
  | "Changes Requested"
  | "Approved"
  | "Revoked";

export interface ProjectVersion {
  versionId: string;
  createdAt: string;
  label: string;
  originalRequestText: string;
  briefSnapshot: ProjectBrief;
}

export type ScopeBaselineSource = "original-request" | "approved-brief";

export interface ScopeAddedRemovedItem {
  id: string;
  description: string;
  sourceQuote: string | null;
  verified: boolean;
}

export interface ScopeModifiedItem {
  id: string;
  aspect: string;
  originalValue: string;
  revisedValue: string;
  originalQuote: string | null;
  revisedQuote: string | null;
  originalVerified: boolean;
  revisedVerified: boolean;
}

export type ScopeParameterCategory =
  | "Quantity"
  | "Price / Budget"
  | "Deadline / Timeline"
  | "Scale / Limit";

export interface ScopeParameterChange {
  id: string;
  category: ScopeParameterCategory;
  parameter: string;
  originalValue: string;
  revisedValue: string;
  originalQuote: string | null;
  revisedQuote: string | null;
  originalVerified: boolean;
  revisedVerified: boolean;
  directionNote: string;
}

export interface ScopeImpactAssessment {
  isIndicativeOnly: true;
  disclaimer: string;
  workloadImpact: string;
  costImpact: string;
  timelineImpact: string;
}

export interface ScopeDiffReport {
  id: string;
  baselineSource?: ScopeBaselineSource;
  baselineText?: string;
  revisedRequestText: string;
  analyzedAt: string;
  sourceMode: "ai" | "demo";
  providerName?: string;
  hasMeaningfulChanges?: boolean;
  changeSummary?: string;
  addedRequirements: string[];
  removedRequirements: string[];
  modifiedRequirements: string[];
  addedItems?: ScopeAddedRemovedItem[];
  removedItems?: ScopeAddedRemovedItem[];
  modifiedItems?: ScopeModifiedItem[];
  parameterChanges?: ScopeParameterChange[];
  potentialScopeExpansion: string[];
  conflictingRequirements: string[];
  approvalQuestions: string[];
  impactAssessment?: ScopeImpactAssessment;
}

export type SupportedCurrency = "INR" | "USD" | "EUR" | "GBP";
export type PricingMode = "hourly" | "fixed";
export type EffortDisplayUnit = "hours" | "days";

export interface EstimationTask {
  id: string;
  name: string;
  description: string;
  priority: SeverityLevel;
  dependencies: string[];
  minHours: number;
  maxHours: number;
  isCriticalPath: boolean;
  phaseLabel: string;
  sourceRequirement: string | null;
  uncertaintyNote: string;
}

export interface TimelinePhaseItem {
  id: string;
  phase: string;
  tasks: string[];
  durationRange: string;
  dependsOn: string;
  hasCriticalTask: boolean;
}

export interface PaymentMilestoneItem {
  id: string;
  title: string;
  percentage: number;
  dueTrigger: string;
  amountLabel: string;
}

export interface ProposalDocument {
  generatedAt: string;
  sourceMode?: "ai" | "demo";
  providerName?: string;
  isIndicativeEstimate?: true;
  projectOverview: string;
  scopeOfWork: string[];
  proposedSolution?: string;
  deliverables: string[];
  assumptions?: string[];
  exclusions: string[];
  timelineNote: string;
  timelineSchedule?: TimelinePhaseItem[];
  budgetNote: string;
  estimatedCostSummary?: string;
  revisionPolicy?: string;
  paymentMilestones?: PaymentMilestoneItem[];
  clientResponsibilities: string[];
  nextSteps?: string[];
  missingInputs?: string[];
  approvalSection: string;
}

export interface MeetingActionItem {
  item: string;
  owner: string;
}

export interface MeetingNotesAnalysis {
  id: string;
  notesText: string;
  analyzedAt: string;
  sourceMode: "ai" | "demo";
  decisions: string[];
  actionItems: MeetingActionItem[];
  newRequirements: string[];
  pendingQuestions: string[];
}

export interface EstimationDraft {
  isIndicativeOnly: true;
  generatedAt?: string;
  sourceMode?: "ai" | "demo";
  providerName?: string;
  complexity: SeverityLevel | "Very High";
  effortUnit?: EffortDisplayUnit;
  hoursPerDay?: number;
  pricingMode?: PricingMode;
  currency?: SupportedCurrency;
  rateAmount?: number | null;
  contingencyPercent?: number;
  totalMinHours?: number;
  totalMaxHours?: number;
  effortRange: string;
  durationRange: string;
  timelineDisclaimer?: string;
  baseCostSummary?: string;
  contingencyCostSummary?: string;
  costRange: string;
  tasks?: EstimationTask[];
  timelineSchedule?: TimelinePhaseItem[];
  criticalTasks?: string[];
  dependencies: string[];
  assumptions: string[];
  unclearExcludedScope?: string[];
  missingForAccurateEstimate: string[];
}

export type FeedbackDecisionStatus = "Pending" | "Accepted" | "Rejected";

export interface ClientClarificationAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface ClientSuggestedChange {
  id: string;
  targetArea:
    | "Requirements"
    | "Deliverables"
    | "Timeline"
    | "Budget / Cost"
    | "Assumptions & Exclusions"
    | "General";
  description: string;
  reason: string;
  decisionStatus: FeedbackDecisionStatus;
  freelancerNote: string;
  decidedAt: string | null;
}

export interface ClientSubmissionRecord {
  id: string;
  shareId: string;
  versionId: string;
  scopeDigest: string;
  kind: "clarification" | "change_request" | "approval";
  clientName: string;
  clientEmail: string | null;
  comment: string;
  clarificationAnswers: ClientClarificationAnswer[];
  suggestedChanges: ClientSuggestedChange[];
  createdAt: string;
}

export interface ApprovedVersionRecord {
  approvalId: string;
  versionId: string;
  versionLabel: string;
  approvedAt: string;
  approvedBy: string;
  scopeDigest: string;
  briefSnapshot: ProjectBrief;
  proposalSnapshot: ProposalDocument | null;
}

export interface ShareLinkClientMetadata {
  shareId: string;
  versionId: string;
  scopeDigest: string;
  projectName: string;
  status: ProjectStatus;
  expiresAt: string;
  revokedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  approvedVersionId: string | null;
  approvedScopeDigest: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharedBriefClientSnapshot {
  projectName: string;
  brief: ProjectBrief;
  proposal: ProposalDocument | null;
  estimationSummary: {
    isIndicativeOnly: true;
    complexity: SeverityLevel | "Very High";
    effortRange: string;
    durationRange: string;
    costRange: string;
  } | null;
}

export interface LocalShareReference {
  shareId: string;
  ownerToken: string;
  shareUrl: string;
  versionId: string;
  scopeDigest: string;
  expiresAt: string;
  createdAt: string;
}

export interface SavedProject {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  originalRequestText: string;
  brief: ProjectBrief;
  versions: ProjectVersion[];
  scopeDiffs: ScopeDiffReport[];
  proposal: ProposalDocument | null;
  meetingNotes: MeetingNotesAnalysis[];
  estimation: EstimationDraft | null;
  approvedVersions?: ApprovedVersionRecord[];
  activeApproval?: ApprovedVersionRecord | null;
  requiresReapproval?: boolean;
  reapprovalReason?: string | null;
  shareRef?: LocalShareReference | null;
  clientSubmissions?: ClientSubmissionRecord[];
}

export type AppSectionView =
  | "dashboard"
  | "new-analysis"
  | "projects"
  | "templates"
  | "settings";

export type WorkspaceMode = "demo" | "authenticated";

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  isDemo: boolean;
}

export interface SystemHealthStatus {
  aiConfigured: boolean;
  aiProvider: "openai" | "gemini" | null;
  aiModel: string | null;
  authConfigured?: boolean;
  databaseConfigured: boolean;
  databaseProvider: "supabase" | null;
  shareStorageConfigured?: boolean;
  shareStorageBlocker?: string | null;
  demoAccessConfigured?: boolean;
}
