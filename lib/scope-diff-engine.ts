import type { ScopeDiffAiPayload } from "@/lib/ai/schemas";
import { verifyExactQuote } from "@/lib/ai/verify-evidence";
import { detectContradictions } from "@/lib/request-validator";
import type { ProjectBrief } from "@/types/brief";
import type {
  ScopeAddedRemovedItem,
  ScopeBaselineSource,
  ScopeDiffReport,
  ScopeImpactAssessment,
  ScopeModifiedItem,
  ScopeParameterCategory,
  ScopeParameterChange,
} from "@/types/workspace";

const GREETING_CLAUSE_RE =
  /^(hi+|hello+|hey+|dear\b|greetings\b|good\s+(morning|afternoon|evening)|thanks\b|thank\s+you\b|best\s+regards\b|regards\b|cheers\b)[!.,\s]*$/i;

const LEADING_GREETING_STRIP_RE =
  /^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening))(?:\s+(?:team|all|there|everyone))?[,!.:;\s]+/i;

const TRAILING_CLOSING_STRIP_RE =
  /[.!,\s]+(?:thanks|thank\s+you|best\s+regards|regards|cheers)[!.\s]*$/i;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "also",
  "plus",
  "please",
  "kindly",
  "just",
  "need",
  "needs",
  "want",
  "wants",
  "would",
  "like",
  "could",
  "should",
  "must",
  "have",
  "has",
  "featuring",
  "including",
  "features",
  "feature",
  "our",
  "your",
  "their",
  "team",
  "client",
  "clients",
]);

const TOKEN_SYNONYMS: Record<string, string> = {
  create: "build",
  develop: "build",
  make: "build",
  site: "website",
  webpage: "website",
  webpages: "website",
  application: "app",
  applications: "app",
  shop: "store",
  storefront: "store",
  ecommerce: "ecommerce",
  eshop: "ecommerce",
  incorporating: "with",
};

interface ExtractedParam {
  key: string;
  category: ScopeParameterCategory;
  parameter: string;
  rawValue: string;
  numericValue: number | null;
  unitLabel: string;
  quote: string;
}

const FEATURE_CONCEPTS: Array<{
  id: string;
  label: string;
  pattern: RegExp;
  highCreepRisk?: boolean;
}> = [
  { id: "payment", label: "Online payment gateway / payment processing", pattern: /\b(payments?|payment\s+gateway|razorpay|stripe|paypal|upi)\b/i, highCreepRisk: true },
  { id: "checkout", label: "Checkout flow", pattern: /\bcheckout\b/i, highCreepRisk: true },
  { id: "cart", label: "Shopping cart", pattern: /\b(shopping\s+cart|cart)\b/i, highCreepRisk: true },
  { id: "auth", label: "User authentication / accounts", pattern: /\b(login|sign\s*up|authentication|user\s+accounts?|roles?)\b/i, highCreepRisk: true },
  { id: "admin", label: "Admin dashboard / management panel", pattern: /\b(admin\s+(?:panel|dashboard|portal)|backoffice)\b/i, highCreepRisk: true },
  { id: "catalog", label: "Product catalog / listings", pattern: /\b(product\s+catalog|catalog|product\s+listings?)\b/i },
  { id: "gallery", label: "Portfolio / media gallery", pattern: /\b(galler(?:y|ies)|photo\s+showcase)\b/i },
  { id: "blog", label: "Blog / articles section", pattern: /\b(blog|articles?)\b/i },
  { id: "contact", label: "Contact / inquiry form", pattern: /\b(contact\s*(?:form|page)|inquiry\s+form)\b/i },
  { id: "booking", label: "Booking / appointment scheduling", pattern: /\b(booking|appointments?|scheduling|calendar)\b/i, highCreepRisk: true },
  { id: "analytics", label: "Analytics & reporting dashboard", pattern: /\b(analytics|reporting|metrics\s+dashboard)\b/i, highCreepRisk: true },
  { id: "notifications", label: "Email / push notifications", pattern: /\b(notifications?|alerts?|email\s+reminders?)\b/i },
  { id: "search", label: "Search & category filters", pattern: /\b(search|filtering|filters?)\b/i },
  { id: "reviews", label: "Customer reviews & ratings", pattern: /\b(reviews?|ratings?)\b/i },
  { id: "discounts", label: "Promotional codes & discounts", pattern: /\b(promo\s+codes?|discounts?|coupons?)\b/i },
  { id: "inventory", label: "Inventory tracking", pattern: /\b(inventory|stock\s+tracking)\b/i, highCreepRisk: true },
  { id: "shipping", label: "Shipping & delivery rules", pattern: /\b(shipping|delivery\s+tracking|tax\s+rules?)\b/i },
  { id: "crm", label: "CRM / ERP external integration", pattern: /\b(crm|erp|salesforce|hubspot|zoho|webhook)\b/i, highCreepRisk: true },
  { id: "subscriptions", label: "Recurring subscriptions / billing", pattern: /\b(subscriptions?|recurring\s+billing|saas\s+billing)\b/i, highCreepRisk: true },
  { id: "multilang", label: "Multi-language localization", pattern: /\b(multi-?language|localization|translations?)\b/i, highCreepRisk: true },
  { id: "mobile_app", label: "Native / mobile application", pattern: /\b(mobile\s+app(?:lication)?|ios\s+and\s+android)\b/i, highCreepRisk: true },
  { id: "chat", label: "Live chat / messaging", pattern: /\b(live\s+chat|messaging|chatbot)\b/i, highCreepRisk: true },
  { id: "cms", label: "Self-editable CMS", pattern: /\b(cms|content\s+management)\b/i },
  { id: "export", label: "CSV / PDF data export", pattern: /\b(csv\s+export|pdf\s+export|export\s+reports?)\b/i },
];

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeWhitespaceLower(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function stripOuterGreetings(text: string): string {
  return text
    .trim()
    .replace(LEADING_GREETING_STRIP_RE, "")
    .replace(TRAILING_CLOSING_STRIP_RE, "")
    .trim();
}

export function formatBaselineFromBrief(brief: ProjectBrief): string {
  const lines: string[] = [
    `Project: ${brief.briefTitle}`,
    `Objective: ${brief.projectObjective}`,
  ];
  if (brief.confirmedRequirements.length > 0) {
    lines.push(
      `Requirements: ${brief.confirmedRequirements.map((r) => r.text).join("; ")}`
    );
  }
  if (brief.deliverablesChecklist.length > 0) {
    lines.push(
      `Deliverables: ${brief.deliverablesChecklist.map((d) => d.text).join("; ")}`
    );
  }
  const confirmedReadiness = brief.readinessChecklist.filter((r) => r.completed);
  for (const r of confirmedReadiness) {
    lines.push(`${r.label}: ${r.evidenceNote}`);
  }
  return lines.join("\n");
}

function verifyDiffQuote(
  sourceText: string,
  candidate: string | null | undefined
): string | null {
  const exact = verifyExactQuote(sourceText, candidate);
  if (!exact) return null;
  if (GREETING_CLAUSE_RE.test(exact.trim())) return null;
  return exact;
}

function findContainingClause(text: string, matchIndex: number, matchLength: number): string {
  const before = text.slice(0, matchIndex);
  const after = text.slice(matchIndex + matchLength);
  const startBoundary = Math.max(
    before.lastIndexOf("\n"),
    before.lastIndexOf("."),
    before.lastIndexOf("!"),
    before.lastIndexOf("?")
  );
  const start = startBoundary === -1 ? 0 : startBoundary + 1;
  const endOffsets = [after.indexOf("\n"), after.indexOf("."), after.indexOf("!"), after.indexOf("?")]
    .filter((i) => i !== -1);
  const relEnd = endOffsets.length > 0 ? Math.min(...endOffsets) : after.length;
  const end = matchIndex + matchLength + relEnd;
  return text.slice(start, end).trim() || text.slice(matchIndex, matchIndex + matchLength);
}

function parseNumericMagnitude(numStr: string, suffix?: string): number | null {
  const cleaned = Number(numStr.replace(/,/g, ""));
  if (!Number.isFinite(cleaned)) return null;
  const mult = (suffix ?? "").trim().toLowerCase();
  if (mult === "k") return cleaned * 1_000;
  if (mult === "m") return cleaned * 1_000_000;
  if (mult === "lakh") return cleaned * 100_000;
  if (mult === "crore") return cleaned * 10_000_000;
  return cleaned;
}

function extractParameters(text: string): ExtractedParam[] {
  const params: ExtractedParam[] = [];
  const seenKeys = new Set<string>();

  // 1. Budgets / Prices with currency symbol or currency code
  const currencyRe =
    /(?:([₹$€£]|rs\.?)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|lakh|crore)?|\b(\d[\d,]*(?:\.\d+)?)\s*(inr|usd|eur|gbp|rupees|dollars)\b)/gi;
  for (const match of text.matchAll(currencyRe)) {
    const rawValue = match[0].trim();
    const numPart = match[2] ?? match[4] ?? "";
    const multPart = match[3];
    const numericValue = parseNumericMagnitude(numPart, multPart);
    const idx = match.index ?? 0;
    const contextSlice = text.slice(Math.max(0, idx - 30), Math.min(text.length, idx + rawValue.length + 30)).toLowerCase();
    const isPrice = /\b(price|pricing|per\s+item|ticket|fee|subscription)\b/.test(contextSlice);
    const key = isPrice ? "price" : "budget";
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      params.push({
        key,
        category: "Price / Budget",
        parameter: isPrice ? "Stated Price / Fee" : "Stated Budget",
        rawValue,
        numericValue,
        unitLabel: isPrice ? "price" : "budget",
        quote: rawValue,
      });
    }
  }

  // 2. Deadlines / Durations (e.g. "6-week deadline", "3 weeks", "14 days", "2 months")
  const durationRe = /\b(\d+(?:\.\d+)?)\s*[-]?\s*(day|week|month|year)s?\b/gi;
  for (const match of text.matchAll(durationRe)) {
    const num = Number(match[1]);
    const unit = match[2].toLowerCase();
    const daysMultiplier =
      unit === "day" ? 1 : unit === "week" ? 7 : unit === "month" ? 30 : 365;
    const rawValue = match[0].trim();
    const key = "deadline-duration";
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      params.push({
        key,
        category: "Deadline / Timeline",
        parameter: "Delivery Timeline / Deadline",
        rawValue,
        numericValue: Number.isFinite(num) ? num * daysMultiplier : null,
        unitLabel: "days",
        quote: findContainingClause(text, match.index ?? 0, match[0].length),
      });
    }
  }

  // 3. Quantities & Scale (e.g. "25 products", "500 SKUs", "10 pages", "1,000 users")
  const qtyRe =
    /\b(\d[\d,]*)\s*[-]?\s*(products?|skus?|items?|categories|pages?|screens?|users?|members?|roles?|vendors?|stores?|branches?|attendees?|students?|posts?|reels?|integrations?|modules?|languages?)\b/gi;
  for (const match of text.matchAll(qtyRe)) {
    const rawNum = match[1];
    const unitRaw = match[2].toLowerCase();
    const canonicalUnit = unitRaw.endsWith("ies")
      ? `${unitRaw.slice(0, -3)}y`
      : unitRaw.endsWith("s")
        ? unitRaw.slice(0, -1)
        : unitRaw;
    const key = `qty:${canonicalUnit}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      const labelWord = canonicalUnit.charAt(0).toUpperCase() + canonicalUnit.slice(1);
      params.push({
        key,
        category:
          canonicalUnit === "user" ||
          canonicalUnit === "attendee" ||
          canonicalUnit === "vendor"
            ? "Scale / Limit"
            : "Quantity",
        parameter: `${labelWord} count`,
        rawValue: match[0].trim(),
        numericValue: parseNumericMagnitude(rawNum),
        unitLabel: canonicalUnit,
        quote: match[0].trim(),
      });
    }
  }

  return params;
}

function formatDirectionNote(orig: ExtractedParam, rev: ExtractedParam): string {
  if (orig.numericValue === null || rev.numericValue === null || orig.numericValue === 0) {
    return "Updated parameter";
  }
  const delta = rev.numericValue - orig.numericValue;
  const pct = Math.round((Math.abs(delta) / orig.numericValue) * 100);
  if (orig.category === "Deadline / Timeline") {
    return delta < 0
      ? `Shortened by ${pct}% (${orig.rawValue} -> ${rev.rawValue}) — timeline compression risk`
      : `Extended by ${pct}% (${orig.rawValue} -> ${rev.rawValue})`;
  }
  return delta > 0
    ? `Increased by ${pct}% (${orig.rawValue} -> ${rev.rawValue})`
    : `Decreased by ${pct}% (${orig.rawValue} -> ${rev.rawValue})`;
}

function splitMeaningfulClauses(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8 && !GREETING_CLAUSE_RE.test(s));
}

function tokenizeNormalized(text: string): Set<string> {
  const cleaned = stripOuterGreetings(text)
    .toLowerCase()
    .replace(/([$₹€£])\s+(\d)/g, "$1$2")
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/[^a-z0-9$₹€£\s]/g, " ");

  const tokens = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3 || /\d/.test(w))
    .map((w) => TOKEN_SYNONYMS[w] ?? w)
    .filter((w) => !STOPWORDS.has(w));

  return new Set(tokens);
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  return shared / Math.max(a.size, b.size);
}

function findVerifiedMatchSnippet(text: string, pattern: RegExp): string | null {
  const match = text.match(pattern);
  if (!match || match.index === undefined) return null;
  const snippet = match[0].trim();
  if (snippet.length >= 4 && text.includes(snippet)) {
    return findContainingClause(text, match.index, match[0].length);
  }
  return null;
}

function buildImpactAssessment(params: {
  hasChanges: boolean;
  addedItems: ScopeAddedRemovedItem[];
  removedItems: ScopeAddedRemovedItem[];
  parameterChanges: ScopeParameterChange[];
  modifiedItems: ScopeModifiedItem[];
}): ScopeImpactAssessment {
  if (!params.hasChanges) {
    return {
      isIndicativeOnly: true,
      disclaimer:
        "Indicative assessment only — no substantive requirement or constraint changes were detected.",
      workloadImpact: "No meaningful workload change detected against baseline.",
      costImpact: "No meaningful cost driver change detected against baseline.",
      timelineImpact: "No timeline shift detected against baseline.",
    };
  }

  const budgetChange = params.parameterChanges.find((p) => p.category === "Price / Budget");
  const deadlineChange = params.parameterChanges.find((p) => p.category === "Deadline / Timeline");
  const qtyChanges = params.parameterChanges.filter(
    (p) => p.category === "Quantity" || p.category === "Scale / Limit"
  );

  const workloadParts: string[] = [];
  if (params.addedItems.length > 0) {
    workloadParts.push(
      `${params.addedItems.length} added capability area(s) will increase design, build, and QA effort.`
    );
  }
  if (qtyChanges.length > 0) {
    workloadParts.push(
      `Scale/quantity shifts (${qtyChanges.map((q) => `${q.originalValue} -> ${q.revisedValue}`).join(", ")}) require revisiting pagination, search, data entry, and testing scope.`
    );
  }
  if (params.removedItems.length > 0) {
    workloadParts.push(
      `${params.removedItems.length} omitted item(s) may reduce workload if intentionally dropped.`
    );
  }
  if (workloadParts.length === 0 && params.modifiedItems.length > 0) {
    workloadParts.push(
      `${params.modifiedItems.length} modified specification(s) require effort re-estimation before sprint lock.`
    );
  }

  const costImpact = budgetChange
    ? `Client-stated budget shifted from ${budgetChange.originalValue} to ${budgetChange.revisedValue} (${budgetChange.directionNote}). Align revised fee to finalized deliverables before approval.`
    : params.addedItems.length > 0 || qtyChanges.some((q) => /increased/i.test(q.directionNote))
      ? "Added features or expanded volume typically increase cost; issue a change-order quote after clarifying details."
      : params.removedItems.length > 0
        ? "Removed items may offset cost if formally dropped from deliverables."
        : "No budget change explicitly stated; confirm whether modifications stay within original commercial terms.";

  const timelineImpact = deadlineChange
    ? `Deadline shifted from ${deadlineChange.originalValue} to ${deadlineChange.revisedValue} (${deadlineChange.directionNote}).${
        params.addedItems.length > 0 || qtyChanges.length > 0
          ? " Combined with added/expanded scope, Phase 1 feature reduction or phased delivery should be discussed."
          : ""
      }`
    : params.addedItems.length > 0
      ? "Additional features typically require extending milestones or splitting Phase 1 and Phase 2."
      : "No explicit deadline revision detected; verify target delivery date remains realistic.";

  return {
    isIndicativeOnly: true,
    disclaimer:
      "Indicative impact assessment inferred from detected changes — NOT a fixed quote, hour commitment, or client-approved schedule.",
    workloadImpact:
      workloadParts.join(" ") || "Review modified items to confirm updated delivery effort.",
    costImpact,
    timelineImpact,
  };
}

export function analyzeScopeDiffWithDemoRules(
  baselineText: string,
  revisedRequestText: string,
  baselineSource: ScopeBaselineSource = "original-request"
): ScopeDiffReport {
  const trimmedBase = baselineText.trim();
  const trimmedRev = revisedRequestText.trim();

  // Test case 6 & identical check
  if (normalizeWhitespaceLower(trimmedBase) === normalizeWhitespaceLower(trimmedRev)) {
    return {
      id: `diff-${Date.now()}`,
      baselineSource,
      baselineText: trimmedBase,
      revisedRequestText: trimmedRev,
      analyzedAt: new Date().toISOString(),
      sourceMode: "demo",
      providerName: "Rule-Based Preview",
      hasMeaningfulChanges: false,
      changeSummary:
        "Revised request is identical to the original baseline — no scope changes detected.",
      addedRequirements: [],
      removedRequirements: [],
      modifiedRequirements: [],
      addedItems: [],
      removedItems: [],
      modifiedItems: [],
      parameterChanges: [],
      potentialScopeExpansion: [],
      conflictingRequirements: [],
      approvalQuestions: [
        "Confirm no additional changes are pending before locking scope baseline.",
      ],
      impactAssessment: buildImpactAssessment({
        hasChanges: false,
        addedItems: [],
        removedItems: [],
        parameterChanges: [],
        modifiedItems: [],
      }),
    };
  }

  // 1. Parameter extraction (quantities, budgets/prices, deadlines)
  const origParams = extractParameters(trimmedBase);
  const revParams = extractParameters(trimmedRev);
  const origParamMap = new Map(origParams.map((p) => [p.key, p]));
  const revParamMap = new Map(revParams.map((p) => [p.key, p]));

  const parameterChanges: ScopeParameterChange[] = [];
  const modifiedItems: ScopeModifiedItem[] = [];

  for (const [key, revP] of revParamMap.entries()) {
    const origP = origParamMap.get(key);
    if (origP) {
      const numericChanged =
        origP.numericValue !== null &&
        revP.numericValue !== null &&
        origP.numericValue !== revP.numericValue;
      const textChanged =
        normalizeWhitespaceLower(origP.rawValue) !== normalizeWhitespaceLower(revP.rawValue);
      if (numericChanged || textChanged) {
        const directionNote = formatDirectionNote(origP, revP);
        const origQuote = verifyDiffQuote(trimmedBase, origP.quote);
        const revQuote = verifyDiffQuote(trimmedRev, revP.quote);
        parameterChanges.push({
          id: makeId("param", parameterChanges.length),
          category: revP.category,
          parameter: revP.parameter,
          originalValue: origP.rawValue,
          revisedValue: revP.rawValue,
          originalQuote: origQuote,
          revisedQuote: revQuote,
          originalVerified: Boolean(origQuote),
          revisedVerified: Boolean(revQuote),
          directionNote,
        });
      }
    }
  }

  // 2. Discrete Feature Concept diffing (handles comma-separated single-sentence additions/removals!)
  const addedItems: ScopeAddedRemovedItem[] = [];
  const removedItems: ScopeAddedRemovedItem[] = [];
  const conceptAddedLabels: string[] = [];
  const conceptRemovedLabels: string[] = [];
  const creepRisks: string[] = [];

  for (const concept of FEATURE_CONCEPTS) {
    const inOrig = concept.pattern.test(trimmedBase);
    const inRev = concept.pattern.test(trimmedRev);

    if (!inOrig && inRev) {
      const quote = findVerifiedMatchSnippet(trimmedRev, concept.pattern);
      addedItems.push({
        id: makeId("add", addedItems.length),
        description: concept.label,
        sourceQuote: quote,
        verified: Boolean(quote),
      });
      conceptAddedLabels.push(concept.label);
      if (concept.highCreepRisk) {
        creepRisks.push(
          `Potential scope creep: "${concept.label}" was introduced in the revised request and requires change-order approval.`
        );
      }
    } else if (inOrig && !inRev) {
      const quote = findVerifiedMatchSnippet(trimmedBase, concept.pattern);
      removedItems.push({
        id: makeId("rem", removedItems.length),
        description: concept.label,
        sourceQuote: quote,
        verified: Boolean(quote),
      });
      conceptRemovedLabels.push(concept.label);
    }
  }

  // Also flag budget/quantity/deadline parameters present only in Revised or Original
  for (const [key, revP] of revParamMap.entries()) {
    if (!origParamMap.has(key)) {
      const quote = verifyDiffQuote(trimmedRev, revP.quote);
      addedItems.push({
        id: makeId("add", addedItems.length),
        description: `Newly stated ${revP.parameter}: ${revP.rawValue}`,
        sourceQuote: quote,
        verified: Boolean(quote),
      });
    }
  }
  for (const [key, origP] of origParamMap.entries()) {
    if (!revParamMap.has(key)) {
      const quote = verifyDiffQuote(trimmedBase, origP.quote);
      removedItems.push({
        id: makeId("rem", removedItems.length),
        description: `Omitted ${origP.parameter}: ${origP.rawValue}`,
        sourceQuote: quote,
        verified: Boolean(quote),
      });
    }
  }

  // 3. Clause-level comparison for non-catalog bespoke requirements
  const originalClauses = splitMeaningfulClauses(trimmedBase);
  const revisedClauses = splitMeaningfulClauses(trimmedRev);

  const origClausesTokenized = originalClauses.map((clause) => ({
    clause,
    tokens: tokenizeNormalized(clause),
  }));
  const revClausesTokenized = revisedClauses.map((clause) => ({
    clause,
    tokens: tokenizeNormalized(clause),
  }));

  for (const rev of revClausesTokenized) {
    let bestScore = 0;
    let bestOrigClause = "";
    for (const orig of origClausesTokenized) {
      const score = overlapRatio(rev.tokens, orig.tokens);
      if (score > bestScore) {
        bestScore = score;
        bestOrigClause = orig.clause;
      }
    }

    if (bestScore < 0.25) {
      const quote = verifyDiffQuote(trimmedRev, rev.clause);
      const alreadyCoveredByConcept = conceptAddedLabels.some((lbl) => {
        const concept = FEATURE_CONCEPTS.find((c) => c.label === lbl);
        return concept ? concept.pattern.test(rev.clause) : false;
      });
      if (!alreadyCoveredByConcept) {
        addedItems.push({
          id: makeId("add", addedItems.length),
          description: rev.clause,
          sourceQuote: quote,
          verified: Boolean(quote),
        });
      }
    } else if (bestScore < 0.65 && bestOrigClause) {
      // Only add clause-level modification if it isn't merely redundant with detected concept/parameter changes
      const oQuote = verifyDiffQuote(trimmedBase, bestOrigClause);
      const rQuote = verifyDiffQuote(trimmedRev, rev.clause);
      modifiedItems.push({
        id: makeId("mod", modifiedItems.length),
        aspect: "Requirement wording / scope detail",
        originalValue: bestOrigClause,
        revisedValue: rev.clause,
        originalQuote: oQuote,
        revisedQuote: rQuote,
        originalVerified: Boolean(oQuote),
        revisedVerified: Boolean(rQuote),
      });
    }
  }

  for (const orig of origClausesTokenized) {
    let bestScore = 0;
    for (const rev of revClausesTokenized) {
      const score = overlapRatio(orig.tokens, rev.tokens);
      if (score > bestScore) bestScore = score;
    }
    if (bestScore < 0.25) {
      const quote = verifyDiffQuote(trimmedBase, orig.clause);
      const alreadyCoveredByConcept = conceptRemovedLabels.some((lbl) => {
        const concept = FEATURE_CONCEPTS.find((c) => c.label === lbl);
        return concept ? concept.pattern.test(orig.clause) : false;
      });
      if (!alreadyCoveredByConcept) {
        removedItems.push({
          id: makeId("rem", removedItems.length),
          description: orig.clause,
          sourceQuote: quote,
          verified: Boolean(quote),
        });
      }
    }
  }

  // Whole-document similarity check for Test Case 7 (minor paraphrasing / greetings)
  const docOverlap = overlapRatio(
    tokenizeNormalized(trimmedBase),
    tokenizeNormalized(trimmedRev)
  );
  const conflictingRequirements = detectContradictions(
    `${trimmedBase}\n${trimmedRev}`
  );

  // Flag scope creep from scale growth or deadline compression
  for (const p of parameterChanges) {
    if (p.category === "Deadline / Timeline" && /shortened/i.test(p.directionNote)) {
      creepRisks.push(
        `Timeline compression risk: ${p.directionNote}. Delivering unchanged or expanded scope in less time risks quality or requires phased rollout.`
      );
    }
    if (
      (p.category === "Quantity" || p.category === "Scale / Limit") &&
      /increased/i.test(p.directionNote)
    ) {
      creepRisks.push(
        `Scale expansion risk (${p.parameter}): ${p.directionNote}. Confirm bulk upload tooling, caching, and QA scope.`
      );
    }
  }

  // If no parameters, concepts, contradictions, or substantial token changes occurred
  const totalMeaningfulSignals =
    addedItems.length +
    removedItems.length +
    parameterChanges.length +
    conflictingRequirements.length +
    modifiedItems.length;

  const isParaphraseNoChange =
    totalMeaningfulSignals === 0 && docOverlap >= 0.65;

  const hasMeaningfulChanges =
    !isParaphraseNoChange && totalMeaningfulSignals > 0;

  if (!hasMeaningfulChanges) {
    return {
      id: `diff-${Date.now()}`,
      baselineSource,
      baselineText: trimmedBase,
      revisedRequestText: trimmedRev,
      analyzedAt: new Date().toISOString(),
      sourceMode: "demo",
      providerName: "Rule-Based Preview",
      hasMeaningfulChanges: false,
      changeSummary:
        "No meaningful scope changes detected (minor rewording or conversational phrasing only).",
      addedRequirements: [],
      removedRequirements: [],
      modifiedRequirements: [],
      addedItems: [],
      removedItems: [],
      modifiedItems: [],
      parameterChanges: [],
      potentialScopeExpansion: [],
      conflictingRequirements: [],
      approvalQuestions: [
        "Confirm no additional changes are pending before locking scope baseline.",
      ],
      impactAssessment: buildImpactAssessment({
        hasChanges: false,
        addedItems: [],
        removedItems: [],
        parameterChanges: [],
        modifiedItems: [],
      }),
    };
  }

  if (creepRisks.length === 0 && addedItems.length > 0) {
    creepRisks.push(
      `${addedItems.length} newly added requirement(s) detected beyond the baseline — confirm whether included in Phase 1 or quoted as a change order.`
    );
  }

  const modifiedRequirementStrings = [
    ...parameterChanges.map(
      (p) => `${p.parameter}: "${p.originalValue}" -> "${p.revisedValue}" (${p.directionNote})`
    ),
    ...modifiedItems.map(
      (m) => `Changed from "${m.originalValue}" -> "${m.revisedValue}"`
    ),
  ];

  const approvalQuestions: string[] = [];
  if (addedItems.length > 0) {
    approvalQuestions.push(
      `Should the ${addedItems.length} newly added requirement(s) (${addedItems
        .slice(0, 3)
        .map((a) => a.description)
        .join(", ")}) be included in Phase 1 with updated effort/cost or deferred to Phase 2?`
    );
  }
  for (const p of parameterChanges) {
    if (p.category === "Deadline / Timeline" && /shortened/i.test(p.directionNote)) {
      approvalQuestions.push(
        `With the deadline shortened from ${p.originalValue} to ${p.revisedValue}, which features can be deferred to Phase 2 if full scope cannot fit?`
      );
    } else {
      approvalQuestions.push(
        `Please confirm the modified ${p.parameter.toLowerCase()} (${p.originalValue} -> ${p.revisedValue}) and approve any corresponding commercial/resource adjustments.`
      );
    }
  }
  if (removedItems.length > 0) {
    approvalQuestions.push(
      `Were the ${removedItems.length} omitted item(s) from the original baseline (${removedItems
        .slice(0, 3)
        .map((r) => r.description)
        .join(", ")}) intentionally removed from scope?`
    );
  }
  if (conflictingRequirements.length > 0) {
    approvalQuestions.push(
      "Resolve the contradictory constraints flagged between the baseline and revised request before proceeding."
    );
  }

  const summaryParts: string[] = [];
  if (addedItems.length > 0) summaryParts.push(`${addedItems.length} added`);
  if (removedItems.length > 0) summaryParts.push(`${removedItems.length} removed`);
  if (parameterChanges.length > 0)
    summaryParts.push(`${parameterChanges.length} parameter shift(s)`);
  if (modifiedItems.length > 0)
    summaryParts.push(`${modifiedItems.length} clause modification(s)`);

  return {
    id: `diff-${Date.now()}`,
    baselineSource,
    baselineText: trimmedBase,
    revisedRequestText: trimmedRev,
    analyzedAt: new Date().toISOString(),
    sourceMode: "demo",
    providerName: "Rule-Based Preview",
    hasMeaningfulChanges: true,
    changeSummary: `Detected ${summaryParts.join(", ")} relative to the ${
      baselineSource === "approved-brief" ? "approved brief" : "original request"
    }.`,
    addedRequirements: addedItems.map((i) => i.description),
    removedRequirements: removedItems.map((i) => i.description),
    modifiedRequirements: modifiedRequirementStrings,
    addedItems,
    removedItems,
    modifiedItems,
    parameterChanges,
    potentialScopeExpansion: creepRisks,
    conflictingRequirements,
    approvalQuestions,
    impactAssessment: buildImpactAssessment({
      hasChanges: true,
      addedItems,
      removedItems,
      parameterChanges,
      modifiedItems,
    }),
  };
}

export function mapAiScopeDiffToReport(params: {
  payload: ScopeDiffAiPayload;
  baselineText: string;
  revisedRequestText: string;
  baselineSource: ScopeBaselineSource;
  provider: string;
}): ScopeDiffReport {
  const { payload, baselineText, revisedRequestText, baselineSource, provider } = params;

  const addedItems: ScopeAddedRemovedItem[] = payload.added_items.map((item, idx) => {
    const q = verifyDiffQuote(revisedRequestText, item.source_quote);
    return {
      id: makeId("ai-add", idx),
      description: item.description,
      sourceQuote: q,
      verified: Boolean(q),
    };
  });

  const removedItems: ScopeAddedRemovedItem[] = payload.removed_items.map((item, idx) => {
    const q = verifyDiffQuote(baselineText, item.source_quote);
    return {
      id: makeId("ai-rem", idx),
      description: item.description,
      sourceQuote: q,
      verified: Boolean(q),
    };
  });

  const modifiedItems: ScopeModifiedItem[] = payload.modified_items.map((item, idx) => {
    const oq = verifyDiffQuote(baselineText, item.original_quote);
    const rq = verifyDiffQuote(revisedRequestText, item.revised_quote);
    return {
      id: makeId("ai-mod", idx),
      aspect: item.aspect,
      originalValue: item.original_value,
      revisedValue: item.revised_value,
      originalQuote: oq,
      revisedQuote: rq,
      originalVerified: Boolean(oq),
      revisedVerified: Boolean(rq),
    };
  });

  const parameterChanges: ScopeParameterChange[] = payload.parameter_changes.map(
    (p, idx) => {
      const oq = verifyDiffQuote(baselineText, p.original_quote);
      const rq = verifyDiffQuote(revisedRequestText, p.revised_quote);
      return {
        id: makeId("ai-param", idx),
        category: p.category,
        parameter: p.parameter,
        originalValue: p.original_value,
        revisedValue: p.revised_value,
        originalQuote: oq,
        revisedQuote: rq,
        originalVerified: Boolean(oq),
        revisedVerified: Boolean(rq),
        directionNote: p.direction_note || `${p.original_value} -> ${p.revised_value}`,
      };
    }
  );

  const ruleContradictions = detectContradictions(
    `${baselineText}\n${revisedRequestText}`
  );
  const conflictingRequirements = Array.from(
    new Set([...ruleContradictions, ...payload.conflicting_requirements])
  );

  return {
    id: `diff-ai-${Date.now()}`,
    baselineSource,
    baselineText,
    revisedRequestText,
    analyzedAt: new Date().toISOString(),
    sourceMode: "ai",
    providerName: provider,
    hasMeaningfulChanges: payload.has_meaningful_changes,
    changeSummary: payload.change_summary,
    addedRequirements: addedItems.map((i) => i.description),
    removedRequirements: removedItems.map((i) => i.description),
    modifiedRequirements: [
      ...parameterChanges.map(
        (p) => `${p.parameter}: "${p.originalValue}" -> "${p.revisedValue}"`
      ),
      ...modifiedItems.map(
        (m) => `${m.aspect}: "${m.originalValue}" -> "${m.revisedValue}"`
      ),
    ],
    addedItems,
    removedItems,
    modifiedItems,
    parameterChanges,
    potentialScopeExpansion: payload.potential_scope_creep,
    conflictingRequirements,
    approvalQuestions: payload.clarification_questions,
    impactAssessment: {
      isIndicativeOnly: true,
      disclaimer:
        "Indicative impact assessment inferred from detected changes — NOT a fixed quote, hour commitment, or client-approved schedule.",
      workloadImpact: payload.impact_assessment.workload_impact,
      costImpact: payload.impact_assessment.cost_impact,
      timelineImpact: payload.impact_assessment.timeline_impact,
    },
  };
}

/**
 * Ensures older ScopeDiffReport records stored in localStorage hydrate safely into rich fields.
 */
export function normalizeScopeDiffReport(
  diff: ScopeDiffReport,
  fallbackBaselineText: string
): Required<
  Pick<
    ScopeDiffReport,
    | "baselineSource"
    | "baselineText"
    | "hasMeaningfulChanges"
    | "changeSummary"
    | "addedItems"
    | "removedItems"
    | "modifiedItems"
    | "parameterChanges"
    | "impactAssessment"
  >
> &
  ScopeDiffReport {
  const baselineText = diff.baselineText ?? fallbackBaselineText;
  const addedItems: ScopeAddedRemovedItem[] =
    diff.addedItems ??
    diff.addedRequirements.map((description, idx) => {
      const q = verifyDiffQuote(diff.revisedRequestText, description);
      return {
        id: `legacy-add-${idx}`,
        description,
        sourceQuote: q,
        verified: Boolean(q),
      };
    });

  const removedItems: ScopeAddedRemovedItem[] =
    diff.removedItems ??
    diff.removedRequirements.map((description, idx) => {
      const q = verifyDiffQuote(baselineText, description);
      return {
        id: `legacy-rem-${idx}`,
        description,
        sourceQuote: q,
        verified: Boolean(q),
      };
    });

  const modifiedItems: ScopeModifiedItem[] =
    diff.modifiedItems ??
    diff.modifiedRequirements.map((line, idx) => ({
      id: `legacy-mod-${idx}`,
      aspect: "Modified requirement",
      originalValue: line,
      revisedValue: "",
      originalQuote: null,
      revisedQuote: null,
      originalVerified: false,
      revisedVerified: false,
    }));

  const parameterChanges = diff.parameterChanges ?? [];
  const hasMeaningfulChanges =
    diff.hasMeaningfulChanges ??
    (addedItems.length > 0 ||
      removedItems.length > 0 ||
      modifiedItems.length > 0 ||
      parameterChanges.length > 0 ||
      diff.conflictingRequirements.length > 0);

  return {
    ...diff,
    baselineSource: diff.baselineSource ?? "original-request",
    baselineText,
    hasMeaningfulChanges,
    changeSummary:
      diff.changeSummary ??
      (hasMeaningfulChanges
        ? "Scope comparison generated against project baseline."
        : "No meaningful scope changes detected."),
    addedItems,
    removedItems,
    modifiedItems,
    parameterChanges,
    impactAssessment: diff.impactAssessment ?? {
      isIndicativeOnly: true,
      disclaimer:
        "Indicative impact assessment — confirm revised effort, cost, and timeline with client.",
      workloadImpact: "Review changed items to assess effort impact.",
      costImpact: "Confirm commercial impact before approving changes.",
      timelineImpact: "Verify milestone deadlines against revised scope.",
    },
  };
}

export function formatScopeDiffForCopy(
  projectName: string,
  rawDiff: ScopeDiffReport,
  fallbackBaselineText = ""
): string {
  const diff = normalizeScopeDiffReport(rawDiff, fallbackBaselineText);
  const lines: string[] = [
    `# Scope Change Comparison — ${projectName}`,
    `Analyzed: ${new Date(diff.analyzedAt).toLocaleString()}`,
    `Baseline: ${diff.baselineSource === "approved-brief" ? "Approved Brief Scope" : "Original Client Request"}`,
    `Engine: ${diff.sourceMode === "ai" ? `AI Analysis (${diff.providerName ?? "AI"})` : "Rule-Based Preview (Non-AI)"}`,
    "",
    `## Summary`,
    diff.changeSummary,
    "",
    `## Quantity, Price, Budget & Deadline Changes (Factual)`,
  ];

  if (diff.parameterChanges.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const p of diff.parameterChanges) {
      lines.push(
        `- [${p.category}] ${p.parameter}: "${p.originalValue}" -> "${p.revisedValue}" (${p.directionNote})`
      );
      if (p.originalQuote) lines.push(`  Original quote (${p.originalVerified ? "Verified" : "Unverified"}): "${p.originalQuote}"`);
      if (p.revisedQuote) lines.push(`  Revised quote (${p.revisedVerified ? "Verified" : "Unverified"}): "${p.revisedQuote}"`);
    }
  }

  lines.push("", `## Newly Added Requirements (Factual)`);
  if (diff.addedItems.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const a of diff.addedItems) {
      lines.push(
        `- ${a.description}${a.sourceQuote ? ` [Quote (${a.verified ? "Verified" : "Unverified"}): "${a.sourceQuote}"]` : ""}`
      );
    }
  }

  lines.push("", `## Removed / Omitted Requirements (Factual)`);
  if (diff.removedItems.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const r of diff.removedItems) {
      lines.push(
        `- ${r.description}${r.sourceQuote ? ` [Quote (${r.verified ? "Verified" : "Unverified"}): "${r.sourceQuote}"]` : ""}`
      );
    }
  }

  lines.push("", `## Modified Requirements (Side-by-Side)`);
  if (diff.modifiedItems.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const m of diff.modifiedItems) {
      lines.push(`- ${m.aspect}: "${m.originalValue}" -> "${m.revisedValue}"`);
    }
  }

  lines.push("", `## Potential Scope Creep & Conflicts`);
  const risks = [...diff.conflictingRequirements, ...diff.potentialScopeExpansion];
  if (risks.length === 0) {
    lines.push("- None flagged.");
  } else {
    for (const risk of risks) lines.push(`- ${risk}`);
  }

  lines.push(
    "",
    `## Indicative Impact Assessment (${diff.impactAssessment.disclaimer})`,
    `- Workload Impact: ${diff.impactAssessment.workloadImpact}`,
    `- Cost Impact: ${diff.impactAssessment.costImpact}`,
    `- Timeline Impact: ${diff.impactAssessment.timelineImpact}`,
    "",
    `## Clarification Questions Before Approval`
  );
  if (diff.approvalQuestions.length === 0) {
    lines.push("- None pending.");
  } else {
    diff.approvalQuestions.forEach((q, idx) => lines.push(`${idx + 1}. ${q}`));
  }

  return lines.join("\n");
}
