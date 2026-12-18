import { z } from "zod";

export const PROJECT_CATEGORIES = [
  "Website",
  "Mobile Application",
  "Desktop Software",
  "SaaS Product",
  "AI Application",
  "Automation System",
  "Business Software",
  "College Project",
  "Event Management System",
  "E-Commerce",
  "Portfolio Website",
  "Social Media Campaign",
  "Graphic Design",
  "UI/UX Design",
  "Digital Marketing",
  "Content Creation",
  "Freelance Services",
  "Custom Software Idea",
  "General / Uncategorized",
] as const;

export const SEVERITY_LEVELS = ["High", "Medium", "Low"] as const;

export const AiClassificationSchema = z.object({
  classification: z.enum([
    "valid_project_request",
    "incomplete_valid_project_idea",
    "invalid_random_text",
    "casual_conversation",
    "unrelated_query",
    "unsupported_or_unsafe",
  ]),
  reason: z.string().min(1),
  suggestion: z.string().default(""),
});

export const AiAnalysisResponseSchema = z.object({
  project_title: z.string().min(1),
  project_summary: z.string().min(1),
  project_objective: z.string().min(1),
  target_audience: z.string().min(1),
  project_category: z.enum(PROJECT_CATEGORIES),
  confirmed_requirements: z.array(
    z.object({
      requirement: z.string().min(1),
      source_quote: z.string().nullable().default(null),
    })
  ),
  unclear_requirements: z.array(z.string().min(1)),
  missing_decisions: z.array(z.string().min(1)),
  original_request_evidence: z.array(
    z.object({
      label: z.string().min(1),
      quote: z.string().min(1),
    })
  ),
  deliverables: z.array(z.string().min(1)),
  client_questions: z.array(
    z.object({
      question: z.string().min(1),
      priority: z.enum(SEVERITY_LEVELS),
      reason: z.string().min(1),
    })
  ),
  assumptions: z.array(
    z.object({
      feature: z.string().min(1),
      rationale: z.string().min(1),
    })
  ),
  risks: z.array(
    z.object({
      title: z.string().min(1),
      severity: z.enum(SEVERITY_LEVELS),
      explanation: z.string().min(1),
      source_quote: z.string().nullable().default(null),
    })
  ),
  dependencies: z.array(z.string().min(1)).default([]),
  project_constraints: z.array(z.string().min(1)).default([]),
  indicative_completeness: z.object({
    score: z.number().min(0).max(100),
    status_label: z.enum([
      "Needs clarification",
      "Almost ready",
      "Ready for review",
    ]),
    summary: z.string().min(1),
    why_not_higher: z.array(z.string().min(1)),
    to_improve: z.array(z.string().min(1)),
  }),
  readiness_status: z.array(
    z.object({
      key: z.enum([
        "objective",
        "audience",
        "features",
        "deliverables",
        "timeline",
        "budget",
        "platform",
        "integrations",
      ]),
      label: z.string().min(1),
      completed: z.boolean(),
      evidence_note: z.string().min(1),
    })
  ),
  priority_actions: z
    .array(
      z.object({
        title: z.string().min(1),
        priority: z.enum(SEVERITY_LEVELS),
        why_it_matters: z.string().min(1),
        suggested_next_action: z.string().min(1),
      })
    )
    .max(5),
  recommended_next_steps: z.array(z.string().min(1)),
});

export type AiAnalysisPayload = z.infer<typeof AiAnalysisResponseSchema>;

export const ScopeDiffAiSchema = z.object({
  has_meaningful_changes: z.boolean().default(true),
  change_summary: z.string().min(1),
  added_items: z
    .array(
      z.object({
        description: z.string().min(1),
        source_quote: z.string().nullable().default(null),
      })
    )
    .default([]),
  removed_items: z
    .array(
      z.object({
        description: z.string().min(1),
        source_quote: z.string().nullable().default(null),
      })
    )
    .default([]),
  modified_items: z
    .array(
      z.object({
        aspect: z.string().min(1),
        original_value: z.string().min(1),
        revised_value: z.string().min(1),
        original_quote: z.string().nullable().default(null),
        revised_quote: z.string().nullable().default(null),
      })
    )
    .default([]),
  parameter_changes: z
    .array(
      z.object({
        category: z.enum([
          "Quantity",
          "Price / Budget",
          "Deadline / Timeline",
          "Scale / Limit",
        ]),
        parameter: z.string().min(1),
        original_value: z.string().min(1),
        revised_value: z.string().min(1),
        original_quote: z.string().nullable().default(null),
        revised_quote: z.string().nullable().default(null),
        direction_note: z.string().default(""),
      })
    )
    .default([]),
  potential_scope_creep: z.array(z.string()).default([]),
  conflicting_requirements: z.array(z.string()).default([]),
  impact_assessment: z
    .object({
      workload_impact: z.string().min(1),
      cost_impact: z.string().min(1),
      timeline_impact: z.string().min(1),
    })
    .default({
      workload_impact: "Not specified — review changed requirements before sizing effort.",
      cost_impact: "Not specified — no confirmed budget delta provided.",
      timeline_impact: "Not specified — confirm milestone dates against updated scope.",
    }),
  clarification_questions: z.array(z.string()).default([]),
});

export type ScopeDiffAiPayload = z.infer<typeof ScopeDiffAiSchema>;

export const MeetingNotesAiSchema = z.object({
  decisions: z.array(z.string()),
  action_items: z.array(
    z.object({
      item: z.string().min(1),
      owner: z.string().min(1),
    })
  ),
  new_requirements: z.array(z.string()),
  pending_questions: z.array(z.string()),
});

export const EstimationProposalAiSchema = z.object({
  complexity: z.enum(["Low", "Medium", "High", "Very High"]),
  tasks: z
    .array(
      z.object({
        name: z.string().min(1),
        description: z.string().min(1),
        priority: z.enum(SEVERITY_LEVELS),
        dependencies: z.array(z.string()).default([]),
        min_hours: z.number().min(0).max(2000),
        max_hours: z.number().min(0).max(2000),
        is_critical_path: z.boolean().default(false),
        phase_label: z.string().min(1),
        source_requirement: z.string().nullable().default(null),
        uncertainty_note: z.string().default(""),
      })
    )
    .min(1)
    .max(25),
  timeline_notes: z.string().min(1),
  assumptions: z.array(z.string()).default([]),
  proposed_solution: z.string().min(1),
  exclusions: z.array(z.string()).default([]),
  revision_policy: z.string().min(1),
  client_responsibilities: z.array(z.string()).default([]),
  next_steps: z.array(z.string()).default([]),
});

export type EstimationProposalAiPayload = z.infer<
  typeof EstimationProposalAiSchema
>;
