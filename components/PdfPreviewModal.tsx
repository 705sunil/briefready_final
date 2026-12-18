"use client";

import { useEffect, useState } from "react";
import { Download, FileText, Loader2, RefreshCw, X } from "lucide-react";
import { downloadBriefAsPdf, generateBriefPdfBlob } from "@/lib/export-pdf";
import type { ProjectBrief } from "@/types/brief";

interface PdfPreviewModalProps {
  isOpen: boolean;
  brief: ProjectBrief;
  onClose: () => void;
  onDownloaded: (msg: string) => void;
}

export function PdfPreviewModal({
  isOpen,
  brief,
  onClose,
  onDownloaded,
}: PdfPreviewModalProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regenKey, setRegenKey] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    let activeUrl: string | null = null;
    let cancelled = false;

    async function renderPreview() {
      setIsGenerating(true);
      setError(null);
      try {
        const blob = await generateBriefPdfBlob(brief);
        if (cancelled) return;
        activeUrl = URL.createObjectURL(blob);
        setPdfUrl(activeUrl);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to render PDF preview."
        );
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    }

    void renderPreview();

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [isOpen, brief, regenKey]);

  if (!isOpen) return null;

  async function handleDownload() {
    setError(null);
    try {
      await downloadBriefAsPdf(brief);
      onDownloaded("PDF report downloaded");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to download PDF report."
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-6"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0f172a]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pdf-preview-title" className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                PDF Report Preview
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Generated live from your latest edited brief &amp; checklists.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRegenKey((k) => k + 1)}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isGenerating ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Regenerate Report
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b1f3a] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#143460] disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF preview"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0b1f3a] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 p-3 dark:bg-slate-950 sm:p-4">
          {isGenerating ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-600 dark:text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span className="text-xs font-medium">
                Rendering multi-page PDF report...
              </span>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center">
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </p>
            </div>
          ) : pdfUrl ? (
            <iframe
              src={pdfUrl}
              title="BriefReady PDF Report Preview"
              className="h-full w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
