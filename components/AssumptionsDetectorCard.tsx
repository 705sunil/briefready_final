"use client";

import { useState } from "react";
import { Layers, Plus, X } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import type { AssumptionItem } from "@/types/brief";

interface AssumptionsDetectorCardProps {
  items: AssumptionItem[];
  onUpdateAssumption: (
    itemId: string,
    patch: Partial<Pick<AssumptionItem, "feature" | "rationale">>
  ) => void;
  onAddAssumption: () => string;
  onRemoveAssumption: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

export function AssumptionsDetectorCard({
  items,
  onUpdateAssumption,
  onAddAssumption,
  onRemoveAssumption,
  getCopyText,
  onNotifyCopied,
}: AssumptionsDetectorCardProps) {
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);

  function handleAdd() {
    const id = onAddAssumption();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="assumptions-to-confirm"
      aria-labelledby="assumptions-heading"
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <h3 id="assumptions-heading" className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Assumption Detector
            </h3>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
              Assumptions · {items.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Related capabilities often assumed by clients, but not explicitly requested.
          </p>
        </div>

        <CopySectionButton
          toastMessage="Assumptions copied"
          getText={getCopyText}
          onCopied={onNotifyCopied}
        />
      </div>

      <div className="flex-1 px-4 py-4 sm:px-5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            No implicit assumptions flagged. Add one below if needed.
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="rounded-xl border border-violet-200/80 bg-violet-50/25 p-3.5 transition-colors hover:border-violet-300 dark:border-violet-900/60 dark:bg-violet-950/20 dark:hover:border-violet-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                    {item.statusLabel}
                  </span>

                  <button
                    type="button"
                    onClick={() => onRemoveAssumption(item.id)}
                    aria-label={`Remove assumption ${index + 1}`}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <AutoResizeTextarea
                  value={item.feature}
                  autoFocusOnMount={item.id === newlyAddedId}
                  onChange={(e) =>
                    onUpdateAssumption(item.id, { feature: e.target.value })
                  }
                  placeholder="Assumed feature or capability..."
                  aria-label={`Assumption ${index + 1} feature`}
                  className="mt-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[#0b1f3a] placeholder:text-slate-400 focus:border-violet-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/10 dark:text-slate-100 dark:focus:bg-slate-900"
                />

                <AutoResizeTextarea
                  value={item.rationale}
                  onChange={(e) =>
                    onUpdateAssumption(item.id, { rationale: e.target.value })
                  }
                  placeholder="Explain why this needs confirmation before including..."
                  aria-label={`Assumption ${index + 1} rationale`}
                  className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-2 py-0.5 text-xs leading-relaxed text-slate-600 placeholder:text-slate-400 focus:border-violet-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/10 dark:text-slate-300 dark:focus:bg-slate-900"
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-slate-100 px-4 py-2.5 dark:border-slate-800 sm:px-5">
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-50 hover:text-violet-800 dark:text-violet-400 dark:hover:bg-violet-950/50 dark:hover:text-violet-300"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add assumption to confirm
        </button>
      </div>
    </article>
  );
}
