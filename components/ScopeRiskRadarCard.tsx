"use client";

import { useState } from "react";
import { AlertTriangle, Plus, Quote, X } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import type { ScopeRiskItem, SeverityLevel } from "@/types/brief";

interface ScopeRiskRadarCardProps {
  items: ScopeRiskItem[];
  onUpdateRisk: (
    itemId: string,
    patch: Partial<Pick<ScopeRiskItem, "title" | "severity" | "whyItMatters">>
  ) => void;
  onAddRisk: () => string;
  onRemoveRisk: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

const SEVERITY_STYLES: Record<
  SeverityLevel,
  { badge: string; border: string; dot: string }
> = {
  High: {
    badge:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    border:
      "border-rose-200/80 bg-rose-50/20 dark:border-rose-900/60 dark:bg-rose-950/15",
    dot: "bg-rose-600 dark:bg-rose-400",
  },
  Medium: {
    badge:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    border:
      "border-amber-200/80 bg-amber-50/20 dark:border-amber-900/60 dark:bg-amber-950/15",
    dot: "bg-amber-500 dark:bg-amber-400",
  },
  Low: {
    badge:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    border:
      "border-emerald-200/80 bg-emerald-50/20 dark:border-emerald-900/60 dark:bg-emerald-950/15",
    dot: "bg-emerald-600 dark:bg-emerald-400",
  },
};

export function ScopeRiskRadarCard({
  items,
  onUpdateRisk,
  onAddRisk,
  onRemoveRisk,
  getCopyText,
  onNotifyCopied,
}: ScopeRiskRadarCardProps) {
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);

  function handleAdd() {
    const id = onAddRisk();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="scope-risks"
      aria-labelledby="scope-risks-heading"
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h3 id="scope-risks-heading" className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Scope Risk Radar
            </h3>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              Potential Risks · {items.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Potential delivery or pricing risks inferred from omitted details (distinct from confirmed problems).
          </p>
        </div>

        <CopySectionButton
          toastMessage="Scope risks copied"
          getText={getCopyText}
          onCopied={onNotifyCopied}
        />
      </div>

      <div className="flex-1 px-4 py-4 sm:px-5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            No scope risks flagged. Add a risk below if needed.
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((risk, index) => {
              const style = SEVERITY_STYLES[risk.severity];
              return (
                <li
                  key={risk.id}
                  className={`rounded-xl border p-3.5 transition-colors ${style.border}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
                      <label className="sr-only" htmlFor={`risk-severity-${risk.id}`}>
                        Severity for risk {index + 1}
                      </label>
                      <select
                        id={`risk-severity-${risk.id}`}
                        value={risk.severity}
                        onChange={(e) =>
                          onUpdateRisk(risk.id, {
                            severity: e.target.value as SeverityLevel,
                          })
                        }
                        className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-teal-600/20 ${style.badge}`}
                      >
                        <option value="High">High Risk</option>
                        <option value="Medium">Medium Risk</option>
                        <option value="Low">Low Risk</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveRisk(risk.id)}
                      aria-label={`Remove scope risk ${index + 1}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <AutoResizeTextarea
                    value={risk.title}
                    autoFocusOnMount={risk.id === newlyAddedId}
                    onChange={(e) => onUpdateRisk(risk.id, { title: e.target.value })}
                    placeholder="Risk title..."
                    aria-label={`Scope risk ${index + 1} title`}
                    className="mt-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[#0b1f3a] placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-100 dark:focus:bg-slate-900"
                  />

                  <div className="mt-1 px-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Why this is a risk
                    </span>
                    <AutoResizeTextarea
                      value={risk.whyItMatters}
                      onChange={(e) =>
                        onUpdateRisk(risk.id, { whyItMatters: e.target.value })
                      }
                      placeholder="Explain why this risk affects cost, timeline, or delivery..."
                      aria-label={`Scope risk ${index + 1} explanation`}
                      className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-0 py-0.5 text-xs leading-relaxed text-slate-600 placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:px-2 focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-300 dark:focus:bg-slate-900"
                    />
                  </div>

                  {risk.sourceEvidence && (
                    <div className="mt-2 ml-2 flex items-start gap-1.5 rounded-lg border border-blue-200/70 bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-600 dark:border-blue-900/60 dark:bg-slate-900/80 dark:text-slate-300">
                      <Quote className="mt-0.5 h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <span className="italic">
                        Related quote: &ldquo;{risk.sourceEvidence}&rdquo;
                      </span>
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
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50 hover:text-teal-800 dark:text-teal-400 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add scope risk
        </button>
      </div>
    </article>
  );
}
