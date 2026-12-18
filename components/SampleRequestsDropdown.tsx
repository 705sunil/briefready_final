"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { SAMPLE_REQUESTS, type SampleCategoryId } from "@/lib/sample-requests";

interface SampleRequestsDropdownProps {
  selectedSampleId: SampleCategoryId | null;
  disabled: boolean;
  onSelectSample: (id: SampleCategoryId, title: string, text: string) => void;
}

export function SampleRequestsDropdown({
  selectedSampleId,
  disabled,
  onSelectSample,
}: SampleRequestsDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const selectedSample = SAMPLE_REQUESTS.find((s) => s.id === selectedSampleId);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Try a sample
      </span>

      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-2xs transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-teal-600/25 disabled:cursor-not-allowed disabled:opacity-60 ${
            isOpen
              ? "border-teal-600 bg-teal-50/70 text-[#0b1f3a] dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
              : "border-slate-200 bg-white text-[#0b1f3a] hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
          }`}
        >
          <span>
            {selectedSample
              ? `${selectedSample.emoji} ${selectedSample.title}`
              : "Explore Sample Requests"}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
              isOpen ? "rotate-180 text-teal-700 dark:text-teal-300" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {isOpen && (
          <div
            role="listbox"
            aria-label="Sample client requests"
            className="animate-fade-up absolute left-0 z-30 mt-2 w-[min(90vw,390px)] origin-top-left rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-[#111a2e] dark:shadow-black/50 sm:left-auto sm:right-0 sm:origin-top-right"
          >
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Select a scenario to populate the input
            </div>
            <div className="mt-1 space-y-1">
              {SAMPLE_REQUESTS.map((sample) => {
                const isSelected = sample.id === selectedSampleId;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectSample(sample.id, sample.title, sample.text);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 ${
                      isSelected
                        ? "bg-teal-50/90 text-[#0b1f3a] ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-100 dark:ring-teal-800"
                        : "text-[#0b1f3a] hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/80"
                    }`}
                  >
                    <span className="mt-0.5 text-lg leading-none" aria-hidden="true">
                      {sample.emoji}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0b1f3a] dark:text-slate-100">
                          {sample.title}
                        </span>
                        {isSelected && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-300"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
                        {sample.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
