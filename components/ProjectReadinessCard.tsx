"use client";

import { CheckCircle2, Circle, ClipboardList } from "lucide-react";
import type { ReadinessChecklistItem, ReadinessKey } from "@/types/brief";

interface ProjectReadinessCardProps {
  items: ReadinessChecklistItem[];
  onToggleItem: (key: ReadinessKey) => void;
}

export function ProjectReadinessCard({
  items,
  onToggleItem,
}: ProjectReadinessCardProps) {
  const completedCount = items.filter((i) => i.completed).length;
  const percent = items.length ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <section
      id="readiness-checklist"
      aria-labelledby="readiness-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 id="readiness-heading" className="text-base font-bold text-[#0b1f3a] dark:text-white">
              Project Readiness Checklist
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Items start checked only when supported by the request. Toggle items manually once confirmed with your client.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            {completedCount}/{items.length} confirmed
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const statusLabel =
            item.confirmedBy === "user"
              ? "Confirmed by you"
              : item.confirmedBy === "request"
                ? "Supported in request"
                : "Needs confirmation";

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onToggleItem(item.key)}
              aria-pressed={item.completed}
              className={`flex min-w-0 flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-teal-500/25 ${
                item.completed
                  ? "border-emerald-200 bg-emerald-50/50 hover:border-emerald-300 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:hover:border-emerald-700"
                  : "border-slate-200 bg-slate-50/60 hover:border-amber-300 hover:bg-amber-50/30 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-amber-700"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0b1f3a] dark:text-slate-100">
                    {item.label}
                  </span>
                  {item.completed ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <p className="mt-1.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {item.evidenceNote}
                </p>
              </div>

              <span
                className={`mt-2.5 inline-flex w-fit rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  item.completed
                    ? "border-emerald-200 bg-white text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                    : "border-amber-200 bg-white text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                }`}
              >
                {statusLabel}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
