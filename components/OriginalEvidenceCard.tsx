"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Quote,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import type { EvidenceItem } from "@/types/brief";

interface OriginalEvidenceCardProps {
  originalRequestText: string;
  items: EvidenceItem[];
  onUpdateEvidence: (
    itemId: string,
    patch: Partial<Pick<EvidenceItem, "label" | "quote">>
  ) => void;
  onAddEvidence: () => string;
  onRemoveEvidence: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

export function OriginalEvidenceCard({
  originalRequestText,
  items,
  onUpdateEvidence,
  onAddEvidence,
  onRemoveEvidence,
  getCopyText,
  onNotifyCopied,
}: OriginalEvidenceCardProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);

  function handleAdd() {
    setIsCollapsed(false);
    const id = onAddEvidence();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="original-evidence"
      aria-labelledby="original-evidence-heading"
      className="w-full min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Quote className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h3
              id="original-evidence-heading"
              className="text-sm font-bold text-[#0b1f3a] dark:text-white"
            >
              Original Request Evidence
            </h3>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              Evidence · {items.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Meaningful verbatim quotes supporting requirements, decisions, constraints, or deliverables. Edits that no longer match the original request are marked Unverified.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <CopySectionButton
            toastMessage="Original evidence copied"
            getText={getCopyText}
            onCopied={onNotifyCopied}
          />

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {isCollapsed ? "Expand" : "Collapse"}
            {isCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          <div className="p-4 sm:p-5">
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
                No meaningful project evidence quotes were found in the request. Greetings and conversational filler are excluded automatically.
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {items.map((item, index) => {
                  const trimmedQuote = item.quote.trim();
                  const isVerified =
                    trimmedQuote.length > 0 &&
                    originalRequestText.includes(trimmedQuote) &&
                    isMeaningfulEvidenceQuote(originalRequestText, trimmedQuote);

                  return (
                    <li
                      key={item.id}
                      className="min-w-0 w-full overflow-hidden rounded-xl border border-blue-200/80 bg-blue-50/25 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/20"
                    >
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            onUpdateEvidence(item.id, { label: e.target.value })
                          }
                          placeholder="Evidence category..."
                          aria-label={`Evidence ${index + 1} label`}
                          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold text-[#0b1f3a] focus:border-blue-600/40 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-900"
                        />

                        <div className="flex shrink-0 items-center gap-1.5">
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              Unverified
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveEvidence(item.id)}
                            aria-label={`Remove evidence ${index + 1}`}
                            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <AutoResizeTextarea
                        value={item.quote}
                        autoFocusOnMount={item.id === newlyAddedId}
                        onChange={(e) =>
                          onUpdateEvidence(item.id, { quote: e.target.value })
                        }
                        placeholder="Paste exact quote from the client request..."
                        aria-label={`Evidence ${index + 1} quote`}
                        className="mt-2 w-full min-w-0 break-words rounded-lg border border-slate-200/60 bg-white/90 px-3 py-2 text-xs italic leading-relaxed text-slate-700 placeholder:not-italic placeholder:text-slate-400 focus:border-blue-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/10 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-100 px-4 py-2.5 dark:border-slate-800 sm:px-5">
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 hover:text-blue-800 dark:text-blue-400 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add evidence excerpt
            </button>
          </div>
        </>
      )}
    </article>
  );
}
