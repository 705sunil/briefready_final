"use client";

import type { FormEvent, KeyboardEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { BriefValidationError } from "@/lib/brief-generator";
import { MAX_REQUEST_LENGTH } from "@/lib/request-validator";
import type { SampleCategoryId } from "@/lib/sample-requests";
import { SampleRequestsDropdown } from "@/components/SampleRequestsDropdown";

interface RequestInputPanelProps {
  requestText: string;
  selectedSampleId: SampleCategoryId | null;
  loadedSampleNotice: string | null;
  onChangeRequestText: (value: string) => void;
  onSelectSample: (id: SampleCategoryId, title: string, text: string) => void;
  onUseValidationExample: (example: string) => void;
  onClear: () => void;
  onGenerate: () => void;
  isLoading: boolean;
  validationError: BriefValidationError | null;
}

export function RequestInputPanel({
  requestText,
  selectedSampleId,
  loadedSampleNotice,
  onChangeRequestText,
  onSelectSample,
  onUseValidationExample,
  onClear,
  onGenerate,
  isLoading,
  validationError,
}: RequestInputPanelProps) {
  const rawCharCount = requestText.length;
  const wordCount = requestText.trim() ? requestText.trim().split(/\s+/).length : 0;
  const isOverLimit = rawCharCount > MAX_REQUEST_LENGTH;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isLoading) {
      onGenerate();
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !isLoading) {
      e.preventDefault();
      onGenerate();
    }
  }

  return (
    <section
      id="request-input"
      aria-labelledby="request-input-heading"
      className="scroll-mt-20 rounded-2xl bg-gradient-to-br from-teal-500/25 via-sky-500/20 to-violet-500/25 p-[1.5px] shadow-lg shadow-slate-200/70 dark:from-teal-500/30 dark:via-sky-500/25 dark:to-violet-500/30 dark:shadow-black/40"
    >
      <div className="rounded-[15px] bg-white dark:bg-[#111a2e]">
        <form onSubmit={handleSubmit}>
          <div className="flex flex-col gap-3.5 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-sky-50 text-teal-700 ring-1 ring-teal-200/60 dark:from-teal-950/70 dark:to-sky-950/70 dark:text-teal-300 dark:ring-teal-800/60">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <label
                  id="request-input-heading"
                  htmlFor="client-request-textarea"
                  className="block text-sm font-semibold text-[#0b1f3a] dark:text-white"
                >
                  Client Project Request
                </label>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Paste client emails, WhatsApp messages, Slack threads, or project descriptions.
                </p>
              </div>
            </div>

            <SampleRequestsDropdown
              selectedSampleId={selectedSampleId}
              disabled={isLoading}
              onSelectSample={onSelectSample}
            />
          </div>

          <div className="p-5 sm:p-6">
            {loadedSampleNotice && (
              <div
                role="status"
                className="animate-fade-up mb-3 flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2 text-xs font-medium text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden="true" />
                  {loadedSampleNotice}
                </span>
                <span className="hidden text-[11px] text-teal-700 dark:text-teal-300 sm:inline">
                  Edit freely, then click Generate Brief
                </span>
              </div>
            )}

            <div className="relative">
              <textarea
                id="client-request-textarea"
                value={requestText}
                onChange={(e) => onChangeRequestText(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                rows={8}
                placeholder="Paste a client email, WhatsApp message, Slack thread, or project idea...

Example: &quot;Build an e-commerce website for a clothing brand with product categories, cart, checkout, and mobile support.&quot;"
                aria-invalid={Boolean(validationError) || isOverLimit}
                aria-describedby={validationError ? "request-validation-error" : "request-helper-note"}
                className={`w-full rounded-xl border bg-slate-50/70 px-4 py-3.5 text-sm leading-relaxed text-[#0b1f3a] placeholder:text-slate-400 transition-all duration-150 focus:bg-white focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:opacity-70 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 ${
                  validationError || isOverLimit
                    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/10 dark:border-rose-700"
                    : "border-slate-200/90 focus:border-teal-600 focus:ring-teal-500/10 dark:border-slate-700/80 dark:focus:border-teal-500"
                }`}
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span id="request-helper-note">
                  Paste emails, WhatsApp messages, or rough notes · Press Ctrl/Cmd + Enter to generate
                </span>

                <span
                  className={`rounded-md border px-2.5 py-0.5 font-medium ${
                    isOverLimit
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                      : "border-slate-200/80 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                  }`}
                >
                  {rawCharCount.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()} chars · {wordCount}{" "}
                  {wordCount === 1 ? "word" : "words"}
                </span>
              </div>
            </div>

            {validationError && (
              <div
                id="request-validation-error"
                role="alert"
                className="animate-fade-up mt-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-800 dark:border-rose-900/80 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <div className="flex-1 space-y-1">
                    <p className="font-bold text-rose-900 dark:text-rose-100">
                      {validationError.headline || "Invalid project request"}
                    </p>
                    <p>{validationError.message}</p>
                    {validationError.suggestion && (
                      <p className="text-rose-700 dark:text-rose-300">
                        <strong>Suggestion:</strong> {validationError.suggestion}
                      </p>
                    )}
                    {validationError.examplePrompt && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUseValidationExample(validationError.examplePrompt!)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0b1f3a] transition-colors hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                        >
                          Use valid example request
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              {requestText.length > 0 && (
                <button
                  type="button"
                  onClick={onClear}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition-all duration-150 hover:bg-slate-50 hover:text-[#0b1f3a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Input
                </button>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 via-teal-600 to-sky-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 dark:from-teal-600 dark:via-teal-500 dark:to-sky-600 dark:focus:ring-offset-[#111a2e] sm:w-auto"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-teal-100" aria-hidden="true" />
                    Analyzing Request...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-teal-200" aria-hidden="true" />
                    Generate Brief
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
