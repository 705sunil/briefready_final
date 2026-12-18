/**
 * Strict filter ensuring only meaningful, verbatim project evidence is extracted.
 * Excludes greetings, closings, signatures, and conversational filler.
 */

const GREETING_OR_CLOSING_PATTERN =
  /^(hi+|hello+|hey+|dear\b|greetings\b|good\s+(morning|afternoon|evening)|hope\s+you('re|\s+are)\s+(doing\s+)?well|thanks\b|thank\s+you\b|best\s+regards\b|regards\b|cheers\b|sincerely\b|let\s+us\s+know\b|let\s+me\s+know\b|looking\s+forward\b)/i;

const MEANINGFUL_EVIDENCE_SIGNAL =
  /\b(need|want|build|create|develop|design|launch|revamp|redesign|website|web\s*app|app|application|store|e-?commerce|catalog|product|checkout|payment|cart|shipping|portfolio|gallery|page|pages|dashboard|screen|screens|portal|system|crm|cms|api|integrat|booking|quote|registration|event|fest|hackathon|schedule|campaign|reels|carousel|social\s*media|influencer|marketing|seo|mobile|ios|android|desktop|offline|cloud|budget|week|weeks|month|deadline|launch|q[1-4]|users|buyers|customers|attendees|students|skus|photos|figma|brand|copy|review|offer|discount|promo|login|auth|fees)\b/i;

export function isMeaningfulEvidenceQuote(
  originalRequestText: string,
  candidate: string | null | undefined
): boolean {
  if (!candidate) return false;
  const trimmed = candidate.trim().replace(/^["'“”]+|["'“”]+$/g, "");
  if (trimmed.length < 16) return false;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;

  if (GREETING_OR_CLOSING_PATTERN.test(trimmed)) return false;

  // Must exist verbatim in the original request
  if (!originalRequestText.includes(trimmed)) return false;

  // Must support an actual requirement, decision, constraint, asset, or deliverable
  return MEANINGFUL_EVIDENCE_SIGNAL.test(trimmed);
}

export function extractMeaningfulSentences(originalRequestText: string): string[] {
  return originalRequestText
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => isMeaningfulEvidenceQuote(originalRequestText, s));
}
