import assert from "node:assert/strict";
import test from "node:test";
import { mapAiPayloadToProjectBrief } from "@/lib/ai/mapper";
import { AiProviderError, callStructuredAi } from "@/lib/ai/provider";
import { AiAnalysisResponseSchema } from "@/lib/ai/schemas";
import { verifyExactQuote } from "@/lib/ai/verify-evidence";
import { analyzeRequestWithDemoRules } from "@/lib/demo-brief-generator";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import { generateBriefPdfBytes } from "@/lib/export-pdf";
import { formatBriefForCopy } from "@/lib/format-brief";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateProjectRequest } from "@/lib/request-validator";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import {
  analyzeMeetingNotesWithDemoRules,
  analyzeScopeDiffWithDemoRules,
  generateProposalFromBrief,
} from "@/lib/workspace-tools";

// ==========================================
// PHASE 3: INPUT VALIDATION TESTS (1-9)
// ==========================================

test("1. Detailed valid request passes validation and extracts verified quotes", () => {
  const sample = SAMPLE_REQUESTS[0];
  const val = validateProjectRequest(sample.text);
  assert.equal(val.isProcessable, true);
  assert.equal(val.classification, "valid_project_request");

  const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
  assert.equal(brief.projectCategory, "E-Commerce");
  assert.ok(brief.confirmedRequirements.length >= 1);
  for (const req of brief.confirmedRequirements) {
    if (req.evidenceStatus === "verified" && req.sourceQuote) {
      assert.ok(sample.text.includes(req.sourceQuote));
    }
  }
});

test("2. Short valid requests are accepted and categorized properly", () => {
  const cases = [
    { text: "Build an e-commerce website for a clothing brand.", cat: "E-Commerce" },
    { text: "I need a portfolio website for a photographer.", cat: "Portfolio Website" },
    { text: "Create an app for college students.", cat: "College Project" },
    { text: "Develop a customer management system.", cat: "Business Software" },
  ] as const;

  for (const c of cases) {
    const val = validateProjectRequest(c.text);
    assert.equal(val.isProcessable, true, `Should accept: ${c.text}`);
    const brief = analyzeRequestWithDemoRules(c.text, "incomplete_valid_project_idea");
    assert.equal(brief.projectCategory, c.cat);
  }
});

test("3. Incomplete valid project ideas pass with gap analysis instead of rejection", () => {
  const ideas = [
    "I want to start an online business.",
    "Need a website for my company.",
    "I want an app like Instagram but for college students.",
  ];
  for (const idea of ideas) {
    const val = validateProjectRequest(idea);
    assert.equal(val.isProcessable, true, `Should accept incomplete idea: ${idea}`);
    assert.equal(val.classification, "incomplete_valid_project_idea");
    const brief = analyzeRequestWithDemoRules(idea, "incomplete_valid_project_idea");
    assert.ok(brief.missingDecisions.length > 0);
    assert.ok(brief.questionsForClient.length > 0);
  }
});

test("4. Random keyboard text, digits, and symbols are rejected cleanly", () => {
  const invalids = [
    "asdfghjkl qwerty 123456",
    "zzz xxx abc random",
    "12345 67890",
    "!!! ??? ###",
    "   ",
  ];
  for (const text of invalids) {
    const val = validateProjectRequest(text);
    assert.equal(val.isProcessable, false, `Should reject: ${text}`);
    assert.equal(val.classification, "invalid_random_text");
  }
});

test("5. Casual greetings are classified as casual_conversation and rejected", () => {
  for (const greeting of ["Hello", "How are you?", "Good morning"]) {
    const val = validateProjectRequest(greeting);
    assert.equal(val.isProcessable, false);
    assert.equal(val.classification, "casual_conversation");
  }
});

test("6. Unrelated trivia/general questions are rejected as unrelated_query", () => {
  for (const q of [
    "Who won yesterday's cricket match?",
    "Explain photosynthesis.",
    "What is the capital of France?",
  ]) {
    const val = validateProjectRequest(q);
    assert.equal(val.isProcessable, false);
    assert.equal(val.classification, "unrelated_query");
  }
});

test("7. Contradictory requirements are detected and surfaced as High severity risks", () => {
  const text =
    "Build a mobile application for field staff. The application must work without internet. All features must require continuous cloud connectivity.";
  const val = validateProjectRequest(text);
  assert.equal(val.isProcessable, true);
  assert.ok(val.contradictions.length >= 1);

  const brief = analyzeRequestWithDemoRules(text, "valid_project_request");
  assert.ok(brief.contradictionsDetected.length >= 1);
  assert.ok(
    brief.scopeRisks.some((r) => r.severity === "High" && /conflict/i.test(r.title))
  );
});

test("8. Extremely long requests (>15,000 chars) are safely caught", () => {
  const huge = "Build a website for our company. ".repeat(600);
  const val = validateProjectRequest(huge);
  assert.equal(val.isProcessable, false);
  assert.equal(val.classification, "extremely_long_input");
});

test("9. Mixed Hindi-English (Hinglish) project request is accepted and analyzed", () => {
  const hinglish =
    "Mujhe ek coaching institute ke liye website banwani hai jisme student login aur fees payment ho.";
  const val = validateProjectRequest(hinglish);
  assert.equal(val.isProcessable, true);
  const brief = analyzeRequestWithDemoRules(hinglish, "incomplete_valid_project_idea");
  assert.ok(brief.confirmedRequirements.length >= 1);
});

// ==========================================
// PHASE 4: MULTI-CATEGORY ANALYSIS (10-15)
// ==========================================

test("10-14. All 5 core sample categories produce tailored non-generic briefs", () => {
  const expectedCategories = [
    "E-Commerce",
    "Mobile Application",
    "Event Management System",
    "Social Media Campaign",
    "Website",
  ] as const;

  SAMPLE_REQUESTS.forEach((sample, idx) => {
    const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
    assert.equal(brief.projectCategory, expectedCategories[idx]);
    assert.equal(brief.readinessChecklist.length, 8);
    assert.ok(brief.priorityActions.length >= 1);
    assert.ok(brief.originalRequestEvidence.every((e) => sample.text.includes(e.quote)));
  });

  // Portfolio website should not force e-commerce checkout items
  const portfolio = analyzeRequestWithDemoRules(
    "I need a portfolio website for a photographer with bio, galleries, and contact form.",
    "incomplete_valid_project_idea"
  );
  assert.equal(portfolio.projectCategory, "Portfolio Website");
  assert.ok(
    !portfolio.deliverablesChecklist.some((d) => /checkout|payment gateway/i.test(d.text))
  );
});

test("15. Scope Change Detector compares original and revised requests without assuming approval", () => {
  const original = "Build a portfolio website with gallery and contact form.";
  const revised =
    "Build a portfolio website with gallery, contact form, and also add an admin panel with paid client subscriptions and mobile app.";
  const diff = analyzeScopeDiffWithDemoRules(original, revised);
  assert.ok(diff.addedRequirements.length >= 1);
  assert.ok(diff.potentialScopeExpansion.length >= 1);
  assert.ok(diff.approvalQuestions.length >= 1);
});

// ==========================================
// PHASE 2: AI PROVIDER ERROR HANDLING & VERIFICATION
// ==========================================

test("AI provider rejects missing API key with MISSING_API_KEY", async () => {
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "sys",
        userPrompt: "user",
        schema: AiAnalysisResponseSchema,
        env: {},
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "MISSING_API_KEY"
  );
});

test("AI provider handles HTTP 500 failure, 429 rate limit, empty response, invalid JSON, and Zod mismatch", async () => {
  const baseEnv = { AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key" };

  // HTTP 500
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () => new Response("Internal error", { status: 500 }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "UPSTREAM_ERROR"
  );

  // HTTP 429 Rate limit
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () => new Response("Too many requests", { status: 429 }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "RATE_LIMIT"
  );

  // Empty response
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), {
            status: 200,
          }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "EMPTY_RESPONSE"
  );

  // Invalid JSON
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: "{not-valid-json" } }] }),
            { status: 200 }
          ),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "INVALID_JSON"
  );

  // Schema validation mismatch
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ unexpected: true }) } }],
            }),
            { status: 200 }
          ),
      }),
    (err: unknown) =>
      err instanceof AiProviderError && err.code === "SCHEMA_VALIDATION_FAILED"
  );
});

test("Verbatim quote verifier never allows fabricated quotes", () => {
  const original = "We need a clean portfolio website for a photographer.";
  assert.equal(
    verifyExactQuote(original, "portfolio website for a photographer"),
    "portfolio website for a photographer"
  );
  assert.equal(verifyExactQuote(original, "Needs Stripe checkout and 10 pages"), null);

  const mapped = mapAiPayloadToProjectBrief({
    payload: {
      project_title: "Photographer Portfolio",
      project_summary: "Portfolio site",
      project_objective: "Showcase work",
      target_audience: "Prospective clients",
      project_category: "Portfolio Website",
      confirmed_requirements: [
        { requirement: "Build gallery", source_quote: "fabricated non-existent quote" },
      ],
      unclear_requirements: ["Number of galleries"],
      missing_decisions: ["Hosting"],
      original_request_evidence: [{ label: "Goal", quote: "clean portfolio website" }],
      deliverables: ["Responsive site"],
      client_questions: [
        { question: "How many photos?", priority: "High", reason: "Layout sizing" },
      ],
      assumptions: [{ feature: "CMS", rationale: "Not specified" }],
      risks: [],
      dependencies: [],
      project_constraints: [],
      indicative_completeness: {
        score: 50,
        status_label: "Almost ready",
        summary: "Partial",
        why_not_higher: ["Missing hosting"],
        to_improve: ["Confirm hosting"],
      },
      readiness_status: [
        {
          key: "objective",
          label: "Project objective",
          completed: true,
          evidence_note: "Clear",
        },
      ],
      priority_actions: [],
      recommended_next_steps: ["Ask client"],
    },
    originalRequestText: original,
    validationClassification: "incomplete_valid_project_idea",
    contradictions: [],
    provider: "openai",
    model: "gpt-4o-mini",
  });

  assert.equal(mapped.confirmedRequirements[0].evidenceStatus, "unverified");
  assert.equal(mapped.confirmedRequirements[0].sourceQuote, null);
  assert.equal(mapped.originalRequestEvidence[0].verified, true);
});

test("Rate limiter blocks repeated burst requests past limit", () => {
  const key = `test-ip-${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkRateLimit(key, 3, 10_000).allowed, true);
  }
  const blocked = checkRateLimit(key, 3, 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

// ==========================================
// PHASE 5-7: PDF, SPECIAL CHARS, EDITING, NOTES, PROPOSAL
// ==========================================

test("Meeting notes analyzer never invents action item owners", () => {
  const notes = `
- Decided to launch Phase 1 with Razorpay.
- Send updated wireframes by Friday.
- Priya will share final brand deck tomorrow.
- Should we support GST invoicing?
  `;
  const parsed = analyzeMeetingNotesWithDemoRules(notes);
  assert.ok(parsed.decisions.length >= 1);
  assert.ok(parsed.pendingQuestions.length >= 1);
  const unnamed = parsed.actionItems.find((a) => a.item.includes("wireframes"));
  assert.ok(unnamed);
  assert.equal(unnamed.owner, "Not specified");
  const named = parsed.actionItems.find((a) => a.item.includes("Priya"));
  assert.ok(named);
  assert.equal(named.owner, "Priya");
});

test("Proposal generator respects unconfirmed budget/timeline", () => {
  const brief = analyzeRequestWithDemoRules(
    "Need a website for my company.",
    "incomplete_valid_project_idea"
  );
  const proposal = generateProposalFromBrief(brief);
  assert.ok(proposal.timelineNote.startsWith("Not specified"));
  assert.ok(proposal.budgetNote.startsWith("Not specified"));
});

test("PDF export handles long content, Indian Rupee symbol (₹), and latest edits", async () => {
  const longRequest = `${SAMPLE_REQUESTS[0].text}\nBudget expectation is around ₹75,000 – ₹1,20,000 for Phase 1.`;
  const brief = analyzeRequestWithDemoRules(longRequest, "valid_project_request");
  brief.briefTitle = "Edited ₹1,20,000 Storefront Brief — Phase 1";
  brief.confirmedRequirements[0].text =
    "EDITED_REQ: Support ₹ INR pricing and multi-step checkout " +
    "with detailed SKU inventory rules ".repeat(12);
  brief.deliverablesChecklist[0].completed = true;
  brief.questionsForClient[0].status = "Sent";
  brief.questionsForClient[0].answerNotes = "Client prefers Razorpay";

  const copied = formatBriefForCopy(brief);
  assert.ok(copied.includes("Edited ₹1,20,000 Storefront Brief"));
  assert.ok(copied.includes("EDITED_REQ:"));
  assert.ok(copied.includes("- [x]"));
  assert.ok(copied.includes("| Sent]"));
  assert.ok(copied.includes("Client prefers Razorpay"));

  const pdfBytes = await generateBriefPdfBytes(brief);
  assert.ok(pdfBytes.length > 5000);
  const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
  assert.ok(header.startsWith("%PDF-1."));
});

test("Evidence extractor excludes greetings, closings, and filler text", () => {
  for (const sample of SAMPLE_REQUESTS) {
    const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
    for (const evi of brief.originalRequestEvidence) {
      assert.equal(
        /^(hey\s+team|hi\s+there|hello|hi!|let\s+us\s+know|thanks|best\s+regards)/i.test(
          evi.quote.trim()
        ),
        false,
        `Should never include greeting/closing as evidence: "${evi.quote}"`
      );
      assert.equal(isMeaningfulEvidenceQuote(sample.text, evi.quote), true);
    }
  }

  // Editing quote to non-matching string fails verbatim verification
  assert.equal(
    isMeaningfulEvidenceQuote(
      "Build an e-commerce store with product catalog.",
      "Hey team,"
    ),
    false
  );
  assert.equal(
    isMeaningfulEvidenceQuote(
      "Build an e-commerce store with product catalog.",
      "Build a custom blockchain platform."
    ),
    false
  );
});

// ==========================================
// ROUND 3 REGRESSION TESTS
// ==========================================

test("R3-1. Validator rejects gibberish+keyword, numeric noise, non-project sentences, and extended greetings; accepts Hindi & Hinglish", () => {
  // Reject gibberish even when domain keyword is appended
  for (const bad of ["asdfghjkl qwerty 123456 website", "12345 67890 website"]) {
    const res = validateProjectRequest(bad);
    assert.equal(res.isProcessable, false, `Should reject: ${bad}`);
    assert.equal(res.classification, "invalid_random_text");
  }

  // Reject conversational greetings even if longer than a single word
  const longGreeting = validateProjectRequest("Good morning, hope you are having a great day!");
  assert.equal(longGreeting.isProcessable, false);
  assert.equal(longGreeting.classification, "casual_conversation");

  // Reject non-project sentences containing generic verbs (want/build/need/make)
  for (const nonProject of [
    "I want to build a time machine for my dog",
    "I need to buy groceries and make dinner tonight",
  ]) {
    const res = validateProjectRequest(nonProject);
    assert.equal(res.isProcessable, false, `Should reject non-project: ${nonProject}`);
    assert.equal(res.classification, "unrelated_query");
  }

  // Accept valid short, greeting-prefixed, Hinglish typo, and Devanagari Hindi requests
  const shortValid = validateProjectRequest("Need a portfolio site");
  assert.equal(shortValid.isProcessable, true);
  assert.equal(shortValid.classification, "incomplete_valid_project_idea");

  const greetingPlusProject = validateProjectRequest(
    "Good morning team, we need a website for our clothing store."
  );
  assert.equal(greetingPlusProject.isProcessable, true);

  const hinglishTypo = validateProjectRequest(
    "mere business k liye ek softwar bna do jisme bill bne"
  );
  assert.equal(hinglishTypo.isProcessable, true);
  const hinglishBrief = analyzeRequestWithDemoRules(
    "mere business k liye ek softwar bna do jisme bill bne",
    "incomplete_valid_project_idea"
  );
  assert.equal(hinglishBrief.projectCategory, "Business Software");

  const devanagari = validateProjectRequest("मुझे अपनी दुकान के लिए एक वेबसाइट बनवानी है");
  assert.equal(devanagari.isProcessable, true);
  const devanagariBrief = analyzeRequestWithDemoRules(
    "मुझे अपनी दुकान के लिए एक वेबसाइट बनवानी है",
    "incomplete_valid_project_idea"
  );
  assert.equal(devanagariBrief.projectCategory, "Website");
});

test("R3-2. Scope comparison detects quantity, currency, budget, and deadline mutations", () => {
  const numericShift = analyzeScopeDiffWithDemoRules(
    "Build an e-commerce store with 25 SKUs and $1000 budget.",
    "Build an e-commerce store with 500 SKUs and $10000 budget."
  );
  assert.ok(
    numericShift.modifiedRequirements.length >= 1,
    "Should detect SKU and budget shift as modified requirement"
  );
  assert.ok(
    numericShift.approvalQuestions.some((q) => /modified/i.test(q)),
    "Should include approval question for modified constraints"
  );

  const deadlineShift = analyzeScopeDiffWithDemoRules(
    "Launch mobile app within 6 weeks for ₹75,000.",
    "Launch mobile app within 3 weeks for ₹1,20,000."
  );
  assert.ok(deadlineShift.modifiedRequirements.length >= 1);
});

test("R3-3. Meeting notes analyzer excludes greetings/filler from decisions and avoids fake verb owners", () => {
  const parsed = analyzeMeetingNotesWithDemoRules(
    "Hello everyone!\nThanks for joining the call.\nWe need to clarify payment provider?\nNeed to send wireframes by Friday.\nDecided to launch with Stripe."
  );
  assert.deepEqual(parsed.decisions, ["Decided to launch with Stripe."]);
  assert.deepEqual(parsed.pendingQuestions, ["We need to clarify payment provider?"]);
  const wireframeAction = parsed.actionItems.find((a) => /wireframes/i.test(a.item));
  assert.ok(wireframeAction);
  assert.equal(wireframeAction.owner, "Not specified");
});

test("R3-4. Mapper rejects greeting-only risk quotes and rule-based output stays clearly labelled", () => {
  const reqText = "Hey team,\nBuild a SaaS dashboard with team roles and Stripe billing.";
  const mapped = mapAiPayloadToProjectBrief({
    payload: {
      project_title: "SaaS Dashboard",
      project_summary: "Dashboard",
      project_objective: "Team metrics",
      target_audience: "Internal teams",
      project_category: "SaaS Product",
      confirmed_requirements: [{ requirement: "Team roles", source_quote: "Hey team," }],
      unclear_requirements: [],
      missing_decisions: [],
      original_request_evidence: [],
      deliverables: [],
      client_questions: [],
      assumptions: [],
      risks: [
        {
          title: "Billing unclear",
          severity: "High",
          explanation: "Missing tiers",
          source_quote: "Hey team,",
        },
      ],
      dependencies: [],
      project_constraints: [],
      indicative_completeness: {
        score: 50,
        status_label: "Almost ready",
        summary: "Partial",
        why_not_higher: [],
        to_improve: [],
      },
      readiness_status: [],
      priority_actions: [],
      recommended_next_steps: [],
    },
    originalRequestText: reqText,
    validationClassification: "incomplete_valid_project_idea",
    contradictions: [],
    provider: "openai",
    model: "gpt-4o-mini",
  });

  assert.equal(mapped.confirmedRequirements[0].evidenceStatus, "unverified");
  assert.equal(mapped.scopeRisks[0].sourceEvidence, null);
  assert.equal(mapped.sourceMode, "ai");

  const preview = analyzeRequestWithDemoRules(reqText, "incomplete_valid_project_idea");
  assert.equal(preview.sourceMode, "demo-preview");
  assert.equal(preview.analysisProvider.mode, "demo");
  assert.match(preview.analysisProvider.providerName, /Rule-Based Preview/i);
});

test("R3-5. Caller abort cancels upstream AI request cleanly with ABORTED", async () => {
  const controller = new AbortController();
  let upstreamAborted = false;

  const promise = callStructuredAi({
    systemPrompt: "sys",
    userPrompt: "user",
    schema: AiAnalysisResponseSchema,
    signal: controller.signal,
    env: { AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key" },
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          upstreamAborted = true;
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  });

  controller.abort();
  await assert.rejects(
    () => promise,
    (err: unknown) => err instanceof AiProviderError && err.code === "ABORTED"
  );
  assert.equal(upstreamAborted, true);
});

test("R3-6. /api/projects enforces authenticated session & valid Supabase config, and /api/scope-diff enforces validation", async () => {
  const { NextRequest } = await import("next/server");
  const projectsRoute = await import("@/app/api/projects/route");
  const projectByIdRoute = await import("@/app/api/projects/[id]/route");
  const scopeDiffRoute = await import("@/app/api/scope-diff/route");
  const { isSupabaseConfigured } = await import(
    "@/lib/storage/supabase-server"
  );

  assert.equal(
    isSupabaseConfigured({
      NEXT_PUBLIC_SUPABASE_URL: "https://supabase.com/dashboard/project/abc",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
    }),
    false
  );
  assert.equal(
    isSupabaseConfigured({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
    }),
    true
  );

  const listRes = await projectsRoute.GET(
    new NextRequest("http://localhost/api/projects")
  );
  assert.ok(listRes.status === 401 || listRes.status === 503);

  const postRes = await projectsRoute.POST(
    new NextRequest("http://localhost/api/projects", {
      method: "POST",
      body: JSON.stringify({}),
    })
  );
  assert.ok(postRes.status === 401 || postRes.status === 503);

  const delRes = await projectByIdRoute.DELETE(
    new NextRequest("http://localhost/api/projects/x", { method: "DELETE" }),
    { params: Promise.resolve({ id: "x" }) }
  );
  assert.ok(delRes.status === 401 || delRes.status === 503);

  const badDiffRes = await scopeDiffRoute.POST(
    new NextRequest("http://localhost/api/scope-diff", {
      method: "POST",
      body: JSON.stringify({
        originalRequestText: "Build a website with contact form.",
        revisedRequestText: "asdfghjkl 12345 !!!",
        mode: "demo",
      }),
    })
  );
  assert.equal(badDiffRes.status, 422);
});

// ==========================================
// ROUND 3 IMPROVEMENT 1: INTELLIGENT SCOPE CHANGE DETECTION
// ==========================================

test("IMP1-1. Detects 25 products -> 500 products with verified side-by-side values & indicative impact", () => {
  const orig = "Build an e-commerce website with 25 products and a product catalog.";
  const rev = "Build an e-commerce website with 500 products and a product catalog.";
  const diff = analyzeScopeDiffWithDemoRules(orig, rev);

  assert.equal(diff.hasMeaningfulChanges, true);
  const qtyShift = diff.parameterChanges?.find((p) => p.category === "Quantity");
  assert.ok(qtyShift);
  assert.equal(qtyShift.originalValue, "25 products");
  assert.equal(qtyShift.revisedValue, "500 products");
  assert.equal(qtyShift.originalVerified, true);
  assert.equal(qtyShift.revisedVerified, true);
  assert.ok(orig.includes(qtyShift.originalQuote!));
  assert.ok(rev.includes(qtyShift.revisedQuote!));
  assert.equal(diff.impactAssessment?.isIndicativeOnly, true);
  assert.ok(diff.potentialScopeExpansion.some((s) => /Scale expansion/i.test(s)));
});

test("IMP1-2. Detects ₹75,000 budget -> ₹1,20,000 with verified quotes and indicative cost note", () => {
  const orig = "Build an e-commerce store for our clothing brand with ₹75,000 budget.";
  const rev = "Build an e-commerce store for our clothing brand with ₹1,20,000 budget.";
  const diff = analyzeScopeDiffWithDemoRules(orig, rev);

  assert.equal(diff.hasMeaningfulChanges, true);
  const budgetShift = diff.parameterChanges?.find((p) => p.category === "Price / Budget");
  assert.ok(budgetShift);
  assert.equal(budgetShift.originalValue, "₹75,000");
  assert.equal(budgetShift.revisedValue, "₹1,20,000");
  assert.equal(budgetShift.originalVerified, true);
  assert.equal(budgetShift.revisedVerified, true);
  assert.match(diff.impactAssessment?.costImpact ?? "", /₹75,000.*₹1,20,000/);
});

test("IMP1-3. Detects 6-week deadline -> 3 weeks with timeline compression warning & clarification question", () => {
  const orig = "Build a mobile application for gym members with a 6-week deadline.";
  const rev = "Build a mobile application for gym members within 3 weeks.";
  const diff = analyzeScopeDiffWithDemoRules(orig, rev);

  assert.equal(diff.hasMeaningfulChanges, true);
  const timeShift = diff.parameterChanges?.find((p) => p.category === "Deadline / Timeline");
  assert.ok(timeShift);
  assert.equal(timeShift.originalValue, "6-week");
  assert.equal(timeShift.revisedValue, "3 weeks");
  assert.match(timeShift.directionNote, /Shortened by 50%/i);
  assert.ok(diff.potentialScopeExpansion.some((s) => /Timeline compression risk/i.test(s)));
  assert.ok(diff.approvalQuestions.some((q) => /shortened/i.test(q)));
});

test("IMP1-4 & 5. Detects newly added payment/checkout features and removed features with verified quotes", () => {
  const orig = "Build a website with product catalog, blog, and contact form.";
  const rev =
    "Build a website with product catalog, contact form, shopping cart, checkout, and Razorpay payment gateway.";
  const diff = analyzeScopeDiffWithDemoRules(orig, rev);

  assert.equal(diff.hasMeaningfulChanges, true);
  assert.ok(
    diff.addedItems?.some((a) => /payment/i.test(a.description) && a.verified && rev.includes(a.sourceQuote!))
  );
  assert.ok(
    diff.addedItems?.some((a) => /checkout/i.test(a.description) && a.verified && rev.includes(a.sourceQuote!))
  );
  assert.ok(
    diff.removedItems?.some((r) => /blog/i.test(r.description) && r.verified && orig.includes(r.sourceQuote!))
  );
});

test("IMP1-6 & 7. Identical submission and minor paraphrasing report no meaningful changes cleanly", () => {
  const base = "Build a portfolio website for a photographer with gallery and contact form.";
  const identical = analyzeScopeDiffWithDemoRules(base, base);
  assert.equal(identical.hasMeaningfulChanges, false);
  assert.equal(identical.addedItems?.length, 0);
  assert.equal(identical.removedItems?.length, 0);
  assert.equal(identical.parameterChanges?.length, 0);
  assert.match(identical.changeSummary ?? "", /identical/i);

  const paraphrased =
    "Hi team, please create a portfolio site for a photographer including gallery and contact form. Thanks!";
  const noMeaningful = analyzeScopeDiffWithDemoRules(base, paraphrased);
  assert.equal(noMeaningful.hasMeaningfulChanges, false);
  assert.equal(noMeaningful.addedItems?.length, 0);
  assert.equal(noMeaningful.removedItems?.length, 0);
  assert.match(noMeaningful.changeSummary ?? "", /no meaningful scope changes/i);
});

test("IMP1-8. Random, unrelated, and empty revised inputs are rejected by /api/scope-diff", async () => {
  const { NextRequest } = await import("next/server");
  const scopeDiffRoute = await import("@/app/api/scope-diff/route");

  for (const invalidRevised of [
    "asdfghjkl 98765 !!!",
    "Who won yesterday's cricket match?",
    "Good morning",
  ]) {
    const res = await scopeDiffRoute.POST(
      new NextRequest("http://localhost/api/scope-diff", {
        method: "POST",
        body: JSON.stringify({
          originalRequestText: "Build a website with contact form.",
          revisedRequestText: invalidRevised,
          mode: "demo",
        }),
      })
    );
    assert.equal(res.status, 422, `Expected 422 for revised: ${invalidRevised}`);
  }
});

test("IMP1-9. AI scope diff verifies quotes against correct source text, exports edited copy & PDF, and detects cross-contradictions", async () => {
  const { mapAiScopeDiffToReport, formatBaselineFromBrief, formatScopeDiffForCopy } =
    await import("@/lib/scope-diff-engine");
  const { generateScopeDiffPdfBytes } = await import("@/lib/export-pdf");

  const brief = analyzeRequestWithDemoRules(
    "Build a mobile application that works 100% offline with zero connectivity.",
    "incomplete_valid_project_idea"
  );
  const approvedBaseline = formatBaselineFromBrief(brief);
  const revised =
    "Build a mobile application where all features must require continuous cloud connectivity and Stripe payment.";

  const mapped = mapAiScopeDiffToReport({
    payload: {
      has_meaningful_changes: true,
      change_summary: "Added Stripe payment and introduced cloud connectivity conflict.",
      added_items: [
        { description: "Stripe payment", source_quote: "Stripe payment" },
        { description: "Invented feature", source_quote: "not present in revised text" },
      ],
      removed_items: [],
      modified_items: [],
      parameter_changes: [],
      potential_scope_creep: ["Stripe payment integration added"],
      conflicting_requirements: [],
      impact_assessment: {
        workload_impact: "Increases backend and payment effort.",
        cost_impact: "Confirm change order fee.",
        timeline_impact: "Revisit delivery schedule.",
      },
      clarification_questions: ["Approve Stripe integration scope?"],
    },
    baselineText: `${brief.originalRequestText}\n${approvedBaseline}`,
    revisedRequestText: revised,
    baselineSource: "approved-brief",
    provider: "openai",
  });

  assert.equal(mapped.addedItems?.[0].verified, true);
  assert.equal(mapped.addedItems?.[1].verified, false);
  assert.equal(mapped.addedItems?.[1].sourceQuote, null);
  assert.ok(mapped.conflictingRequirements.length >= 1, "Cross-contradiction should trigger");

  mapped.changeSummary = "EDITED_SUMMARY: Scope conflict & ₹1,20,000 review";
  const copied = formatScopeDiffForCopy("Test Project", mapped, approvedBaseline);
  assert.ok(copied.includes("EDITED_SUMMARY: Scope conflict & ₹1,20,000 review"));

  const pdfBytes = await generateScopeDiffPdfBytes("Test Project", mapped, approvedBaseline);
  assert.ok(pdfBytes.length > 3000);
  assert.ok(new TextDecoder().decode(pdfBytes.slice(0, 8)).startsWith("%PDF-1."));
});

// ==========================================
// ROUND 3 IMPROVEMENT 2: ESTIMATION & PROPOSAL GENERATOR
// ==========================================

test("IMP2-1. Simple website & portfolio brief produce scoped tasks without unrequested e-commerce/CRM features", async () => {
  const { buildStructuredEstimateAndProposal } = await import(
    "@/lib/estimation-proposal-engine"
  );

  const brief = analyzeRequestWithDemoRules(
    "I need a portfolio website for a photographer with bio, galleries, and contact form.",
    "incomplete_valid_project_idea"
  );
  const { estimation, proposal } = buildStructuredEstimateAndProposal(brief);

  assert.ok((estimation.tasks?.length ?? 0) >= 3);
  assert.ok(
    !estimation.tasks!.some((t) => /checkout|payment gateway|erp|inventory/i.test(t.name)),
    "Should never invent unrequested e-commerce/ERP tasks on a portfolio brief"
  );
  assert.ok(estimation.tasks!.some((t) => /qa|testing/i.test(t.name)));
  assert.ok(estimation.tasks!.some((t) => /revision/i.test(t.name)));
  assert.ok(estimation.tasks!.some((t) => /deployment/i.test(t.name)));
  assert.ok((proposal.proposedSolution?.length ?? 0) > 20);
  assert.ok((proposal.revisionPolicy?.length ?? 0) > 10);
  assert.ok((proposal.nextSteps?.length ?? 0) >= 1);
  assert.ok((proposal.paymentMilestones?.length ?? 0) >= 2);
});

test("IMP2-2. Mobile app brief creates dependency-aware timeline without promising guaranteed delivery dates", async () => {
  const { buildStructuredEstimateAndProposal } = await import(
    "@/lib/estimation-proposal-engine"
  );

  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[1].text,
    "valid_project_request"
  );
  const { estimation, proposal } = buildStructuredEstimateAndProposal(brief, {
    currency: "USD",
    pricingMode: "hourly",
    rateAmount: 60,
    contingencyPercent: 20,
    effortUnit: "days",
    hoursPerDay: 6,
  });

  assert.equal(brief.projectCategory, "Mobile Application");
  assert.ok((estimation.timelineSchedule?.length ?? 0) >= 2);
  assert.ok((estimation.criticalTasks?.length ?? 0) >= 1);
  assert.match(estimation.effortRange, /days/i);
  assert.match(estimation.baseCostSummary ?? "", /\$/);
  assert.match(estimation.contingencyCostSummary ?? "", /20% contingency/i);
  assert.match(proposal.timelineNote, /not a guaranteed|subject to/i);
});

test("IMP2-3. Complex e-commerce computes INR costs, separate contingency, and recalculates live on task/rate edits", async () => {
  const {
    buildStructuredEstimateAndProposal,
    recalculateEstimationDraft,
    syncProposalWithEstimation,
  } = await import("@/lib/estimation-proposal-engine");

  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[0].text,
    "valid_project_request"
  );
  const { estimation, proposal } = buildStructuredEstimateAndProposal(brief, {
    currency: "INR",
    pricingMode: "hourly",
    rateAmount: 1500,
    contingencyPercent: 10,
  });

  assert.equal(brief.projectCategory, "E-Commerce");
  const initialMin = estimation.totalMinHours ?? 0;
  const initialMax = estimation.totalMaxHours ?? 0;
  assert.ok(initialMin > 0 && initialMax >= initialMin);
  assert.match(estimation.baseCostSummary ?? "", /₹/);
  assert.match(estimation.contingencyCostSummary ?? "", /10% contingency/i);
  assert.ok(
    proposal.paymentMilestones!.every((m) => m.amountLabel.includes("₹")),
    "Payment milestones should reflect calculated INR amounts"
  );

  // Edit a task's hours + fixed fee mode and verify recalculation
  const editedTasks = estimation.tasks!.map((t, idx) =>
    idx === 0 ? { ...t, minHours: 10, maxHours: 14 } : t
  );
  const recalculated = recalculateEstimationDraft({
    ...estimation,
    tasks: editedTasks,
    pricingMode: "fixed",
    rateAmount: 120000,
    contingencyPercent: 15,
  });
  const resyncedProposal = syncProposalWithEstimation(proposal, recalculated);

  assert.ok((recalculated.totalMinHours ?? 0) > initialMin);
  assert.match(recalculated.baseCostSummary ?? "", /₹1,20,000/);
  assert.match(recalculated.contingencyCostSummary ?? "", /₹18,000/);
  assert.match(resyncedProposal.budgetNote, /₹1,20,000/);
});

test("IMP2-4. Incomplete brief & contradictory brief keep unclear/conflicting scope excluded and handle missing rate honestly", async () => {
  const { buildStructuredEstimateAndProposal } = await import(
    "@/lib/estimation-proposal-engine"
  );

  const sparse = analyzeRequestWithDemoRules(
    "Need a website for my company.",
    "incomplete_valid_project_idea"
  );
  const sparseRes = buildStructuredEstimateAndProposal(sparse);
  assert.equal(sparseRes.estimation.rateAmount, null);
  assert.match(sparseRes.estimation.costRange, /not specified/i);
  assert.match(sparseRes.proposal.budgetNote, /not specified/i);
  assert.ok(
    sparseRes.estimation.missingForAccurateEstimate.some((m) => /Freelancer rate/i.test(m))
  );

  const conflicting = analyzeRequestWithDemoRules(
    "Build a mobile app. Must work completely offline without internet. All features must require continuous cloud connectivity.",
    "valid_project_request"
  );
  const conflictRes = buildStructuredEstimateAndProposal(conflicting);
  assert.ok(
    conflictRes.estimation.unclearExcludedScope!.some((x) => /Contradiction/i.test(x))
  );
  assert.ok(
    conflictRes.proposal.exclusions.some((e) => /Contradiction/i.test(e))
  );
});

test("IMP2-5. Zero values (rate=0, 0 contingency, 0 hours, empty tasks) compute cleanly without NaN", async () => {
  const {
    buildStructuredEstimateAndProposal,
    recalculateEstimationDraft,
  } = await import("@/lib/estimation-proposal-engine");

  const brief = analyzeRequestWithDemoRules(
    "Need a portfolio site.",
    "incomplete_valid_project_idea"
  );
  const { estimation } = buildStructuredEstimateAndProposal(brief, {
    currency: "INR",
    pricingMode: "hourly",
    rateAmount: 0,
    contingencyPercent: 0,
  });

  const zeroTasks = recalculateEstimationDraft({
    ...estimation,
    tasks: estimation.tasks!.map((t) => ({ ...t, minHours: 0, maxHours: 0 })),
  });
  assert.equal(zeroTasks.totalMinHours, 0);
  assert.equal(zeroTasks.totalMaxHours, 0);
  assert.match(zeroTasks.baseCostSummary ?? "", /₹0/);
  assert.ok(!/NaN/.test(zeroTasks.costRange));

  const emptyTasks = recalculateEstimationDraft({
    ...zeroTasks,
    tasks: [],
  });
  assert.equal(emptyTasks.totalMinHours, 0);
  assert.ok(!/NaN/.test(emptyTasks.costRange));
});

test("IMP2-6. AI mapping, API route validation, and edited Proposal PDF export work end-to-end", async () => {
  const { NextRequest } = await import("next/server");
  const route = await import("@/app/api/estimate-proposal/route");
  const { mapAiEstimationAndProposal, formatProposalForCopy } = await import(
    "@/lib/estimation-proposal-engine"
  );
  const { generateProposalPdfBytes } = await import("@/lib/export-pdf");

  const badRes = await route.POST(
    new NextRequest("http://localhost/api/estimate-proposal", {
      method: "POST",
      body: JSON.stringify({ invalid: true }),
    })
  );
  assert.equal(badRes.status, 400);

  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[0].text,
    "valid_project_request"
  );
  const mapped = mapAiEstimationAndProposal({
    payload: {
      complexity: "High",
      tasks: [
        {
          name: "Catalog & Storefront UI",
          description: "Implement confirmed product catalog browsing",
          priority: "High",
          dependencies: ["Approved design system"],
          min_hours: 12,
          max_hours: 18,
          is_critical_path: true,
          phase_label: "Core Storefront",
          source_requirement: brief.confirmedRequirements[0]?.text ?? null,
          uncertainty_note: "Depends on SKU count",
        },
      ],
      timeline_notes: "Approximately 2–3 weeks depending on feedback",
      assumptions: ["Client supplies product images"],
      proposed_solution: "Phased responsive e-commerce build",
      exclusions: ["Custom ERP integration"],
      revision_policy: "Up to 2 consolidated rounds included",
      client_responsibilities: ["Supply brand assets"],
      next_steps: ["Confirm payment gateway before kickoff"],
    },
    brief,
    provider: "openai",
    pricing: { currency: "INR", pricingMode: "hourly", rateAmount: 2000, contingencyPercent: 10 },
  });

  assert.equal(mapped.estimation.sourceMode, "ai");
  assert.equal(mapped.estimation.totalMinHours, 12);
  assert.equal(mapped.estimation.totalMaxHours, 18);
  assert.match(mapped.estimation.baseCostSummary ?? "", /₹24,000 – ₹36,000/);

  mapped.proposal.proposedSolution = "EDITED_SOLUTION: Custom ₹2,000/hr storefront";
  const copied = formatProposalForCopy("Storefront Project", mapped.proposal, mapped.estimation);
  assert.ok(copied.includes("EDITED_SOLUTION: Custom ₹2,000/hr storefront"));

  const pdfBytes = await generateProposalPdfBytes(
    "Storefront Project",
    brief,
    mapped.proposal,
    mapped.estimation
  );
  assert.ok(pdfBytes.length > 4000);
  assert.ok(new TextDecoder().decode(pdfBytes.slice(0, 8)).startsWith("%PDF-1."));
});

// ==========================================
// ROUND 3 IMPROVEMENT 3: CLIENT COLLABORATION & APPROVAL SYSTEM
// ==========================================

function createInMemoryTestShareRepo() {
  const shares = new Map<string, import("@/lib/storage/supabase-share-repo").StoredShareLinkRecord>();
  const submissions = new Map<string, import("@/types/workspace").ClientSubmissionRecord>();

  const repo: import("@/lib/storage/supabase-share-repo").ShareRepository = {
    async createShareLink(rec) {
      shares.set(rec.id, structuredClone(rec));
      return structuredClone(rec);
    },
    async findByTokenHash(tokenHash) {
      for (const rec of shares.values()) {
        if (rec.tokenHash === tokenHash) return structuredClone(rec);
      }
      return null;
    },
    async findById(shareId) {
      const rec = shares.get(shareId);
      return rec ? structuredClone(rec) : null;
    },
    async updateShareLink(shareId, patch) {
      const existing = shares.get(shareId);
      if (!existing) throw new Error("Not found");
      const next = { ...existing, ...patch };
      shares.set(shareId, next);
      return structuredClone(next);
    },
    async createSubmission(sub) {
      submissions.set(sub.id, structuredClone(sub));
      return structuredClone(sub);
    },
    async listSubmissions(shareId) {
      return Array.from(submissions.values())
        .filter((s) => s.shareId === shareId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((s) => structuredClone(s));
    },
    async updateSubmission(submissionId, patch) {
      const existing = submissions.get(submissionId);
      if (!existing) throw new Error("Submission not found");
      const next = { ...existing, ...patch };
      submissions.set(submissionId, next);
      return structuredClone(next);
    },
  };

  return { repo, shares, submissions };
}

test("IMP3-1. Unconfigured persistent share storage fails closed (503) and preserves disabled cloud CRUD (403)", async () => {
  const { NextRequest } = await import("next/server");
  const { getShareStorageStatus } = await import("@/lib/storage/supabase-share-repo");
  const {
    handleCreateShareRequest,
    handleGetClientPortalRequest,
  } = await import("@/lib/share-route-handlers");
  const projectsRoute = await import("@/app/api/projects/route");

  const status = getShareStorageStatus({});
  assert.equal(status.configured, false);
  assert.ok(status.blocker && status.blocker.length > 20);

  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[0].text,
    "valid_project_request"
  );
  const createRes = await handleCreateShareRequest(
    new NextRequest("http://localhost/api/shares", {
      method: "POST",
      body: JSON.stringify({
        projectId: "p1",
        projectName: "Store",
        versionId: "v1",
        brief,
      }),
    })
  );
  assert.equal(createRes.status, 503);
  const createJson = (await createRes.json()) as { code: string };
  assert.equal(createJson.code, "SHARE_STORAGE_UNAVAILABLE");

  const portalRes = await handleGetClientPortalRequest("abcdefghijklmnopqrstuvwxyz123456");
  assert.equal(portalRes.status, 503);

  const projectsRes = await projectsRoute.GET(
    new NextRequest("http://localhost/api/projects")
  );
  assert.ok(projectsRes.status === 401 || projectsRes.status === 503);
});

test("IMP3-2. Share links store ONLY hashed tokens and enforce owner/token access control on every request", async () => {
  const { NextRequest } = await import("next/server");
  const {
    handleCreateShareRequest,
    handleGetOwnerShareRequest,
    handleGetClientPortalRequest,
    handlePatchOwnerShareRequest,
  } = await import("@/lib/share-route-handlers");

  const { repo, shares } = createInMemoryTestShareRepo();
  const brief = analyzeRequestWithDemoRules(
    "I need a portfolio website for a photographer with galleries and contact form.",
    "incomplete_valid_project_idea"
  );

  const createRes = await handleCreateShareRequest(
    new NextRequest("http://localhost/api/shares", {
      method: "POST",
      body: JSON.stringify({
        projectId: "proj-1",
        projectName: "Photographer Portfolio",
        versionId: "ver-1",
        brief,
        expiresInHours: 48,
      }),
    }),
    repo
  );
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()) as {
    metadata: { shareId: string; status: string };
    shareToken: string;
    ownerToken: string;
  };

  assert.ok(created.shareToken.length >= 32);
  assert.ok(created.ownerToken.length >= 32);
  assert.equal(created.metadata.status, "Shared");

  // Stored DB record must NEVER contain plaintext shareToken or ownerToken
  const storedRaw = JSON.stringify(Array.from(shares.values()));
  assert.equal(storedRaw.includes(created.shareToken), false);
  assert.equal(storedRaw.includes(created.ownerToken), false);

  // Wrong/malformed share token -> 404
  const badTokenRes = await handleGetClientPortalRequest("wrong-token-not-valid-1234567890", repo);
  assert.equal(badTokenRes.status, 404);

  // Missing owner token -> 401; wrong owner token -> 403
  const missingOwnerRes = await handleGetOwnerShareRequest(
    new NextRequest(`http://localhost/api/shares/${created.metadata.shareId}`),
    created.metadata.shareId,
    repo
  );
  assert.equal(missingOwnerRes.status, 401);

  const wrongOwnerRes = await handlePatchOwnerShareRequest(
    new NextRequest(`http://localhost/api/shares/${created.metadata.shareId}`, {
      method: "PATCH",
      headers: { "x-briefready-owner-token": "wrong-owner-secret-token-1234567890" },
      body: JSON.stringify({ action: "revoke" }),
    }),
    created.metadata.shareId,
    repo
  );
  assert.equal(wrongOwnerRes.status, 403);
});

test("IMP3-3. Full client review lifecycle: Under Review -> Clarifications -> Changes Requested -> Explicit Approval & duplicate prevention", async () => {
  const { NextRequest } = await import("next/server");
  const {
    handleCreateShareRequest,
    handleGetClientPortalRequest,
    handlePostClientPortalRequest,
  } = await import("@/lib/share-route-handlers");

  const { repo } = createInMemoryTestShareRepo();
  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[0].text,
    "valid_project_request"
  );

  const createRes = await handleCreateShareRequest(
    new NextRequest("http://localhost/api/shares", {
      method: "POST",
      body: JSON.stringify({
        projectId: "proj-ecomm",
        projectName: "Clothing Store",
        versionId: "ver-1",
        brief,
      }),
    }),
    repo
  );
  const { shareToken } = (await createRes.json()) as {
    shareToken: string;
    ownerToken: string;
    metadata: { shareId: string };
  };

  // Opening link transitions Shared -> Under Review (never auto-approves)
  const getPortalRes = await handleGetClientPortalRequest(shareToken, repo);
  assert.equal(getPortalRes.status, 200);
  const portalData = (await getPortalRes.json()) as {
    metadata: { status: string };
  };
  assert.equal(portalData.metadata.status, "Under Review");

  // Client submits clarification answers
  const clarRes = await handlePostClientPortalRequest(
    new NextRequest(`http://localhost/api/review/${shareToken}`, {
      method: "POST",
      body: JSON.stringify({
        action: "clarification",
        clientName: "Rohan Mehta",
        clarificationAnswers: [
          {
            questionId: brief.questionsForClient[0]?.id ?? "q1",
            question: brief.questionsForClient[0]?.question ?? "Platform?",
            answer: "Use Shopify with Razorpay.",
          },
        ],
      }),
    }),
    shareToken,
    repo
  );
  assert.equal(clarRes.status, 201);

  // Client requests changes -> status becomes Changes Requested
  const changeRes = await handlePostClientPortalRequest(
    new NextRequest(`http://localhost/api/review/${shareToken}`, {
      method: "POST",
      body: JSON.stringify({
        action: "change_request",
        clientName: "Rohan Mehta",
        suggestedChanges: [
          {
            targetArea: "Deliverables",
            description: "Add GST invoice PDF generation",
            reason: "Required for B2B buyers",
          },
        ],
      }),
    }),
    shareToken,
    repo
  );
  assert.equal(changeRes.status, 201);
  const changeJson = (await changeRes.json()) as {
    metadata: { status: string };
    submission: { suggestedChanges: Array<{ decisionStatus: string }> };
  };
  assert.equal(changeJson.metadata.status, "Changes Requested");
  assert.equal(changeJson.submission.suggestedChanges[0].decisionStatus, "Pending");

  // Attempt approval without confirmedApproval=true -> 400
  const unconfirmedRes = await handlePostClientPortalRequest(
    new NextRequest(`http://localhost/api/review/${shareToken}`, {
      method: "POST",
      body: JSON.stringify({
        action: "approve",
        clientName: "Rohan Mehta",
        confirmedApproval: false,
      }),
    }),
    shareToken,
    repo
  );
  assert.equal(unconfirmedRes.status, 400);

  // Explicit approval -> 201 Approved
  const approveRes = await handlePostClientPortalRequest(
    new NextRequest(`http://localhost/api/review/${shareToken}`, {
      method: "POST",
      body: JSON.stringify({
        action: "approve",
        clientName: "Rohan Mehta",
        confirmedApproval: true,
      }),
    }),
    shareToken,
    repo
  );
  assert.equal(approveRes.status, 201);
  const approveJson = (await approveRes.json()) as {
    metadata: { status: string; approvedBy: string };
  };
  assert.equal(approveJson.metadata.status, "Approved");
  assert.equal(approveJson.metadata.approvedBy, "Rohan Mehta");

  // Duplicate approval attempt -> 409 ALREADY_APPROVED
  const dupRes = await handlePostClientPortalRequest(
    new NextRequest(`http://localhost/api/review/${shareToken}`, {
      method: "POST",
      body: JSON.stringify({
        action: "approve",
        clientName: "Rohan Mehta",
        confirmedApproval: true,
      }),
    }),
    shareToken,
    repo
  );
  assert.equal(dupRes.status, 409);
  const dupJson = (await dupRes.json()) as { code: string };
  assert.equal(dupJson.code, "ALREADY_APPROVED");
});

test("IMP3-4. Expiration, revocation, freelancer accept/reject, preserved versions, and fresh approval on scope change", async () => {
  const {
    createShareLinkService,
    getClientPortalViewService,
    submitClientReviewService,
    updateShareByOwnerService,
    decideClientSuggestionByOwnerService,
    ShareServiceError,
  } = await import("@/lib/share-service");
  const {
    recordApprovedVersionOnProject,
    enforceReapprovalIfApprovedScopeChanged,
    applyClientSuggestionDecisionToProject,
  } = await import("@/lib/approval-workflow");

  const { repo } = createInMemoryTestShareRepo();
  const brief = analyzeRequestWithDemoRules(
    SAMPLE_REQUESTS[0].text,
    "valid_project_request"
  );

  const t0 = Date.UTC(2026, 0, 1, 10, 0, 0);
  const { metadata, shareToken, ownerToken } = await createShareLinkService(
    repo,
    {
      projectId: "proj-rev",
      projectName: "Store v1",
      versionId: "ver-1",
      brief,
      proposal: null,
      estimation: null,
      expiresInHours: 2,
      nowMs: t0,
    }
  );

  // Expired after 3 hours -> LINK_EXPIRED (410)
  await assert.rejects(
    () => getClientPortalViewService(repo, shareToken, t0 + 3 * 3600_000),
    (err: unknown) =>
      err instanceof ShareServiceError &&
      err.code === "LINK_EXPIRED" &&
      err.status === 410
  );

  // Extend expiry + submit change + decide suggestion
  await updateShareByOwnerService(
    repo,
    metadata.shareId,
    ownerToken,
    { type: "extend", expiresInHours: 24 },
    t0 + 1000
  );
  const { submission } = await submitClientReviewService(
    repo,
    shareToken,
    {
      action: "change_request",
      clientName: "Ananya",
      suggestedChanges: [
        {
          targetArea: "Deliverables",
          description: "Add wishlist feature",
          reason: "Requested for Phase 1",
        },
      ],
    },
    t0 + 2000
  );
  const decided = await decideClientSuggestionByOwnerService(
    repo,
    {
      shareId: metadata.shareId,
      ownerToken,
      submissionId: submission.id,
      changeId: submission.suggestedChanges[0].id,
      decision: "Accepted",
      freelancerNote: "Accepted into next version",
    },
    t0 + 2500
  );
  assert.equal(decided.suggestedChanges[0].decisionStatus, "Accepted");

  // Explicit approval on share link, then republish changed scope -> resets to Shared & clears approval
  await submitClientReviewService(
    repo,
    shareToken,
    {
      action: "approve",
      clientName: "Ananya",
      confirmedApproval: true,
    },
    t0 + 3000
  );
  const modifiedBrief = {
    ...brief,
    confirmedRequirements: [
      ...brief.confirmedRequirements,
      {
        id: "req-new",
        text: "Support wishlist feature",
        sourceQuote: null,
        evidenceStatus: "unverified" as const,
      },
    ],
  };
  const republished = await updateShareByOwnerService(
    repo,
    metadata.shareId,
    ownerToken,
    {
      type: "republish",
      versionId: "ver-2",
      projectName: "Store v2",
      brief: modifiedBrief,
      proposal: null,
      estimation: null,
    },
    t0 + 4000
  );
  assert.equal(republished.status, "Shared");
  assert.equal(republished.approvedAt, null);

  // Revoke blocks access immediately -> LINK_REVOKED (410)
  const revoked = await updateShareByOwnerService(
    repo,
    metadata.shareId,
    ownerToken,
    { type: "revoke" },
    t0 + 5000
  );
  assert.equal(revoked.status, "Revoked");
  await assert.rejects(
    () => getClientPortalViewService(repo, shareToken, t0 + 6000),
    (err: unknown) =>
      err instanceof ShareServiceError &&
      err.code === "LINK_REVOKED" &&
      err.status === 410
  );

  // Local workspace change management preserves approved version & invalidates approval on edit
  const baseProject: import("@/types/workspace").SavedProject = {
    id: "local-1",
    name: "Local Store",
    status: "Draft",
    createdAt: new Date(t0).toISOString(),
    updatedAt: new Date(t0).toISOString(),
    originalRequestText: SAMPLE_REQUESTS[0].text,
    brief,
    versions: [
      {
        versionId: "ver-1",
        createdAt: new Date(t0).toISOString(),
        label: "v1",
        originalRequestText: SAMPLE_REQUESTS[0].text,
        briefSnapshot: brief,
      },
    ],
    scopeDiffs: [],
    proposal: null,
    meetingNotes: [],
    estimation: null,
    clientSubmissions: [submission],
  };

  const approvedProj = recordApprovedVersionOnProject(baseProject, {
    approvedBy: "Ananya",
  });
  assert.equal(approvedProj.status, "Approved");
  assert.equal(approvedProj.approvedVersions?.length, 1);

  const afterAcceptedSuggestion = applyClientSuggestionDecisionToProject(approvedProj, {
    submissionId: submission.id,
    changeId: submission.suggestedChanges[0].id,
    decision: "Accepted",
    freelancerNote: "Added to scope",
    appendAcceptedToBrief: true,
  });
  const invalidated = enforceReapprovalIfApprovedScopeChanged(
    approvedProj,
    afterAcceptedSuggestion
  );
  assert.equal(invalidated.status, "Draft");
  assert.equal(invalidated.requiresReapproval, true);
  assert.equal(invalidated.activeApproval, null);
  assert.equal(invalidated.approvedVersions?.length, 1, "Previous approved snapshot must be preserved");
});

// ==========================================
// FINAL INTEGRATION AUDIT TESTS
// ==========================================

test("FINAL-1. End-to-end journey: vague request -> brief edits -> scope diff -> estimate & proposal -> client share/review -> explicit approval -> edit invalidation", async () => {
  const {
    buildStructuredEstimateAndProposal,
    recalculateEstimationDraft,
    syncProposalWithEstimation,
  } = await import("@/lib/estimation-proposal-engine");
  const {
    createShareLinkService,
    getClientPortalViewService,
    submitClientReviewService,
    updateShareByOwnerService,
    decideClientSuggestionByOwnerService,
  } = await import("@/lib/share-service");
  const {
    recordApprovedVersionOnProject,
    enforceReapprovalIfApprovedScopeChanged,
  } = await import("@/lib/approval-workflow");

  // 1-2. Vague request -> generate structured brief
  const vague = "Need a clothing online store with 25 products for my brand.";
  const val = validateProjectRequest(vague);
  assert.equal(val.isProcessable, true);
  const brief = analyzeRequestWithDemoRules(
    vague,
    val.classification === "incomplete_valid_project_idea"
      ? "incomplete_valid_project_idea"
      : "valid_project_request"
  );

  // 3. Edit requirements, assumptions, deliverables, and questions
  brief.confirmedRequirements[0].text = "Responsive storefront with 25 clothing products";
  brief.deliverablesChecklist[0].completed = true;
  brief.assumptionsToConfirm[0].rationale = "EDITED_ASSUMPTION: Confirm Razorpay before kickoff.";
  brief.questionsForClient[0].status = "Answered";
  brief.questionsForClient[0].answerNotes = "Razorpay confirmed";

  // 4. Scope Change Detection against revised request
  const revised =
    "Need a clothing online store with 500 products, ₹1,20,000 budget, and Razorpay checkout within 3 weeks.";
  const diff = analyzeScopeDiffWithDemoRules(vague, revised);
  assert.equal(diff.hasMeaningfulChanges, true);
  assert.ok(diff.parameterChanges?.some((p) => p.category === "Quantity"));

  // 5-6. Generate Estimate & Proposal, then edit rate & effort
  const generated = buildStructuredEstimateAndProposal(brief);
  const editedEst = recalculateEstimationDraft({
    ...generated.estimation,
    currency: "INR",
    pricingMode: "hourly",
    rateAmount: 2000,
    contingencyPercent: 10,
  });
  const editedProposal = syncProposalWithEstimation(
    { ...generated.proposal, projectOverview: "UPDATED_OVERVIEW: Launch storefront MVP" },
    editedEst
  );
  assert.match(editedEst.baseCostSummary ?? "", /₹/);
  assert.match(editedProposal.budgetNote, /₹/);

  // 8-13. Share -> Client Portal -> Clarifications + Change Request -> Accept -> Explicit Approval
  const { repo } = createInMemoryTestShareRepo();
  const created = await createShareLinkService(repo, {
    projectId: "e2e-proj",
    projectName: brief.briefTitle,
    versionId: "ver-1",
    brief,
    proposal: editedProposal,
    estimation: editedEst,
  });

  const portal = await getClientPortalViewService(repo, created.shareToken);
  assert.equal(portal.metadata.status, "Under Review");

  await submitClientReviewService(repo, created.shareToken, {
    action: "clarification",
    clientName: "Neha",
    clarificationAnswers: [
      {
        questionId: brief.questionsForClient[0]?.id ?? "q1",
        question: brief.questionsForClient[0]?.question ?? "Payment?",
        answer: "Razorpay only",
      },
    ],
  });

  const chg = await submitClientReviewService(repo, created.shareToken, {
    action: "change_request",
    clientName: "Neha",
    suggestedChanges: [
      {
        targetArea: "Deliverables",
        description: "Include size chart popup",
        reason: "Reduces apparel returns",
      },
    ],
  });
  await decideClientSuggestionByOwnerService(repo, {
    shareId: created.metadata.shareId,
    ownerToken: created.ownerToken,
    submissionId: chg.submission.id,
    changeId: chg.submission.suggestedChanges[0].id,
    decision: "Accepted",
    freelancerNote: "Included in scope",
  });

  const updatedBrief = {
    ...brief,
    confirmedRequirements: [
      ...brief.confirmedRequirements,
      {
        id: "req-size-chart",
        text: "Include size chart popup",
        sourceQuote: null,
        evidenceStatus: "unverified" as const,
      },
    ],
  };

  await updateShareByOwnerService(repo, created.metadata.shareId, created.ownerToken, {
    type: "republish",
    versionId: "ver-2",
    projectName: brief.briefTitle,
    brief: updatedBrief,
    proposal: editedProposal,
    estimation: editedEst,
  });

  const approvedPortal = await submitClientReviewService(repo, created.shareToken, {
    action: "approve",
    clientName: "Neha",
    confirmedApproval: true,
  });
  assert.equal(approvedPortal.metadata.status, "Approved");

  // 14. Modify approved local project -> preserves history & requires fresh approval
  const saved: import("@/types/workspace").SavedProject = {
    id: "e2e-proj",
    name: brief.briefTitle,
    status: "Draft",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    originalRequestText: vague,
    brief: updatedBrief,
    versions: [],
    scopeDiffs: [diff],
    proposal: editedProposal,
    meetingNotes: [],
    estimation: editedEst,
  };
  const approvedSaved = recordApprovedVersionOnProject(saved, { approvedBy: "Neha" });
  const modifiedSaved: import("@/types/workspace").SavedProject = {
    ...approvedSaved,
    brief: {
      ...approvedSaved.brief,
      briefTitle: "Modified After Sign-Off",
    },
  };
  const invalidated = enforceReapprovalIfApprovedScopeChanged(
    approvedSaved,
    modifiedSaved
  );
  assert.equal(invalidated.status, "Draft");
  assert.equal(invalidated.requiresReapproval, true);
  assert.equal(invalidated.approvedVersions?.length, 1);
});

test("FINAL-2. All 3 PDF exports (Brief, Scope Diff, Proposal) render cleanly with zero table overflow warnings", async () => {
  const { buildStructuredEstimateAndProposal } = await import(
    "@/lib/estimation-proposal-engine"
  );
  const { generateScopeDiffPdfBytes, generateProposalPdfBytes } = await import(
    "@/lib/export-pdf"
  );

  const brief = analyzeRequestWithDemoRules(
    `${SAMPLE_REQUESTS[0].text}\nBudget ₹75,000, launch in 6 weeks.`,
    "valid_project_request"
  );
  brief.briefTitle = "Final Audit Storefront — ₹1,20,000";
  brief.projectConstraints.push({
    id: "con-1",
    text: "Must support INR GST tax calculation at checkout.",
  });

  const diff = analyzeScopeDiffWithDemoRules(
    "Build an e-commerce store with 25 products and ₹75,000 budget in 6 weeks.",
    "Build an e-commerce store with 500 products, ₹1,20,000 budget, and Stripe checkout in 3 weeks."
  );
  const { estimation, proposal } = buildStructuredEstimateAndProposal(brief, {
    currency: "INR",
    pricingMode: "hourly",
    rateAmount: 2000,
    contingencyPercent: 15,
  });

  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args.map((a) => String(a)).join(" "));
  };

  try {
    const briefPdf = await generateBriefPdfBytes(brief);
    const diffPdf = await generateScopeDiffPdfBytes(brief.briefTitle, diff, brief.originalRequestText);
    const propPdf = await generateProposalPdfBytes(brief.briefTitle, brief, proposal, estimation);

    assert.ok(briefPdf.length > 5000);
    assert.ok(diffPdf.length > 3000);
    assert.ok(propPdf.length > 5000);
    assert.equal(
      logs.filter((l) => /could not fit page/i.test(l)).length,
      0,
      `Unexpected autoTable width warnings: ${logs.join(" | ")}`
    );
  } finally {
    console.log = origLog;
  }
});

// ==========================================
// SUPABASE CONNECTION, AUTH & JUDGES DEMO ACCESS TESTS
// ==========================================

test("AUTH-1. Supabase URL & service-role key validators reject dashboard URLs and publishable keys", async () => {
  const { isValidSupabaseApiUrl, isValidServiceRoleKey, getSupabasePublicConfig } =
    await import("@/lib/supabase/config");
  const { getShareStorageStatus } = await import(
    "@/lib/storage/supabase-share-repo"
  );

  assert.equal(
    isValidSupabaseApiUrl("https://supabase.com/dashboard/project/ibqxqrkojegtcljubocv"),
    false
  );
  assert.equal(
    isValidSupabaseApiUrl("https://ibqxqrkojegtcljubocv.supabase.co"),
    true
  );

  assert.equal(
    isValidServiceRoleKey("sb_publishable_ygpPB6ZOvO_buh6i3JYQ0Q_w5iX_Q89"),
    false
  );
  assert.equal(isValidServiceRoleKey("sb_secret_real_example_key"), true);

  const cfgBadUrl = getSupabasePublicConfig({
    NEXT_PUBLIC_SUPABASE_URL: "https://supabase.com/dashboard/project/ibqxqrkojegtcljubocv",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_123",
  });
  assert.equal(cfgBadUrl, null);

  const shareWithPublishableRole = getShareStorageStatus({
    SUPABASE_URL: "https://ibqxqrkojegtcljubocv.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_ygpPB6ZOvO_buh6i3JYQ0Q_w5iX_Q89",
  });
  assert.equal(shareWithPublishableRole.configured, false);
  assert.match(shareWithPublishableRole.blocker ?? "", /publishable.*key/i);
});

test("AUTH-2. Demo judge access stays hidden unless explicitly enabled with real credentials", async () => {
  const { getDemoAccessConfig } = await import("@/app/api/auth/demo-access/route");

  const disabled = getDemoAccessConfig({
    NEXT_PUBLIC_SUPABASE_URL: "https://ibqxqrkojegtcljubocv.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_123",
    DEMO_JUDGE_ENABLED: "false",
    DEMO_JUDGE_EMAIL: "demo@briefready.app",
    DEMO_JUDGE_PASSWORD: "secret",
  });
  assert.equal(disabled.available, false);
  assert.equal(disabled.email, null);
  assert.equal(disabled.password, null);

  const missingCreds = getDemoAccessConfig({
    NEXT_PUBLIC_SUPABASE_URL: "https://ibqxqrkojegtcljubocv.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_123",
    DEMO_JUDGE_ENABLED: "true",
    DEMO_JUDGE_EMAIL: "",
    DEMO_JUDGE_PASSWORD: "",
  });
  assert.equal(missingCreds.available, false);

  const ready = getDemoAccessConfig({
    NEXT_PUBLIC_SUPABASE_URL: "https://ibqxqrkojegtcljubocv.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_123",
    DEMO_JUDGE_ENABLED: "true",
    DEMO_JUDGE_EMAIL: "judge@briefready.example",
    DEMO_JUDGE_PASSWORD: "DemoPassword#2026",
  });
  assert.equal(ready.available, true);
  assert.equal(ready.email, "judge@briefready.example");
  assert.equal(ready.password, "DemoPassword#2026");
});

test("AUTH-3. Protected endpoints fail closed without a session and isolate demo users", async () => {
  const { NextRequest } = await import("next/server");
  const demoResetRoute = await import("@/app/api/auth/demo-reset/route");
  const { isDemoAccountUser } = await import("@/lib/supabase/server");

  const resetRes = await demoResetRoute.POST(
    new NextRequest("http://localhost/api/auth/demo-reset", { method: "POST" })
  );
  assert.ok(resetRes.status === 401 || resetRes.status === 503);

  assert.equal(
    isDemoAccountUser(
      { email: "judge@briefready.example", user_metadata: {} },
      { DEMO_JUDGE_EMAIL: "judge@briefready.example" }
    ),
    true
  );
  assert.equal(
    isDemoAccountUser(
      { email: "owner@studio.com", user_metadata: {} },
      { DEMO_JUDGE_EMAIL: "judge@briefready.example" }
    ),
    false
  );
});

test("AUTH-4. Demo seed generator produces isolated showcase projects with diffs, estimates, and proposals", async () => {
  const { buildDemoSeedProjects } = await import("@/lib/demo-seed-projects");
  const seeds = buildDemoSeedProjects();

  assert.equal(seeds.length, 3);
  assert.ok(seeds.every((p) => p.id.startsWith("demo-seed-")));
  assert.ok(seeds[0].scopeDiffs.length > 0);
  assert.ok(seeds[0].estimation !== null);
  assert.ok(seeds[0].proposal !== null);
});

test("AUTH-5. Email & password validation accepts standard Gmail formats and rejects malformed input", async () => {
  const { validateAuthEmail, validateAuthPassword } = await import(
    "@/lib/auth-validation"
  );

  // Standard Gmail formats (including test@gmail.com and +alias) must pass client validation
  assert.equal(validateAuthEmail("test@gmail.com").valid, true);
  assert.equal(validateAuthEmail("  freelancer.demo+tag@gmail.com  ").valid, true);
  assert.equal(validateAuthEmail("freelancer.demo+tag@gmail.com").normalized, "freelancer.demo+tag@gmail.com");
  assert.equal(validateAuthEmail("team@agency-studio.co.in").valid, true);

  // Malformed addresses must still fail cleanly
  assert.equal(validateAuthEmail("").valid, false);
  assert.equal(validateAuthEmail("not-an-email").valid, false);
  assert.equal(validateAuthEmail("user@localhost").valid, false);
  assert.equal(validateAuthEmail("user..name@gmail.com").valid, false);
  assert.equal(validateAuthEmail("user name@gmail.com").valid, false);

  // Password validation
  assert.equal(validateAuthPassword("", "signin").valid, false);
  assert.equal(validateAuthPassword("anypass", "signin").valid, true);
  assert.equal(validateAuthPassword("short", "signup").valid, false);
  assert.equal(validateAuthPassword("StrongPass1!", "signup").valid, true);
});

test("AUTH-6. Weak demo passwords like 123456 are rejected and never exposed on Demo Access", async () => {
  const { isStrongDemoPassword } = await import("@/lib/auth-validation");
  const { getDemoAccessConfig } = await import("@/app/api/auth/demo-access/route");

  assert.equal(isStrongDemoPassword("123456").strong, false);
  assert.equal(isStrongDemoPassword("password123").strong, false);
  assert.equal(isStrongDemoPassword("abcdefghij").strong, false);
  assert.equal(isStrongDemoPassword("BriefReady#Demo2026").strong, true);

  const weakEnv = getDemoAccessConfig({
    NEXT_PUBLIC_SUPABASE_URL: "https://ibqxqrkojegtcljubocv.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_123",
    DEMO_JUDGE_ENABLED: "true",
    DEMO_JUDGE_EMAIL: "judge@gmail.com",
    DEMO_JUDGE_PASSWORD: "123456",
  });
  assert.equal(weakEnv.available, false);
  assert.equal(weakEnv.email, null);
  assert.equal(weakEnv.password, null);
  assert.match(weakEnv.reason ?? "", /weak|strong|password/i);
});

test("AUTH-7. Supabase Auth errors are formatted separately with clear backend guidance", async () => {
  const { formatSupabaseAuthError } = await import("@/lib/auth-validation");

  const emailInvalid = formatSupabaseAuthError({
    code: "email_address_invalid",
    message: 'Email address "test@gmail.com" is invalid',
  });
  assert.equal(emailInvalid.source, "supabase");
  assert.equal(emailInvalid.code, "email_address_invalid");
  assert.match(emailInvalid.hint ?? "", /test@gmail\.com|Supabase Auth/i);

  const badCreds = formatSupabaseAuthError({
    code: "invalid_credentials",
    message: "Invalid login credentials",
  });
  assert.equal(badCreds.source, "supabase");
  assert.equal(badCreds.code, "invalid_credentials");
  assert.match(badCreds.hint ?? "", /Supabase Auth/i);
});

test("DEMO-1. Read-only /api/demo-samples returns curated showcase data while /api/projects stays fail-closed", async () => {
  const { NextRequest } = await import("next/server");
  const demoSamplesRoute = await import("@/app/api/demo-samples/route");
  const projectsRoute = await import("@/app/api/projects/route");

  const sampleRes = await demoSamplesRoute.GET();
  assert.equal(sampleRes.status, 200);
  const sampleJson = (await sampleRes.json()) as {
    source: string;
    readOnly: boolean;
    projects: Array<{ id: string; brief: unknown; proposal: unknown }>;
  };
  assert.equal(sampleJson.source, "curated-demo-showcase");
  assert.equal(sampleJson.readOnly, true);
  assert.equal(sampleJson.projects.length, 3);
  assert.ok(sampleJson.projects.every((p) => p.id.startsWith("demo-seed-")));

  const privateRes = await projectsRoute.GET(
    new NextRequest("http://localhost/api/projects")
  );
  assert.ok(privateRes.status === 401 || privateRes.status === 503);
});
