"use client";

import { useState } from "react";
import { Plus, X, type LucideIcon } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import type { BriefItem } from "@/types/brief";

interface EditableTextListCardProps {
  id: string;
  title: string;
  badgeText: string;
  description: string;
  icon: LucideIcon;
  accentTone: "amber" | "orange";
  addButtonLabel: string;
  emptyText: string;
  items: BriefItem[];
  onUpdateItem: (itemId: string, text: string) => void;
  onAddItem: () => string;
  onRemoveItem: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

const TONE_MAP = {
  amber: {
    icon: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
    badge:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    rowHover:
      "hover:border-amber-200/90 hover:bg-amber-50/30 dark:hover:border-amber-800/80 dark:hover:bg-amber-950/20",
    addBtn:
      "text-amber-700 hover:bg-amber-50 hover:text-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/50 dark:hover:text-amber-300",
  },
  orange: {
    icon: "text-orange-600 dark:text-orange-400",
    dot: "bg-orange-500",
    badge:
      "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    rowHover:
      "hover:border-orange-200/90 hover:bg-orange-50/30 dark:hover:border-orange-800/80 dark:hover:bg-orange-950/20",
    addBtn:
      "text-orange-700 hover:bg-orange-50 hover:text-orange-800 dark:text-orange-400 dark:hover:bg-orange-950/50 dark:hover:text-orange-300",
  },
};

export function EditableTextListCard({
  id,
  title,
  badgeText,
  description,
  icon: Icon,
  accentTone,
  addButtonLabel,
  emptyText,
  items,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  getCopyText,
  onNotifyCopied,
}: EditableTextListCardProps) {
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);
  const tone = TONE_MAP[accentTone];

  function handleAdd() {
    const newId = onAddItem();
    setNewlyAddedId(newId);
  }

  return (
    <article
      id={id}
      aria-labelledby={`${id}-heading`}
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Icon className={`h-4 w-4 shrink-0 ${tone.icon}`} aria-hidden="true" />
            <h3 id={`${id}-heading`} className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              {title}
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone.badge}`}
            >
              {badgeText} · {items.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        </div>

        <CopySectionButton
          toastMessage={`${title} copied`}
          getText={getCopyText}
          onCopied={onNotifyCopied}
        />
      </div>

      <div className="flex-1 px-4 py-3.5 sm:px-5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            {emptyText}
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item, index) => (
              <li
                key={item.id}
                className={`group flex items-start gap-2 rounded-xl border border-transparent px-2 py-1.5 transition-colors focus-within:border-slate-200 focus-within:bg-slate-50/60 dark:focus-within:border-slate-700 dark:focus-within:bg-slate-900/60 ${tone.rowHover}`}
              >
                <span
                  className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`}
                  aria-hidden="true"
                />
                <AutoResizeTextarea
                  value={item.text}
                  autoFocusOnMount={item.id === newlyAddedId}
                  onChange={(e) => onUpdateItem(item.id, e.target.value)}
                  placeholder="Write details..."
                  aria-label={`${title} item ${index + 1}`}
                  className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm leading-relaxed text-[#0b1f3a] placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove item ${index + 1} from ${title}`}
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
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors ${tone.addBtn}`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {addButtonLabel}
        </button>
      </div>
    </article>
  );
}
