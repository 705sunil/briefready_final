"use client";

import { useState } from "react";
import { ListChecks, Plus, X } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import type { DeliverableItem } from "@/types/brief";

interface DeliverablesChecklistCardProps {
  items: DeliverableItem[];
  onUpdateText: (itemId: string, text: string) => void;
  onToggleCompleted: (itemId: string) => void;
  onAddDeliverable: () => string;
  onRemoveDeliverable: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

export function DeliverablesChecklistCard({
  items,
  onUpdateText,
  onToggleCompleted,
  onAddDeliverable,
  onRemoveDeliverable,
  getCopyText,
  onNotifyCopied,
}: DeliverablesChecklistCardProps) {
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);
  const completedCount = items.filter((item) => item.completed).length;

  function handleAdd() {
    const id = onAddDeliverable();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="deliverables-checklist"
      aria-labelledby="deliverables-heading"
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ListChecks className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <h3 id="deliverables-heading" className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Deliverables Checklist
            </h3>
            <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
              {completedCount}/{items.length} checked
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Interactive checklist of concrete outputs to align on before kickoff.
          </p>
        </div>

        <CopySectionButton
          toastMessage="Deliverables checklist copied"
          getText={getCopyText}
          onCopied={onNotifyCopied}
        />
      </div>

      <div className="flex-1 px-4 py-3.5 sm:px-5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            No deliverables listed yet. Add one below.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="group flex items-start gap-2.5 rounded-xl border border-transparent px-2 py-1.5 transition-colors hover:border-teal-200/80 hover:bg-teal-50/30 focus-within:border-slate-200 focus-within:bg-slate-50/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/25 dark:focus-within:border-slate-700 dark:focus-within:bg-slate-900/60"
              >
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => onToggleCompleted(item.id)}
                  aria-label={`Mark deliverable "${item.text || `item ${index + 1}`}" as ${
                    item.completed ? "incomplete" : "complete"
                  }`}
                  className="mt-2 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-teal-700 accent-teal-700 focus:ring-teal-600 dark:border-slate-600"
                />
                <AutoResizeTextarea
                  value={item.text}
                  autoFocusOnMount={item.id === newlyAddedId}
                  onChange={(e) => onUpdateText(item.id, e.target.value)}
                  placeholder="Describe deliverable..."
                  aria-label={`Deliverable ${index + 1}`}
                  className={`w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm leading-relaxed text-[#0b1f3a] placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-100 dark:focus:bg-slate-900 ${
                    item.completed ? "text-slate-400 line-through dark:text-slate-500" : ""
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onRemoveDeliverable(item.id)}
                  aria-label={`Remove deliverable ${index + 1}`}
                  className="mt-1 shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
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
          Add deliverable
        </button>
      </div>
    </article>
  );
}
