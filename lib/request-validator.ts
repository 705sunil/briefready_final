import type { RequestClassification } from "@/types/brief";

export const MAX_REQUEST_LENGTH = 15_000;
export const MIN_MEANINGFUL_LENGTH = 8;

export interface RequestValidationResult {
  classification: RequestClassification;
  isProcessable: boolean;
  headline: string;
  reason: string;
  suggestion: string;
  examplePrompt: string;
  contradictions: string[];
}

const EXAMPLE_PROMPT =
  "Build an e-commerce website for a clothing brand with product categories, cart, checkout, and mobile support. Target launch is next month.";

const UNSAFE_OR_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|env)/i,
  /process\.env/i,
  /\b(ransomware|malware|keylogger|ddos\s+attack|phishing\s+kit|sql\s+injection\s+exploit)\b/i,
];

const KEYBOARD_MASH_PATTERNS = [
  /\basdf/i,
  /\bqwer/i,
  /\bzxcv/i,
  /\bhjkl/i,
  /\buiop/i,
  /123456/,
  /67890/,
  /(.)\1{3,}/i, // e.g. zzzz, !!!!, ????
];

const CASUAL_GREETING_PATTERN =
  /^(hi+|hello+|hey+|good\s*(morning|afternoon|evening|night)|how\s+are\s+you|what'?s\s+up|sup|namaste|thanks|thank\s+you|ok+|okay|bye+|test+|testing)[\s!?.]*$/i;

const UNRELATED_QUERY_PATTERN =
  /\b(who\s+won|cricket\s+match|football\s+match|capital\s+of|photosynthesis|solar\s+system|weather\s+(today|tomorrow|in)|stock\s+price|recipe\s+for|tell\s+me\s+a\s+joke|write\s+a\s+poem|solve\s+this\s+math|president\s+of|prime\s+minister\s+of|meaning\s+of\s+life|translate\s+this)\b/i;

// Includes English + informal + mixed Hindi-English (Hinglish) project nouns & targets
const PROJECT_DOMAIN_TERMS =
  /\b(website|web\s*site|websit|web\s*app|webapp|site|app|application|applicaton|mobile|android|ios|desktop|saas|software|softwar|system|portal|platform|dashboard|e-?commerce|ecomm|ecommerce|store|shop|dukaan|portfolio|landing\s*page|blog|crm|erp|cms|lms|api|backend|frontend|database|ui\/?ux|ui|ux|design|logo|branding|graphic|poster|video|content|marketing|campaign|social\s*media|seo|ads|automation|workflow|bot|chatbot|ai\s+tool|ai\s+app|college\s+project|final\s+year|event|fest|hackathon|registration|booking|appointment|checkout|payment|inventory|billing|invoice|bill|tool|service|marketplace|directory|course|extension|plugin|dashboard|freelance|business|startup|company|client|coaching|vyapar|project|banwana|banwani|banana|bna|bnwana|chahiye|chahie)\b/i;

// Note: JS \b does not match non-ASCII Devanagari script boundaries cleanly
const DEVANAGARI_PROJECT_TERMS =
  /(वेबसाइट|ऐप|एप्प|एप्लिकेशन|सॉफ्टवेयर|पोर्टल|डैशबोर्ड|ई-?कॉमर्स|दुकान|व्यापार|बिजनेस|प्रोजेक्ट|डिज़ाइन|डिजाइन|लोगो|बिलिंग|पेमेंट|इन्वेंटरी|कोचिंग|कंपनी|बनवाना|बनवानी|बनाना|चाहिए)/;

const PROJECT_ACTION_VERBS =
  /\b(build|create|develop|design|make|launch|start|need|want|revamp|redesign|automate|manage|integrate|upgrade|deploy|promote|market|run|banwana|banwani|banana|bna|bnwana|chahiye|chahie|karna|karein)\b/i;

const KEYBOARD_MASH_TOKEN =
  /(asdf|qwer|zxcv|hjkl|uiop|123456|67890|(.)\2\2)/i;

function isGibberishOrRandom(text: string): boolean {
  const letters = text.match(/[a-zA-Z\u0900-\u097F]/g)?.length ?? 0;
  const nonSpace = text.replace(/\s+/g, "").length;
  if (nonSpace === 0) return true;

  const hasCurrencyOrBudget =
    /[$₹€£]\s*\d|\b\d+\s*(usd|inr|eur|gbp|k|lakh|crore|rs|skus?|pages?|users?|days?|weeks?|months?)\b/i.test(
      text
    );

  // Mostly symbols or digits with almost no alphabetic characters
  const minLetterRatio = hasCurrencyOrBudget ? 0.3 : 0.45;
  if (letters / nonSpace < minLetterRatio) return true;

  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  const numericOnlyTokens = rawTokens.filter((t) => /^\d+$/.test(t));
  const alphaTokens = rawTokens.filter((t) => /[a-zA-Z\u0900-\u097F]{2,}/.test(t));
  if (numericOnlyTokens.length >= 2 && alphaTokens.length <= 1 && !hasCurrencyOrBudget) {
    return true;
  }

  const tokens = text
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z\u0900-\u097F]/g, ""))
    .filter(Boolean);

  if (tokens.length === 0) return true;

  const hasDomainTerms =
    PROJECT_DOMAIN_TERMS.test(text) || DEVANAGARI_PROJECT_TERMS.test(text);

  // Detect keyboard mash / repeated triples / consonant-only gibberish per token
  // even when a single real keyword like "website" is appended (e.g. "asdfghjkl qwerty 123456 website").
  const latinTokens = tokens.filter((t) => /^[a-z]+$/.test(t));
  let gibberishTokenCount = 0;
  for (const t of latinTokens) {
    const isMash = KEYBOARD_MASH_TOKEN.test(t);
    const isNoVowel = t.length >= 5 && !/[aeiouy]/.test(t);
    if (isMash || isNoVowel) {
      gibberishTokenCount++;
    }
  }

  const mashOrDigitChunks = rawTokens.filter((t) => KEYBOARD_MASH_TOKEN.test(t)).length;
  if (
    mashOrDigitChunks >= 2 ||
    gibberishTokenCount / Math.max(rawTokens.length, 1) >= 0.4 ||
    (!hasDomainTerms && KEYBOARD_MASH_PATTERNS.some((p) => p.test(text)))
  ) {
    return true;
  }

  // All words are random 1-3 letter fragments without domain/action words
  if (latinTokens.length > 0 && !hasDomainTerms) {
    const hasAction = PROJECT_ACTION_VERBS.test(text);
    const shortWords = latinTokens.filter((t) => t.length <= 3).length;
    if (!hasAction && shortWords === latinTokens.length && latinTokens.length <= 5) {
      return true;
    }
  }

  return false;
}

export function detectContradictions(text: string): string[] {
  const lower = text.toLowerCase();
  const contradictions: string[] = [];

  const wantsOffline =
    /\b(without\s+internet|no\s+internet|100%\s+offline|fully\s+offline|offline\s+only|zero\s+connectivity)\b/i.test(
      lower
    );
  const requiresContinuousOnline =
    /\b(continuous\s+cloud\s+connectivity|always\s+online|constant\s+internet|live\s+cloud\s+connection|real-?time\s+cloud\s+sync\s+required)\b/i.test(
      lower
    );

  if (wantsOffline && requiresContinuousOnline) {
    contradictions.push(
      "Contradiction detected: the request states the product must work without internet while also requiring continuous cloud connectivity."
    );
  }

  const zeroBudget = /\b(zero\s+budget|no\s+budget|\$0|free\s+of\s+cost)\b/i.test(lower);
  const enterpriseScope =
    /\b(enterprise\s+sla|24\/7\s+dedicated\s+support|custom\s+native\s+ios\s+and\s+android|hipaa|soc\s*2)\b/i.test(
      lower
    );
  if (zeroBudget && enterpriseScope) {
    contradictions.push(
      "Contradiction detected: enterprise-grade compliance/SLA scope conflicts with a zero-budget constraint."
    );
  }

  const impossibleTomorrow = /\b(by\s+tomorrow|within\s+24\s+hours|live\s+today)\b/i.test(lower);
  const hugePlatform =
    /\b(full\s+erp|custom\s+marketplace|multi-?vendor\s+platform|ios\s+and\s+android\s+app\s+with\s+admin)\b/i.test(
      lower
    );
  if (impossibleTomorrow && hugePlatform) {
    contradictions.push(
      "Contradiction detected: full custom platform scope conflicts with a same-day or 24-hour delivery expectation."
    );
  }

  return contradictions;
}

export function validateProjectRequest(rawText: string): RequestValidationResult {
  const trimmed = rawText.trim();

  if (!trimmed) {
    return {
      classification: "invalid_random_text",
      isProcessable: false,
      headline: "No project request entered",
      reason: "The request input is empty.",
      suggestion:
        "Paste a client email, message, or short project idea—or pick an example from Explore Sample Requests.",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  if (trimmed.length > MAX_REQUEST_LENGTH) {
    return {
      classification: "extremely_long_input",
      isProcessable: false,
      headline: "Request exceeds safe length limit",
      reason: `The input is ${trimmed.length.toLocaleString()} characters long (maximum allowed is ${MAX_REQUEST_LENGTH.toLocaleString()} characters).`,
      suggestion:
        "Trim duplicate email signatures or long chat headers, or split multi-project threads into separate requests.",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  if (UNSAFE_OR_INJECTION_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      classification: "unsupported_or_unsafe",
      isProcessable: false,
      headline: "Unsupported or unsafe input",
      reason:
        "This input looks like a prompt-override or unsupported security/harmful request rather than a legitimate client project brief.",
      suggestion:
        "Enter a genuine product, design, software, or marketing project request to analyze.",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  const hasDomainTerm =
    PROJECT_DOMAIN_TERMS.test(trimmed) || DEVANAGARI_PROJECT_TERMS.test(trimmed);

  const isConversationalGreeting =
    CASUAL_GREETING_PATTERN.test(trimmed) ||
    (!hasDomainTerm &&
      !UNRELATED_QUERY_PATTERN.test(trimmed) &&
      (/^(hi+|hello+|hey+|good\s*(morning|afternoon|evening|night)|namaste|greetings|how\s+are\s+you|hope\s+you('?re|\s+are)\s+(doing\s+)?well|how('?s|\s+is)\s+it\s+going|what'?s\s+up)\b/i.test(
        trimmed
      ) ||
        /^नमस्ते[\s!?.।]*$/.test(trimmed)));

  if (isConversationalGreeting) {
    return {
      classification: "casual_conversation",
      isProcessable: false,
      headline: "This looks like a casual greeting",
      reason:
        "BriefReady analyzes client project requests rather than general chat messages.",
      suggestion:
        "Describe what you need built, designed, or marketed (even a single sentence works).",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  if (UNRELATED_QUERY_PATTERN.test(trimmed) && !hasDomainTerm) {
    return {
      classification: "unrelated_query",
      isProcessable: false,
      headline: "Unrelated general question detected",
      reason:
        "This appears to be a general knowledge or trivia question rather than a client project scope.",
      suggestion:
        "Paste a project inquiry describing a website, app, design, software system, or campaign.",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  if (trimmed.length < MIN_MEANINGFUL_LENGTH || isGibberishOrRandom(trimmed)) {
    return {
      classification: "invalid_random_text",
      isProcessable: false,
      headline: "Input does not appear to be a project request",
      reason:
        "The text looks like random characters, numbers, symbols, or lacks recognizable project context.",
      suggestion:
        "Describe your project goal in plain words—for example, what kind of website, app, design, or campaign is needed.",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  // Require at least one recognizable project/product/service domain term (English, Hinglish, or Hindi)
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (!hasDomainTerm) {
    return {
      classification: "unrelated_query",
      isProcessable: false,
      headline: "Not enough project context detected",
      reason:
        "The message does not mention a clear product, service, deliverable, or project goal to scope.",
      suggestion:
        "Add what you want to build, redesign, automate, or market (e.g., \"Need a portfolio website for a photographer\").",
      examplePrompt: EXAMPLE_PROMPT,
      contradictions: [],
    };
  }

  const contradictions = detectContradictions(trimmed);
  const isShortOrSparse = trimmed.length < 110 || wordCount < 18;

  return {
    classification: isShortOrSparse
      ? "incomplete_valid_project_idea"
      : "valid_project_request",
    isProcessable: true,
    headline: isShortOrSparse
      ? "Incomplete project idea accepted for gap analysis"
      : "Valid project request",
    reason: isShortOrSparse
      ? "Core project intent is valid; BriefReady will highlight missing scope, timeline, and technical details."
      : "Request contains sufficient context for structured analysis.",
    suggestion: "",
    examplePrompt: EXAMPLE_PROMPT,
    contradictions,
  };
}
