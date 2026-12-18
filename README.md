# BriefReady

BriefReady converts unstructured client requests into structured, evidence-verified project briefs, scope change comparisons, freelancer estimates & proposals, and client sign-off workflows.

## Key Features

- **Request Validation & Contradiction Detection**: Classifies inputs before analysis (`valid_project_request`, `incomplete_valid_project_idea`, `invalid_random_text`, `casual_conversation`, `unrelated_query`, `unsupported_or_unsafe`, `extremely_long_input`), rejects gibberish/greetings/non-project text across English, Hinglish, and Devanagari Hindi, and flags contradictory constraints.
- **Server-Side AI Integration + Honest Rule-Based Preview**:
  - Supports **OpenAI** (`OPENAI_API_KEY`) or **Google Gemini** (`GEMINI_API_KEY`) via server-side API routes (`/api/analyze`, `/api/scope-diff`, `/api/meeting-notes`, `/api/estimate-proposal`) with **Zod** schema validation, rate limiting, caller abort propagation, and strict verbatim quote verification.
  - When no AI API key is configured, runs deterministic **Rule-Based Preview (Non-AI)** heuristics across 18+ categories and labels every result badge accordingly. Failed AI calls never silently fall back to fake AI results.
- **Interactive Brief Dashboard**:
  - Indicative Completeness Meter with click-to-inspect breakdown modal, Priority Action Center, 8-item Project Readiness Checklist, Confirmed Requirements with verbatim evidence, Unclear Information, Missing Decisions, Scope Risk Radar, Assumption Detector, Dependencies, Project Constraints, Deliverables Checklist, Client Question Tracker (`Pending` / `Sent` / `Answered` / `Resolved`), and Client Communication Assistant.
- **Intelligent Scope Change Detection (`My Projects`)**:
  - Compares Original Client Request or Approved Brief Scope against revised requests, detects quantity/price/budget/deadline shifts side-by-side with source quote verification, separates factual diffs from indicative impact, and exports Markdown & PDF comparisons.
- **Estimation & Proposal Generator (`My Projects`)**:
  - Converts confirmed requirements into task breakdowns, hours/days estimates, task-wise timelines with critical paths, currency-aware rate calculators (`INR`, `USD`, `EUR`, `GBP`) with separate optional contingency, and 12-section editable proposals with Proposal PDF export.
- **Client Collaboration & Approval Workflow (`/review/[token]` & `My Projects`)**:
  - Supports `Draft`, `Shared`, `Under Review`, `Changes Requested`, `Approved`, and `Revoked` statuses, client feedback review (`Accept` / `Reject`), preserved approved snapshots, fresh-approval enforcement when approved scope changes, and duplicate-approval prevention (`409`).
  - External multi-user share links store only 256-bit SHA-256 token digests server-side in Supabase with expiration and revocation. When persistent share storage is not configured, the server fails closed (`503 SHARE_STORAGE_UNAVAILABLE`) instead of creating fake browser-only share links.
- **Multi-Page PDF Exports**:
  - Built with `jsPDF` + `jspdf-autotable` and bundled `DejaVuSans` fonts for Unicode and Indian Rupee (`₹`) support across Project Briefs, Scope Comparisons, and Client Proposals.

## Setup Instructions

```bash
cd briefready
npm install
cp .env.example .env.local
```

1. *(Optional)* Add `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env.local` to enable live AI analysis.
2. *(Optional, required for external Client Review Links)* Apply [supabase/schema.sql](supabase/schema.sql) in your Supabase SQL Editor and configure server-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
3. Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Create production build
- `npm run start` — Serve production build
- `npm run lint` — Run ESLint
- `npm test` — Run automated test suite (`tests/briefready.test.ts`)

## Known Security & Operational Limitations

- **Local Workspace Storage Without User Auth**: Without user authentication, public project CRUD endpoints (`/api/projects`, `/api/projects/[id]`) stay disabled (`403 CLOUD_CRUD_DISABLED`) so service-role database access is never exposed publicly. Saved projects and active drafts persist locally in browser `localStorage`.
- **External Client Sharing Requires Persistent DB Env**: Creating `/review/[token]` links requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` with [supabase/schema.sql](supabase/schema.sql) applied; otherwise `/api/shares` and `/api/review/[token]` return `503 SHARE_STORAGE_UNAVAILABLE`.
- **In-Memory Rate Limiting**: `/api/*` rate limiting uses per-instance memory (`lib/rate-limit.ts`). Use Redis/Upstash for multi-instance serverless rate enforcement.
- **Indicative Metrics Only**: Completeness scores, effort ranges, timelines, and cost ranges are indicative scoping aids, not guaranteed quotes.
