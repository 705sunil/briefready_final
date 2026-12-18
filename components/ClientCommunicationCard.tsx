"use client";

import { useState } from "react";
import { Check, Copy, Mail, RefreshCw } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";

interface ClientCommunicationCardProps {
  message: string;
  onUpdateMessage: (value: string) => void;
  onRegenerateFromBrief: () => void;
  onNotifyCopied: (label: string) => void;
}

export function ClientCommunicationCard({
  message,
  onUpdateMessage,
  onRegenerateFromBrief,
  onNotifyCopied,
}: ClientCommunicationCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const ok = await copyTextToClipboard(message);
    if (ok) {
      setCopied(true);
      onNotifyCopied("Client message copied");
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <section
      id="client-communication"
      aria-labelledby="client-communication-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Mail className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 id="client-communication-heading" className="text-base font-bold text-[#0b1f3a] dark:text-white">
              Client Communication Assistant
            </h3>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
              Editable Draft
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Polite follow-up message built directly from your detected questions and missing decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRegenerateFromBrief}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Sync with Edited Questions
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-colors ${
              copied
                ? "bg-emerald-700"
                : "bg-[#0b1f3a] hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied Message
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Message
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-4">
        <textarea
          value={message}
          onChange={(e) => onUpdateMessage(e.target.value)}
          rows={9}
          aria-label="Editable client follow-up message"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm leading-relaxed text-[#0b1f3a] transition-colors focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:focus:bg-slate-900"
        />
      </div>
    </section>
  );
}
