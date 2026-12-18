import type { BriefGenerator, GenerateBriefInput } from "@/lib/brief-generator";
import { computeCompletenessAssessment } from "@/lib/completeness";
import {
  extractMeaningfulSentences,
  isMeaningfulEvidenceQuote,
} from "@/lib/evidence-filter";
import { detectContradictions } from "@/lib/request-validator";
import type {
  AssumptionItem,
  BriefItem,
  ClientQuestionItem,
  DeliverableItem,
  EvidenceItem,
  PriorityActionItem,
  ProjectBrief,
  ProjectCategory,
  ReadinessChecklistItem,
  RequirementItem,
  ScopeRiskItem,
  SeverityLevel,
} from "@/types/brief";

/**
 * LOCAL HEURISTIC DEMO GENERATOR — NOT AI-GENERATED.
 *
 * Used strictly when running in Local Demo Mode (no AI API call).
 * Supports 18+ project categories, mixed Hindi-English phrases,
 * contradiction detection, and strict verbatim quote verification.
 */

const DEMO_LATENCY_MS = 350;

function makeId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

function splitSentences(raw: string): string[] {
  return extractMeaningfulSentences(raw);
}

function findVerbatimQuote(
  originalText: string,
  sentences: string[],
  pattern: RegExp
): string | null {
  for (const sentence of sentences) {
    if (
      pattern.test(sentence) &&
      isMeaningfulEvidenceQuote(originalText, sentence)
    ) {
      return sentence;
    }
  }
  return null;
}

function createRequirement(
  index: number,
  text: string,
  originalText: string,
  sentences: string[],
  quotePattern: RegExp
): RequirementItem {
  const quote = findVerbatimQuote(originalText, sentences, quotePattern);
  return {
    id: makeId("req", index),
    text,
    sourceQuote: quote,
    evidenceStatus: quote ? "verified" : "unverified",
  };
}

export function buildClientMessageDraft(
  briefTitle: string,
  questions: ClientQuestionItem[],
  missingDecisions: BriefItem[]
): string {
  const activeQuestions = questions.filter((q) => q.status !== "Resolved");
  const topQuestions = (activeQuestions.length > 0 ? activeQuestions : questions).slice(0, 5);
  const bulletLines =
    topQuestions.length > 0
      ? topQuestions.map((q, idx) => `${idx + 1}. ${q.question}`)
      : missingDecisions
          .slice(0, 3)
          .map((m, idx) => `${idx + 1}. Could you confirm: ${m.text}`);

  const topic = briefTitle.replace(/\s+Project Brief$/i, "").trim() || "your project";

  return [
    `Hi there,`,
    ``,
    `Thank you for sharing the request for ${topic}. I have reviewed your notes and outlined the initial scope. Before finalizing the plan, timeline, and estimate, could you clarify a few key details?`,
    ``,
    ...bulletLines,
    ``,
    `Once you confirm these points, I can prepare an accurate milestone plan and proposal.`,
    ``,
    `Best regards,`,
  ].join("\n");
}

function detectProjectCategory(lower: string): ProjectCategory {
  if (/(\be-?commerce\b|online store|\bskus?\b|product catalog|shopping cart|\bcheckout\b|clothing brand|ई-?कॉमर्स)/i.test(lower)) {
    return "E-Commerce";
  }
  if (/(\bportfolio\b|photographer|photography showcase|personal showcase)/i.test(lower)) {
    return "Portfolio Website";
  }
  if (/(\bcollege\b|\buniversity\b|\bfest\b|event management|event portal|\bhackathon\b|\battendees\b)/i.test(lower)) {
    return /\bfest\b|event/i.test(lower) ? "Event Management System" : "College Project";
  }
  if (/(mobile app|mobile application|\bios\b|\bandroid\b|app like instagram|push notifications?|ऐप|एप्प|एप्लिकेशन)/i.test(lower)) {
    return "Mobile Application";
  }
  if (/(social media|marketing campaign|\breels\b|carousel posts?|influencer)/i.test(lower)) {
    return "Social Media Campaign";
  }
  if (/(\bdigital marketing\b|\bseo\b|\bgoogle ads\b|\bmeta ads\b|lead generation campaign)/i.test(lower)) {
    return "Digital Marketing";
  }
  if (/(ui\/?ux|wireframe|figma prototype|user interface design|user experience)/i.test(lower)) {
    return "UI/UX Design";
  }
  if (/(graphic design|\blogo\b|\bbranding\b|\bposter\b|\bbrochure\b|brand identity|डिज़ाइन|डिजाइन|लोगो)/i.test(lower)) {
    return "Graphic Design";
  }
  if (/(content creation|video editing|youtube script|copywriting|blog articles)/i.test(lower)) {
    return "Content Creation";
  }
  if (/(\bdesktop\b|\belectron\b|windows app|mac app|offline desktop)/i.test(lower)) {
    return "Desktop Software";
  }
  if (/(\bsaas\b|multi-tenant|subscription platform)/i.test(lower)) {
    return "SaaS Product";
  }
  if (/(\bai\b|llm|chatbot|machine learning|rag|gpt)/i.test(lower)) {
    return "AI Application";
  }
  if (/(automation|workflow|zapier|n8n|make\.com|webhook bot)/i.test(lower)) {
    return "Automation System";
  }
  if (/(\bcompany\s+website\b|website\s+redesign|\brevamp\b.*\bwebsite\b|\bredesign\b.*\bwebsite\b|\bhomepage\b.*case studies)/i.test(lower)) {
    return "Website";
  }
  if (/(\bcrm\b|\berp\b|customer management|inventory system|billing software|business software|coaching|\bbill(?:ing)?\b|\binvoice\b|बिलिंग|सॉफ्टवेयर)/i.test(lower)) {
    return "Business Software";
  }
  if (/(\bwebsite\b|\bweb\s*site\b|\bhomepage\b|\bredesign\b|\brevamp\b|landing page|वेबसाइट)/i.test(lower)) {
    return "Website";
  }
  if (/(online business|startup|freelance|vyapar|dukaan|दुकान|व्यापार|बिजनेस)/i.test(lower)) {
    return "Freelance Services";
  }
  if (/(softwar(?:e)?|system|platform|portal|tool|app)/i.test(lower)) {
    return "Custom Software Idea";
  }
  return "General / Uncategorized";
}

export function analyzeRequestWithDemoRules(
  requestText: string,
  validationClassification:
    | "valid_project_request"
    | "incomplete_valid_project_idea" = "valid_project_request"
): ProjectBrief {
  const original = requestText.trim();
  const lower = original.toLowerCase();
  const sentences = splitSentences(original);
  const category = detectProjectCategory(lower);
  const contradictions = detectContradictions(original);

  // Common clarity signals (never invent numbers!)
  const hasExplicitBudgetNumber = /(\$|₹|€|£|\b\d[\d,]*\s?(k|lakh|lakhs|crore|usd|inr|eur)\b)/i.test(lower);
  const hasConcreteTimeline = /(\b\d+\s?(to|-)?\s?\d*\s?(week|weeks|day|days|month|months)\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}\b)/i.test(lower);
  const hasAnyTimelineMention =
    hasConcreteTimeline || /(next month|holiday|q[1-4]|soon|launch|kick off)/i.test(lower);
  const hasAudience = /(\bbuyers\b|\bcustomers\b|\bprofessionals\b|\battendees\b|\bstudents\b|\benterprise\b|early users|\bleads\b|\bguests\b|\bclients\b|\bphotographers?\b)/i.test(lower);
  const hasExplicitPlatform =
    category === "E-Commerce"
      ? /(\bshopify\b|\bwoocommerce\b|\bmagento\b|\bbigcommerce\b|\bsquarespace\b|\bwebflow\b|\bnext\.?js\b)/i.test(lower)
      : /(\bios\b|\bandroid\b|\binstagram\b|\blinkedin\b|\bshopify\b|\bwoocommerce\b|\bwordpress\b|\bwebflow\b|\bdesktop\b|\bwindows\b|\bmac\b)/i.test(lower);
  const hasNamedIntegration = /(\bstripe\b|\bpaypal\b|\brazorpay\b|\bhubspot\b|\bsalesforce\b|\bmailchimp\b|\bklaviyo\b|\bzapier\b|\bupi\b)/i.test(lower);
  const needsIntegration =
    category === "E-Commerce" ||
    /(\bcrm\b|email tools|payment|checkout|integrat|push notification|pass confirmations|cloud connectivity|sync|fees payment)/i.test(lower);
  const hasExplicitDeliverables = /(5 screens|\breels\b|carousel posts?|countdown stories|18 events|gallery|contact form|case studies)/i.test(lower);
  const hasAssetsInfo = /(photos|brand colors|figma|logo|list of|studio photos|old copy|brand deck|review|approve)/i.test(lower);

  // Category-driven Title, Objective, Audience, and Summary
  let briefTitle = `${category} Project Brief`;
  let projectObjective = "Clarify core project scope and align on deliverable milestones.";
  const targetAudience = hasAudience
    ? "Referenced in request (confirm primary user persona and secondary roles)."
    : "Not specified — confirm primary end users or buyers.";
  let executiveSummary =
    sentences[0] ||
    "Initial project idea captured; further discovery is required to lock functional scope, timeline, and budget.";

  const requirements: RequirementItem[] = [];
  const unclear: string[] = [];
  const missing: string[] = [];
  const risks: ScopeRiskItem[] = [];
  const assumptions: AssumptionItem[] = [];
  const deliverables: DeliverableItem[] = [
    {
      id: makeId("del", 0),
      text: "Confirmed scope summary & milestone sign-off checklist",
      completed: false,
    },
  ];
  const questions: ClientQuestionItem[] = [];
  const dependencies: string[] = [];
  const constraints: string[] = [];
  const nextSteps: string[] = [];

  // Category-tailored extraction (no one-size-fits-all template!)
  if (category === "E-Commerce") {
    briefTitle = "E-Commerce Storefront Project Brief";
    projectObjective =
      "Launch an online store enabling product discovery, catalog browsing, and order conversion.";
    if (/(clothing|skincare)/i.test(lower)) {
      executiveSummary =
        "Client wants an online storefront tailored for their product brand with catalog browsing and shopping functionality.";
    }
    requirements.push(
      createRequirement(
        requirements.length,
        "Build an e-commerce storefront with product catalog browsing and individual product pages.",
        original,
        sentences,
        /(e-?commerce|online store|product catalog|product pages|clothing|skincare|skus)/i
      )
    );
    if (/(promo|discount|review|filter)/i.test(lower)) {
      requirements.push(
        createRequirement(
          requirements.length,
          "Support category filtering, product reviews, and promotional discount codes.",
          original,
          sentences,
          /(discount|promo|review|filter)/i
        )
      );
    }
    missing.push("Platform selection (e.g., Shopify, WooCommerce, or custom build).");
    missing.push("Payment gateway(s), checkout flow, tax calculation, and shipping rate rules.");
    missing.push("Product catalog size, variants/sizes, and inventory management workflow.");

    if (!/(stripe|paypal|razorpay|checkout|shipping|tax|payment)/i.test(lower)) {
      risks.push({
        id: makeId("risk", risks.length),
        title: "Checkout, payment, and shipping rules are unspecified",
        severity: "High",
        whyItMatters:
          "E-commerce complexity depends heavily on payment providers, shipping zones, tax rules, and order fulfillment flows.",
        sourceEvidence: findVerbatimQuote(original, sentences, /(e-?commerce|online store|catalog)/i),
      });
    }
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Cart, checkout, payment gateway & shipping automation",
      rationale:
        "Requesting an online store or catalog does not automatically specify payment gateway accounts, COD/UPI/card support, or shipping carrier integrations.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "Storefront UI (homepage, category catalog, product pages, cart & checkout)", completed: false },
      { id: makeId("del", deliverables.length), text: "Payment gateway, tax/shipping setup, and test order QA", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "Which e-commerce platform and payment gateway(s) should we use, and which shipping regions/tax rules apply?",
      priority: "High",
      reason: "Directly impacts architecture, transaction fees, and launch schedule.",
      status: "Pending",
      answerNotes: "",
    });
  } else if (category === "Portfolio Website") {
    briefTitle = "Portfolio Website Project Brief";
    projectObjective =
      "Create a focused portfolio website showcasing creative work and enabling prospective client inquiries.";
    executiveSummary =
      "Client needs a portfolio website highlighting their work, background, and direct contact inquiry flow.";
    requirements.push(
      createRequirement(
        requirements.length,
        "Design and build a portfolio website with curated project/media showcase pages and an inquiry/contact method.",
        original,
        sentences,
        /(portfolio|photographer|gallery|projects|contact)/i
      )
    );
    missing.push("Exact number of portfolio projects/galleries and media formats (high-res photos, video embeds).");
    missing.push("Domain name, hosting preference, and whether the client needs a CMS to upload new work.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "High-resolution media volume & CMS expectations undefined",
      severity: "Medium",
      whyItMatters:
        "Large uncompressed image galleries impact page speed and hosting costs; adding self-editable CMS collections adds setup effort.",
      sourceEvidence: findVerbatimQuote(original, sentences, /(portfolio|photographer|gallery)/i),
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Custom CMS admin panel & automated booking/invoicing",
      rationale:
        "A portfolio website does not automatically include a custom CMS dashboard, client proofing galleries, or paid booking calendars.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "Portfolio layout (Home, About/Bio, Curated Gallery/Projects, Contact form)", completed: false },
      { id: makeId("del", deliverables.length), text: "Image optimization, responsive QA, and custom domain deployment", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "How many projects or photo galleries should be included at launch, and do you need a CMS to update them yourself?",
      priority: "High",
      reason: "Determines whether a static build or CMS-backed architecture is needed.",
      status: "Pending",
      answerNotes: "",
    });
  } else if (category === "Mobile Application") {
    briefTitle = "Mobile Application Project Brief";
    projectObjective =
      "Design and ship a focused V1 mobile application aligned with target user workflows.";
    requirements.push(
      createRequirement(
        requirements.length,
        "Build a mobile application covering the core user journey described in the request.",
        original,
        sentences,
        /(mobile app|mobile application|\bios\b|\bandroid\b|app like|students|routine)/i
      )
    );
    missing.push("Target mobile OS scope (iOS, Android, or cross-platform React Native / Flutter).");
    missing.push("User authentication, roles/permissions, and backend API / database hosting.");
    missing.push("App Store and Google Play developer account ownership and release plan.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "Backend infrastructure, auth, and store compliance unconfirmed",
      severity: "High",
      whyItMatters:
        "Mobile apps often require user accounts, cloud storage, push services, and store review timelines that dramatically expand V1 effort.",
      sourceEvidence: findVerbatimQuote(original, sentences, /(mobile|app|ios|android|figma|instagram)/i),
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Backend APIs, user authentication, push notifications & admin panel",
      rationale:
        "Requesting a mobile app or UI concept does not confirm cloud backend sync, social feeds, moderation tools, or store submission management.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "User flows, screen wireframes, and V1 mobile UI", completed: false },
      { id: makeId("del", deliverables.length), text: "V1 mobile app build + beta testing distribution", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "Which platforms are required for V1 (iOS, Android, or both), and what user authentication/backend features are essential at launch?",
      priority: "High",
      reason: "Platform parity and backend complexity drive core engineering estimates.",
      status: "Pending",
      answerNotes: "",
    });
  } else if (category === "Event Management System" || category === "College Project") {
    briefTitle =
      category === "Event Management System"
        ? "Event Management Portal Project Brief"
        : "College Project Brief";
    projectObjective =
      "Provide a reliable digital portal for event discovery, participant registration, and schedule management.";
    requirements.push(
      createRequirement(
        requirements.length,
        "Build a central event/student portal supporting schedules, registrations, and organizer/coordinator updates.",
        original,
        sentences,
        /(event|fest|college|university|registrations|schedule|students)/i
      )
    );
    missing.push("Ticket pricing / payment verification rules and participant capacity limits.");
    missing.push("Coordinator permissions, check-in workflow, and approval sign-off.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "Registration capacity, payment verification & check-in tooling open",
      severity: "High",
      whyItMatters:
        "Unconfirmed paid passes or high concurrent registration spikes require clear validation and admin workflows before launch.",
      sourceEvidence: findVerbatimQuote(original, sentences, /(attendees|registrations|pricing|two weeks|college)/i),
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Paid ticketing gateway, QR check-in scanner & automated certificates",
      rationale:
        "Event listing and registration forms do not automatically include online payments, QR venue check-ins, or PDF certificates.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "Event schedule & individual/team registration portal", completed: false },
      { id: makeId("del", deliverables.length), text: "Coordinator update workflow & registration export", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "Are any registrations paid, and what organizer/coordinator permissions or venue check-in tools are needed?",
      priority: "High",
      reason: "Determines payment integration, security roles, and pre-event testing scope.",
      status: "Pending",
      answerNotes: "",
    });
  } else if (
    category === "Social Media Campaign" ||
    category === "Digital Marketing" ||
    category === "Content Creation"
  ) {
    briefTitle = `${category} Project Brief`;
    projectObjective =
      "Plan and execute targeted content and campaign deliverables tied to measurable audience engagement or conversion goals.";
    requirements.push(
      createRequirement(
        requirements.length,
        "Produce and schedule campaign content tailored to the requested channels and promotional offer.",
        original,
        sentences,
        /(campaign|social media|marketing|reels|carousel|instagram|linkedin|seo|content)/i
      )
    );
    missing.push("Paid ad media budget vs. organic creative production scope.");
    missing.push("Exact weekly posting cadence, revision limits, and measurable KPI targets.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "Creative production volume & ad spend boundaries unclear",
      severity: "Medium",
      whyItMatters:
        "Undefined deliverable counts, video shoot expectations, or paid media budgets lead to unbounded retainer creep.",
      sourceEvidence: findVerbatimQuote(original, sentences, /(reels|campaign|roi|influencer|marketing)/i),
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Paid media buying, influencer fees & daily community moderation",
      rationale:
        "Creative strategy and posts do not automatically include paid ad spend management, creator payouts, or 7-day inbox replies.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "Content calendar, messaging pillars & creative asset batch", completed: false },
      { id: makeId("del", deliverables.length), text: "Campaign performance summary against agreed KPIs", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "What monthly budget is allocated to content production vs. paid ads, and what concrete metric defines campaign success?",
      priority: "High",
      reason: "Aligns deliverable volume and KPI reporting before kickoff.",
      status: "Pending",
      answerNotes: "",
    });
  } else if (
    category === "Business Software" ||
    category === "SaaS Product" ||
    category === "AI Application" ||
    category === "Automation System" ||
    category === "Desktop Software"
  ) {
    briefTitle = `${category} Project Brief`;
    projectObjective =
      "Design and implement a reliable operational software workflow tailored to defined user roles and data requirements.";
    requirements.push(
      createRequirement(
        requirements.length,
        "Develop the requested business/automation software system covering core data entities and user workflows.",
        original,
        sentences,
        /(crm|erp|saas|software|system|management|automation|ai|bot|desktop|coaching|dashboard)/i
      )
    );
    missing.push("User roles/permissions, data import/export format, and hosting environment.");
    missing.push("Third-party APIs, authentication, and compliance/backup expectations.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "Role permissions, data model & integration scope unspecified",
      severity: "High",
      whyItMatters:
        "Operational software systems expand rapidly once multi-role access control, reporting exports, and legacy data migration are factored in.",
      sourceEvidence: findVerbatimQuote(original, sentences, /(crm|system|software|automation|saas|ai|management)/i),
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Role-based access control, audit logs, CSV/PDF reports & legacy data migration",
      rationale:
        "High-level system requests do not confirm multi-tenant permissions, automated reporting, or importing historical records.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push(
      { id: makeId("del", deliverables.length), text: "Data model, user role matrix & workflow architecture", completed: false },
      { id: makeId("del", deliverables.length), text: "Core application modules, QA testing & deployment handoff", completed: false }
    );
    questions.push({
      id: makeId("q", questions.length),
      question:
        "Who are the distinct user roles, what core records/workflows must V1 manage, and where should the system be hosted?",
      priority: "High",
      reason: "Defines data schema, security boundaries, and infrastructure costs.",
      status: "Pending",
      answerNotes: "",
    });
  } else {
    // Website / Graphic Design / UI-UX / Freelance Services / Custom Software / General
    briefTitle = `${category} Project Brief`;
    projectObjective =
      "Clarify core business goals, target audience, and concrete Phase 1 deliverables.";
    if (sentences[0]) {
      requirements.push(
        createRequirement(
          requirements.length,
          `Initial requested goal: ${sentences[0]}`,
          original,
          sentences,
          /.+/
        )
      );
    }
    missing.push("Exact scope boundaries, required pages/deliverables, and acceptance criteria.");
    missing.push("Preferred tools/platform, brand assets readiness, and sign-off owner.");
    risks.push({
      id: makeId("risk", risks.length),
      title: "High-level request leaves deliverables and scope boundaries open",
      severity: validationClassification === "incomplete_valid_project_idea" ? "High" : "Medium",
      whyItMatters:
        "Broad requests without enumerated deliverables or constraints carry high risk of expectation mismatch.",
      sourceEvidence: sentences[0] && original.includes(sentences[0]) ? sentences[0] : null,
    });
    assumptions.push({
      id: makeId("asm", assumptions.length),
      feature: "Copywriting, brand asset creation & post-launch maintenance",
      rationale:
        "Initial website or service inquiries do not automatically include content writing, photography, SEO setup, or ongoing support.",
      statusLabel: "Not specified — confirm before including",
    });
    deliverables.push({
      id: makeId("del", deliverables.length),
      text: "Agreed Phase 1 deliverable list & visual/functional sign-off",
      completed: false,
    });
    questions.push({
      id: makeId("q", questions.length),
      question:
        "What are the must-have pages, features, or deliverables for Phase 1, and who is the primary target audience?",
      priority: "High",
      reason: "Establishes concrete scope boundaries before quoting.",
      status: "Pending",
      answerNotes: "",
    });
  }

  // Contradiction handling (Phase 3 requirement)
  for (const contra of contradictions) {
    risks.unshift({
      id: makeId("risk", risks.length),
      title: "Conflicting technical requirements in client request",
      severity: "High",
      whyItMatters: contra,
      sourceEvidence: findVerbatimQuote(original, sentences, /(offline|without internet|cloud|connectivity)/i),
    });
    questions.unshift({
      id: makeId("q", questions.length),
      question:
        "Your request mentions both offline operation and continuous cloud connectivity—which behavior is required, or do you need an offline-first cache with periodic sync?",
      priority: "High",
      reason: "Offline-first vs. continuous cloud architecture cannot both be absolute requirements simultaneously.",
      status: "Pending",
      answerNotes: "",
    });
  }

  // Shared honest gap checks
  if (/(clean|premium|modern|trustworthy|approachable|lightweight|calm|engaging|strong roi|vibe|best)/i.test(lower)) {
    unclear.push(
      "Subjective quality adjectives (e.g., \"modern\", \"premium\", \"clean\", \"strong ROI\") lack measurable benchmarks or reference examples."
    );
  }
  if (/(around|a few|some|maybe|flexible|lean|ideas|rough|phased|depending|etc)/i.test(lower)) {
    unclear.push(
      "Open-ended scope terms (e.g., \"a few\", \"maybe\", \"flexible\", \"rough\") leave exact deliverable counts undefined."
    );
  }
  if (!hasConcreteTimeline && hasAnyTimelineMention) {
    unclear.push(
      "Timeline references a broad window (e.g., \"next month\", \"holiday season\", \"Q3\") rather than a hard calendar deadline."
    );
  }
  if (unclear.length === 0) {
    unclear.push(
      "Exact acceptance criteria, edge-case behaviors, and revision limits are not specified in the request."
    );
  }

  if (!hasExplicitBudgetNumber) {
    missing.push("Approved budget range and Phase 1 vs. Phase 2 prioritization.");
    questions.push({
      id: makeId("q", questions.length),
      question:
        "What target budget range is allocated for Phase 1 so we can recommend the right technical approach?",
      priority: "High",
      reason: "Avoids mismatching custom engineering against lean or fixed budgets.",
      status: "Pending",
      answerNotes: "",
    });
  }

  if (!hasConcreteTimeline) {
    questions.push({
      id: makeId("q", questions.length),
      question:
        "What is the exact target launch date, and which items are mandatory for Day 1 vs. Phase 2?",
      priority: "Medium",
      reason: "Turns broad launch windows into concrete milestone and review dates.",
      status: "Pending",
      answerNotes: "",
    });
  }

  questions.push({
    id: makeId("q", questions.length),
    question:
      "Can you share 2–3 reference examples you admire and confirm who provides final asset delivery and milestone sign-off?",
    priority: "Low",
    reason: "Aligns visual/functional expectations early and prevents feedback bottlenecks.",
    status: "Pending",
    answerNotes: "",
  });

  const priorityRank: Record<SeverityLevel, number> = { High: 0, Medium: 1, Low: 2 };
  questions.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  // Dependencies, constraints & next steps
  if (needsIntegration) {
    dependencies.push(
      hasNamedIntegration
        ? "API credentials / sandbox access for named third-party services."
        : "Client confirmation and account access for payment, CRM, or third-party integrations."
    );
  }
  dependencies.push(
    hasAssetsInfo
      ? "Timely delivery of finalized client brand assets, copy, and weekly stakeholder reviews."
      : "Client-supplied brand assets, copy/content, and domain/hosting credentials."
  );

  if (hasConcreteTimeline) {
    constraints.push("Schedule constraint noted in the request; milestone cutoffs should be locked early.");
  }
  if (hasExplicitBudgetNumber) {
    constraints.push("Explicit budget figure noted in request.");
  } else {
    constraints.push("Budget constraint: Not specified.");
  }
  if (contradictions.length > 0) {
    constraints.push("Conflicting connectivity/constraint statements require resolution before architecture lock.");
  }

  nextSteps.push("Send the High-priority client questions to resolve open technical and commercial gaps.");
  nextSteps.push("Confirm items in the Assumptions & Project Readiness Checklist before issuing a fixed quote.");
  nextSteps.push("Save this brief to My Projects and generate a client-ready proposal once scope is signed off.");

  // Evidence extraction (strictly verbatim & meaningful — excludes greetings, closings, filler)
  const evidenceCandidates: Array<{ label: string; regex: RegExp }> = [
    {
      label: "Core requirement",
      regex: /(store|mobile app|mobile application|event portal|campaign|revamp|redesign|portfolio|website|build|launch|develop)/i,
    },
    {
      label: "Functional scope",
      regex: /(catalog|screens|registrations|reels|carousel|homepage|pages|booking|quote|crm|checkout|gallery|login|payment)/i,
    },
    {
      label: "Timeline & budget",
      regex: /(week|weeks|next month|holiday|q[1-4]|budget|flexible|two weeks|deadline)/i,
    },
    {
      label: "Assets & constraints",
      regex: /(photos|figma|logo|events|copy|brand|approve|review|offline|cloud|attendees|users|skus)/i,
    },
  ];

  const evidence: EvidenceItem[] = [];
  const seen = new Set<string>();
  for (const candidate of evidenceCandidates) {
    const quote = findVerbatimQuote(original, sentences, candidate.regex);
    if (quote && !seen.has(quote)) {
      seen.add(quote);
      evidence.push({
        id: makeId("evi", evidence.length),
        label: candidate.label,
        quote,
        verified: true,
      });
    }
  }
  if (evidence.length === 0) {
    for (const sentence of sentences.slice(0, 4)) {
      if (isMeaningfulEvidenceQuote(original, sentence) && !seen.has(sentence)) {
        seen.add(sentence);
        evidence.push({
          id: makeId("evi", evidence.length),
          label: "Requirement evidence",
          quote: sentence,
          verified: true,
        });
      }
    }
  }

  // Project Readiness Checklist (honest: NEVER mark complete unless verifiably supported!)
  const readinessChecklist: ReadinessChecklistItem[] = [
    {
      key: "objective",
      label: "Project objective",
      completed: requirements.some((r) => r.evidenceStatus === "verified"),
      confirmedBy: requirements.some((r) => r.evidenceStatus === "verified")
        ? "request"
        : "pending",
      evidenceNote:
        requirements[0]?.sourceQuote
          ? `Supported by request: "${requirements[0].sourceQuote.slice(0, 85)}${requirements[0].sourceQuote.length > 85 ? "..." : ""}"`
          : "Primary objective requires clearer confirmation.",
    },
    {
      key: "audience",
      label: "Target audience",
      completed: hasAudience,
      confirmedBy: hasAudience ? "request" : "pending",
      evidenceNote: hasAudience
        ? "Target user or audience group is referenced."
        : "Not specified — confirm target user persona.",
    },
    {
      key: "features",
      label: "Required features",
      completed:
        requirements.some((r) => r.evidenceStatus === "verified") &&
        original.length >= 90,
      confirmedBy:
        requirements.some((r) => r.evidenceStatus === "verified") &&
        original.length >= 90
          ? "request"
          : "pending",
      evidenceNote:
        original.length >= 90
          ? "Initial features are described, though edge cases remain open."
          : "Only a high-level idea was given; specific features need breakdown.",
    },
    {
      key: "deliverables",
      label: "Deliverables",
      completed: hasExplicitDeliverables,
      confirmedBy: hasExplicitDeliverables ? "request" : "pending",
      evidenceNote: hasExplicitDeliverables
        ? "Concrete deliverable items are mentioned."
        : "Not specified — exact deliverables and formats must be agreed.",
    },
    {
      key: "timeline",
      label: "Timeline",
      completed: hasConcreteTimeline,
      confirmedBy: hasConcreteTimeline ? "request" : "pending",
      evidenceNote: hasConcreteTimeline
        ? "A concrete duration or deadline window is stated."
        : "Not specified — no fixed target launch date provided.",
    },
    {
      key: "budget",
      label: "Budget",
      completed: hasExplicitBudgetNumber,
      confirmedBy: hasExplicitBudgetNumber ? "request" : "pending",
      evidenceNote: hasExplicitBudgetNumber
        ? "Numeric budget range is stated."
        : "Not specified — no approved budget range provided.",
    },
    {
      key: "platform",
      label: "Platform",
      completed: hasExplicitPlatform,
      confirmedBy: hasExplicitPlatform ? "request" : "pending",
      evidenceNote: hasExplicitPlatform
        ? "Target platform or channel is explicitly named."
        : "Not specified — platform, CMS, or hosting choice is open.",
    },
    {
      key: "integrations",
      label: "Integrations",
      completed: !needsIntegration || hasNamedIntegration,
      confirmedBy: !needsIntegration || hasNamedIntegration ? "request" : "pending",
      evidenceNote: !needsIntegration
        ? "No external third-party integrations requested."
        : hasNamedIntegration
          ? "Specific integration service is named."
          : "Integrations are needed but specific providers are not specified.",
    },
  ];

  const priorityActions: PriorityActionItem[] = [
    {
      id: makeId("act", 0),
      title: risks[0]?.title || "Clarify core scope boundaries",
      priority: risks[0]?.severity || "High",
      whyItMatters:
        risks[0]?.whyItMatters ||
        "Resolving primary ambiguities prevents misaligned expectations.",
      suggestedAction:
        questions[0]?.question ||
        "Confirm primary Phase 1 requirements before estimating.",
    },
    {
      id: makeId("act", 1),
      title: hasExplicitBudgetNumber
        ? "Confirm technical & platform choices"
        : "Align on Phase 1 budget range",
      priority: hasExplicitBudgetNumber ? "Medium" : "High",
      whyItMatters: hasExplicitBudgetNumber
        ? missing[0] || "Technical implementation choices shape build effort."
        : "Without a budget band, proposals risk over- or under-scoping the architecture.",
      suggestedAction: hasExplicitBudgetNumber
        ? questions[1]?.question || "Confirm preferred platform and integrations."
        : "Ask for a target budget range or propose 2 tiered options.",
    },
    {
      id: makeId("act", 2),
      title: hasConcreteTimeline
        ? "Confirm asset readiness & review owner"
        : "Confirm target launch date & milestone schedule",
      priority: hasConcreteTimeline ? "Medium" : "High",
      whyItMatters: hasConcreteTimeline
        ? "Client asset delays are a common critical-path blocker."
        : "Vague timing prevents realistic sprint scheduling.",
      suggestedAction:
        questions[2]?.question ||
        "Confirm launch deadline, content readiness, and weekly approver.",
    },
  ];

  const unclearItems: BriefItem[] = unclear.map((text, idx) => ({
    id: makeId("unc", idx),
    text,
  }));
  const missingItems: BriefItem[] = missing.map((text, idx) => ({
    id: makeId("mis", idx),
    text,
  }));

  const completeness = computeCompletenessAssessment(
    readinessChecklist,
    unclearItems.length,
    missingItems.length,
    risks
  );

  return {
    id: `demo-brief-${Date.now()}`,
    briefTitle,
    executiveSummary,
    projectObjective,
    targetAudience,
    projectCategory: category,
    validationClassification,
    contradictionsDetected: contradictions.map((text, idx) => ({
      id: makeId("contra", idx),
      text,
    })),
    sourceMode: "demo-preview",
    sourceNote: "Rule-based heuristic preview generated without a live AI model call.",
    analysisProvider: {
      mode: "demo",
      providerName: "Rule-Based Preview",
      note: "Structured heuristic extraction (non-AI)",
    },
    generatedAt: new Date().toISOString(),
    originalRequestText: original,
    completeness,
    priorityActions,
    readinessChecklist,
    confirmedRequirements: requirements,
    unclearInformation: unclearItems,
    missingDecisions: missingItems,
    scopeRisks: risks,
    assumptionsToConfirm: assumptions,
    deliverablesChecklist: deliverables,
    questionsForClient: questions,
    dependencies: dependencies.map((text, idx) => ({
      id: makeId("dep", idx),
      text,
    })),
    projectConstraints: constraints.map((text, idx) => ({
      id: makeId("con", idx),
      text,
    })),
    recommendedNextSteps: nextSteps.map((text, idx) => ({
      id: makeId("step", idx),
      text,
    })),
    originalRequestEvidence: evidence,
    clientMessageDraft: buildClientMessageDraft(
      briefTitle,
      questions,
      missingItems
    ),
  };
}

export const demoBriefGenerator: BriefGenerator = {
  async generate({ requestText }: GenerateBriefInput, signal?: AbortSignal): Promise<ProjectBrief> {
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("Brief generation was cancelled.", "AbortError"));
        return;
      }

      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, DEMO_LATENCY_MS);

      function onAbort() {
        clearTimeout(timer);
        reject(new DOMException("Brief generation was cancelled.", "AbortError"));
      }

      signal?.addEventListener("abort", onAbort, { once: true });
    });

    return analyzeRequestWithDemoRules(requestText);
  },
};
