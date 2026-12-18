import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  MessageSquare,
} from "lucide-react";

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-[#eef5fc] via-[#f4f8fd] to-[#f4f7fb] dark:border-slate-800 dark:from-[#0d1629] dark:via-[#0b1220] dark:to-[#090e1a]"
    >
      <div className="bg-subtle-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-teal-300/20 blur-3xl dark:bg-teal-500/10"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 right-1/5 h-72 w-72 rounded-full bg-violet-300/20 blur-3xl dark:bg-violet-500/10"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-11 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <h1
              id="hero-heading"
              className="text-3xl font-bold tracking-tight text-[#0b1f3a] dark:text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15]"
            >
              Turn unclear requests into{" "}
              <span className="bg-gradient-to-r from-teal-700 via-sky-700 to-violet-700 bg-clip-text text-transparent dark:from-teal-300 dark:via-sky-300 dark:to-violet-300">
                clear project briefs.
              </span>
            </h1>

            <p className="mt-3.5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Stop guessing what your clients mean. Extract verified requirements,
              flag missing details and scope risks, and create project-ready briefs
              in seconds.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#request-input"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133660] to-teal-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] dark:from-teal-600 dark:via-teal-600 dark:to-sky-700"
              >
                Analyze a Client Request
                <ArrowDown className="h-4 w-4 text-teal-300 dark:text-white" aria-hidden="true" />
              </a>

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Verbatim evidence checks · Editable dashboard · Multi-page PDF export
              </span>
            </div>
          </div>

          <div className="lg:col-span-5" aria-hidden="true">
            <div className="animate-float-slow rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-md shadow-slate-200/60 backdrop-blur-sm dark:border-slate-700/80 dark:bg-[#111a2e]/90 dark:shadow-slate-950/50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Unstructured Message
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Verified Brief
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-11 sm:items-center">
                <div className="space-y-2 sm:col-span-5">
                  <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    &ldquo;Need a modern site before next month...&rdquo;
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    &ldquo;Budget flexible, maybe CRM sync?&rdquo;
                  </div>
                  <div className="rounded-lg border border-rose-200/70 bg-rose-50/60 px-2.5 py-1.5 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                    &ldquo;Just make checkout work smoothly.&rdquo;
                  </div>
                </div>

                <div className="hidden justify-center sm:col-span-1 sm:flex">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-sky-600 text-white shadow-xs">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200/90 bg-gradient-to-br from-slate-50 to-white p-2.5 dark:border-slate-700 dark:from-slate-900 dark:to-slate-900/60 sm:col-span-5">
                  <div className="flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Verbatim Evidence</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                    <FileWarning className="h-3 w-3 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>Scope Risk Radar</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                    <MessageSquare className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" />
                    <span>Proposal &amp; PDF</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
