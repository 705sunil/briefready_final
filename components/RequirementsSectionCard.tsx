"use client";

import { useState } from "react";
import {
  CheckCircle2,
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
import type { RequirementItem } from "@/types/brief";

interface RequirementsSectionCardProps {
  items: RequirementItem[];
  onUpdateText: (itemId: string, text: string) => void;
  onAddItem: () => string;
  onRemoveItem: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

export function RequirementsSectionCard({
  items,
  onUpdateText,
  onAddItem,
  onRemoveItem,
  getCopyText,
  onNotifyCopied,
}: RequirementsSectionCardProps) {
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);

  function toggleEvidence(id: string) {
    setExpandedEvidenceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleAdd() {
    const id = onAddItem();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="confirmed-requirements"
      aria-labelledby="confirmed-requirements-heading"
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h3
              id="confirmed-requirements-heading"
              className="text-sm font-bold text-[#0b1f3a] dark:text-white"
            >
              Confirmed Requirements
            </h3>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              Confirmed · {items.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Verified requirements extracted from the request with expandable source quotes.
          </p>
        </div>

        <CopySectionButton
          toastMessage="Confirmed requirements copied"
          getText={getCopyText}
          onCopied={onNotifyCopied}
        />
      </div>

      <div className="flex-1 px-4 py-4 sm:px-5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            No confirmed requirements listed. Add one below.
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((item, index) => {
              const isExpanded = Boolean(expandedEvidenceIds[item.id]);
              const isVerified =
                item.evidenceStatus === "verified" && Boolean(item.sourceQuote);

              return (
                <li
                  key={item.id}
                  className="group rounded-xl border border-emerald-200/70 bg-emerald-50/20 p-3 transition-colors hover:border-emerald-300/80 hover:bg-emerald-50/35 dark:border-emerald-900/60 dark:bg-emerald-950/15 dark:hover:border-emerald-800"
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400"
                      aria-hidden="true"
                    />
                    <AutoResizeTextarea
                      value={item.text}
                      autoFocusOnMount={item.id === newlyAddedId}
                      onChange={(e) => onUpdateText(item.id, e.target.value)}
                      placeholder="Describe confirmed requirement..."
                      aria-label={`Confirmed requirement ${index + 1}`}
                      className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm leading-relaxed text-[#0b1f3a] placeholder:text-slate-400 focus:border-emerald-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/10 dark:text-slate-100 dark:focus:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove confirmed requirement ${index + 1}`}
                      className="mt-1 shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-3.5">
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        Verified quote
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Evidence unavailable
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleEvidence(item.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-800 dark:text-sky-400 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      <Quote className="h-3 w-3" aria-hidden="true" />
                      {isExpanded ? "Hide evidence" : "View evidence"}
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="animate-fade-up mt-2.5 ml-3.5 rounded-lg border border-blue-200/80 bg-white px-3 py-2.5 text-xs dark:border-blue-900/70 dark:bg-slate-900">
                      {isVerified && item.sourceQuote ? (
                        <>
                          <p className="font-semibold text-blue-900 dark:text-blue-300">
                            Original request quote:
                          </p>
                          <blockquote className="mt-1 border-l-2 border-blue-600 pl-2.5 italic text-slate-600 dark:text-slate-300">
                            &ldquo;{item.sourceQuote}&rdquo;
                          </blockquote>
                        </>
                      ) : (
                        <p className="text-amber-800 dark:text-amber-300">
                          <strong>Evidence unavailable:</strong> No verbatim quote from the original
                          request could be verified for this requirement.
                        </p>
                      )}
                    </div>
                  )}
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
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add requirement
        </button>
      </div>
    </article>
  );
}
