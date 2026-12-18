"use client";

import { AlertOctagon, ArrowRight } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import type { PriorityActionItem, SeverityLevel } from "@/types/brief";

interface PriorityActionCenterCardProps {
  items: PriorityActionItem[];
  onUpdateAction: (
    itemId: string,
    patch: Partial<
      Pick<PriorityActionItem, "title" | "priority" | "whyItMatters" | "suggestedAction">
    >
  ) => void;
}

const PRIORITY_BADGE: Record<SeverityLevel, string> = {
  High: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  Medium: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  Low: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

export function PriorityActionCenterCard({
  items,
  onUpdateAction,
}: PriorityActionCenterCardProps) {
  return (
    <section
      id="priority-action-center"
      aria-labelledby="priority-action-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:p-6"
    >
      <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h3 id="priority-action-heading" className="text-base font-bold text-[#0b1f3a] dark:text-white">
              What needs your attention?
            </h3>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              Priority Action Center
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Top 3 items to clarify with your client before quoting or starting implementation.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200/90 bg-gradient-to-b from-slate-50/70 to-white p-4 transition-all duration-150 hover:border-slate-300 hover:shadow-xs dark:border-slate-800 dark:from-slate-900/70 dark:to-slate-900/30 dark:hover:border-slate-700"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-400">
                  #{idx + 1} Priority
                </span>

                <select
                  aria-label={`Priority level for action ${idx + 1}`}
                  value={item.priority}
                  onChange={(e) =>
                    onUpdateAction(item.id, {
                      priority: e.target.value as SeverityLevel,
                    })
                  }
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${PRIORITY_BADGE[item.priority]}`}
                >
                  <option value="High">High Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="Low">Low Priority</option>
                </select>
              </div>

              <AutoResizeTextarea
                value={item.title}
                onChange={(e) =>
                  onUpdateAction(item.id, { title: e.target.value })
                }
                aria-label={`Priority action ${idx + 1} title`}
                className="mt-2.5 w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-[#0b1f3a] focus:border-teal-500/40 focus:bg-white focus:outline-none dark:text-white dark:focus:bg-slate-900"
              />

              <div className="mt-2 px-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Why it matters
                </span>
                <AutoResizeTextarea
                  value={item.whyItMatters}
                  onChange={(e) =>
                    onUpdateAction(item.id, { whyItMatters: e.target.value })
                  }
                  aria-label={`Priority action ${idx + 1} reason`}
                  className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-0 py-0.5 text-xs leading-relaxed text-slate-600 focus:border-teal-500/40 focus:bg-white focus:px-1.5 focus:outline-none dark:text-slate-300 dark:focus:bg-slate-900"
                />
              </div>
            </div>

            <div className="mt-3 rounded-lg border border-teal-200/70 bg-teal-50/50 p-2.5 dark:border-teal-900/60 dark:bg-teal-950/30">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                Suggested next action
              </div>
              <AutoResizeTextarea
                value={item.suggestedAction}
                onChange={(e) =>
                  onUpdateAction(item.id, { suggestedAction: e.target.value })
                }
                aria-label={`Priority action ${idx + 1} suggested action`}
                className="mt-1 w-full rounded border border-transparent bg-transparent px-0 py-0.5 text-xs font-medium leading-relaxed text-[#0b1f3a] focus:border-teal-500/40 focus:bg-white focus:px-1.5 focus:outline-none dark:text-slate-200 dark:focus:bg-slate-900"
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
