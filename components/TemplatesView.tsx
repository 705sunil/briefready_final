"use client";

import { ArrowRight, Check, Copy } from "lucide-react";
import { useState } from "react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { SAMPLE_REQUESTS, type SampleCategoryId } from "@/lib/sample-requests";

interface TemplatesViewProps {
  onUseTemplate: (id: SampleCategoryId, title: string, text: string) => void;
}

const EXTRA_SCENARIO_TEMPLATES = [
  {
    id: "portfolio" as const,
    emoji: "📸",
    title: "Photographer Portfolio Website",
    description: "Minimal portfolio showcase with galleries, bio, and inquiry form.",
    text: "I need a clean portfolio website for a wedding and portrait photographer. It should show my bio, curated photo galleries by category, client testimonials, and a contact inquiry form. I already have my domain and edited photos.",
  },
  {
    id: "crm" as const,
    emoji: "💼",
    title: "Customer Management System",
    description: "Internal CRM workflow for leads, follow-ups, and team notes.",
    text: "Develop a customer management system for our 12-person sales team to track inbound leads, call notes, follow-up reminders, and deal stages with basic CSV export.",
  },
];

export function TemplatesView({ onUseTemplate }: TemplatesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopy(id: string, text: string) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111a2e]">
        <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] dark:text-white">
          Client Request Templates
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Load a realistic project inquiry directly into New Analysis or copy it as a starting reference.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SAMPLE_REQUESTS.map((tpl) => (
          <div
            key={tpl.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xl leading-none" aria-hidden="true">
                  {tpl.emoji}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                    {tpl.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tpl.description}
                  </p>
                </div>
              </div>

              <pre className="mt-3 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 font-sans text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                {tpl.text}
              </pre>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleCopy(tpl.id, tpl.text)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copiedId === tpl.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Text
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onUseTemplate(tpl.id, tpl.title, tpl.text)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b1f3a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Use in New Analysis
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}

        {EXTRA_SCENARIO_TEMPLATES.map((tpl) => (
          <div
            key={tpl.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-[#111a2e]"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xl leading-none" aria-hidden="true">
                  {tpl.emoji}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                    {tpl.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tpl.description}
                  </p>
                </div>
              </div>

              <p className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                {tpl.text}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleCopy(tpl.id, tpl.text)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copiedId === tpl.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Text
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onUseTemplate("website-redesign", tpl.title, tpl.text)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b1f3a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Use in New Analysis
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
