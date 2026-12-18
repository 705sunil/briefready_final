import {
  buildStructuredEstimateAndProposal,
  recalculateEstimationDraft,
  syncProposalWithEstimation,
} from "@/lib/estimation-proposal-engine";
import {
  analyzeScopeDiffWithDemoRules,
  formatBaselineFromBrief,
  formatScopeDiffForCopy,
  mapAiScopeDiffToReport,
  normalizeScopeDiffReport,
} from "@/lib/scope-diff-engine";
import type { ProjectBrief } from "@/types/brief";
import type {
  EstimationDraft,
  MeetingActionItem,
  MeetingNotesAnalysis,
  ProposalDocument,
} from "@/types/workspace";

export {
  analyzeScopeDiffWithDemoRules,
  buildStructuredEstimateAndProposal,
  formatBaselineFromBrief,
  formatScopeDiffForCopy,
  mapAiScopeDiffToReport,
  normalizeScopeDiffReport,
  recalculateEstimationDraft,
  syncProposalWithEstimation,
};

export function analyzeMeetingNotesWithDemoRules(
  notesText: string
): MeetingNotesAnalysis {
  const lines = notesText
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((l) => l.length > 4);

  const decisions: string[] = [];
  const actionItems: MeetingActionItem[] = [];
  const newRequirements: string[] = [];
  const pendingQuestions: string[] = [];

  for (const line of lines) {
    if (
      /^(hi+|hello+|hey+|good\s*(morning|afternoon|evening)|thanks?\s*(for\s+joining|everyone|all)?|thank\s+you(\s+all)?|welcome(\s+everyone)?|let'?s\s+get\s+started|talk\s+soon|see\s+you|bye+|cheers|sounds?\s+good|noted|ok(?:ay)?)[!.,\s]*$/i.test(
        line
      )
    ) {
      continue;
    }

    // Only extract owner if explicitly formatted like "Owner: John" or "@Priya" or "Priya will share..."
    const nonOwnerPrefixes =
      /^(Need|Want|Have|Try|Plan|Going|Remember|Please|Decided|Agreed|Approved|Confirmed|We|They|Team|Client|Everyone|Someone|Anyone|Send|Share|Prepare|Review|Schedule)$/i;
    const explicitOwnerMatch =
      line.match(/\b(?:owner|assigned to|by)\s*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i) ||
      line.match(/@([A-Za-z0-9_]+)/);
    const subjectVerbMatch = line.match(/^([A-Z][a-z]+)\s+(?:will|to)\s+/);
    const matchedSubject =
      subjectVerbMatch && !nonOwnerPrefixes.test(subjectVerbMatch[1])
        ? subjectVerbMatch[1]
        : null;
    const owner = explicitOwnerMatch?.[1] || matchedSubject || "Not specified";

    if (/\?$/.test(line) || /\b(tbd|open question|need to confirm|need to clarify|check with|unclear)\b/i.test(line)) {
      pendingQuestions.push(line);
    } else if (/\b(decided|agreed|approved|confirmed|finalized|will use|chosen|settled on|decision:)\b/i.test(line)) {
      decisions.push(line);
    } else if (/\b(add|also need|new requirement|include|must support|wants?)\b/i.test(line)) {
      newRequirements.push(line);
    } else if (/\b(action|todo|follow up|send|share|prepare|review|schedule|set up|will|to )\b/i.test(line)) {
      actionItems.push({ item: line, owner });
    }
  }

  return {
    id: `notes-${Date.now()}`,
    notesText,
    analyzedAt: new Date().toISOString(),
    sourceMode: "demo",
    decisions,
    actionItems,
    newRequirements,
    pendingQuestions,
  };
}

export function generateProposalFromBrief(brief: ProjectBrief): ProposalDocument {
  return buildStructuredEstimateAndProposal(brief).proposal;
}

export function buildInitialEstimateFromBrief(brief: ProjectBrief): EstimationDraft {
  return buildStructuredEstimateAndProposal(brief).estimation;
}
