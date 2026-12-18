"use client";

import { useState } from "react";
import { MessageSquare, Plus, X } from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { CopySectionButton } from "@/components/CopySectionButton";
import type {
  ClientQuestionItem,
  QuestionStatus,
  SeverityLevel,
} from "@/types/brief";

interface ClientQuestionsCardProps {
  items: ClientQuestionItem[];
  onUpdateQuestion: (
    itemId: string,
    patch: Partial<
      Pick<ClientQuestionItem, "question" | "priority" | "reason" | "status" | "answerNotes">
    >
  ) => void;
  onAddQuestion: () => string;
  onRemoveQuestion: (itemId: string) => void;
  getCopyText: () => string;
  onNotifyCopied: (msg: string) => void;
}

const PRIORITY_STYLES: Record<SeverityLevel, string> = {
  High: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  Medium: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  Low: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

const STATUS_STYLES: Record<QuestionStatus, string> = {
  Pending: "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  Sent: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  Answered: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
  Resolved: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

export function ClientQuestionsCard({
  items,
  onUpdateQuestion,
  onAddQuestion,
  onRemoveQuestion,
  getCopyText,
  onNotifyCopied,
}: ClientQuestionsCardProps) {
  const [priorityFilter, setPriorityFilter] = useState<"All" | SeverityLevel>("All");
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);

  const counts = {
    All: items.length,
    High: items.filter((q) => q.priority === "High").length,
    Medium: items.filter((q) => q.priority === "Medium").length,
    Low: items.filter((q) => q.priority === "Low").length,
  };

  const visibleItems =
    priorityFilter === "All"
      ? items
      : items.filter((item) => item.priority === priorityFilter);

  function handleAdd() {
    setPriorityFilter("All");
    const id = onAddQuestion();
    setNewlyAddedId(id);
  }

  return (
    <article
      id="client-questions"
      aria-labelledby="client-questions-heading"
      className="flex min-w-0 scroll-mt-24 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquare className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 id="client-questions-heading" className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Questions for the Client &amp; Question Tracker
            </h3>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
              {items.filter((i) => i.status === "Resolved").length}/{items.length} resolved
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Prioritized clarification questions. Track status (Pending, Sent, Answered, Resolved) and record client replies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter questions by priority"
          >
            {(["All", "High", "Medium", "Low"] as const).map((level) => {
              const active = priorityFilter === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPriorityFilter(level)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[#0b1f3a] bg-[#0b1f3a] text-white dark:border-teal-600 dark:bg-teal-600"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {level} ({counts[level]})
                </button>
              );
            })}
          </div>

          <CopySectionButton
            label="Copy Questions"
            toastMessage="Client questions copied"
            getText={getCopyText}
            onCopied={onNotifyCopied}
          />
        </div>
      </div>

      <div className="flex-1 px-4 py-4 sm:px-5">
        {visibleItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            {items.length === 0
              ? "No client questions listed. Add one below."
              : `No ${priorityFilter.toLowerCase()}-priority questions right now.`}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibleItems.map((item, index) => (
              <li
                key={item.id}
                className="min-w-0 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">
                      Q{index + 1}
                    </span>
                    <select
                      aria-label={`Priority for question ${index + 1}`}
                      value={item.priority}
                      onChange={(e) =>
                        onUpdateQuestion(item.id, {
                          priority: e.target.value as SeverityLevel,
                        })
                      }
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${PRIORITY_STYLES[item.priority]}`}
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>

                    <select
                      aria-label={`Tracker status for question ${index + 1}`}
                      value={item.status}
                      onChange={(e) =>
                        onUpdateQuestion(item.id, {
                          status: e.target.value as QuestionStatus,
                        })
                      }
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${STATUS_STYLES[item.status]}`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Sent">Sent</option>
                      <option value="Answered">Answered</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveQuestion(item.id)}
                    aria-label={`Remove client question ${index + 1}`}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <AutoResizeTextarea
                  value={item.question}
                  autoFocusOnMount={item.id === newlyAddedId}
                  onChange={(e) =>
                    onUpdateQuestion(item.id, { question: e.target.value })
                  }
                  placeholder="Write follow-up question for the client..."
                  aria-label={`Client question ${index + 1}`}
                  className="mt-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium leading-relaxed text-[#0b1f3a] placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-100 dark:focus:bg-slate-900"
                />

                <div className="mt-1 px-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Why clarify this
                  </span>
                  <AutoResizeTextarea
                    value={item.reason}
                    onChange={(e) =>
                      onUpdateQuestion(item.id, { reason: e.target.value })
                    }
                    placeholder="Reason this clarification is needed..."
                    aria-label={`Reason for client question ${index + 1}`}
                    className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-0 py-0.5 text-xs leading-relaxed text-slate-600 placeholder:text-slate-400 focus:border-teal-600/40 focus:bg-white focus:px-2 focus:outline-none focus:ring-2 focus:ring-teal-600/10 dark:text-slate-300 dark:focus:bg-slate-900"
                  />
                </div>

                <div className="mt-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 dark:border-slate-700/80 dark:bg-slate-950/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Client answer / notes
                  </span>
                  <AutoResizeTextarea
                    value={item.answerNotes}
                    onChange={(e) =>
                      onUpdateQuestion(item.id, { answerNotes: e.target.value })
                    }
                    placeholder="Record client reply or decision notes..."
                    aria-label={`Answer notes for question ${index + 1}`}
                    className="mt-0.5 w-full rounded border border-transparent bg-transparent px-0 py-0.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-200"
                  />
                </div>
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
          Add client question
        </button>
      </div>
    </article>
  );
}
