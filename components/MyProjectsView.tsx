"use client";

import { useState } from "react";
import {
  Calculator,
  Edit3,
  FileCheck2,
  FolderOpen,
  GitCompare,
  History,
  Loader2,
  NotebookPen,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
} from "lucide-react";
import { ClientApprovalPanel } from "@/components/ClientApprovalPanel";
import { EstimationWorkspacePanel } from "@/components/EstimationWorkspacePanel";
import { ProposalGeneratorPanel } from "@/components/ProposalGeneratorPanel";
import { ScopeDiffPanel } from "@/components/ScopeDiffPanel";
import type { AnalysisModePreference } from "@/types/brief";
import type {
  EstimationDraft,
  MeetingNotesAnalysis,
  ProjectStatus,
  ProposalDocument,
  SavedProject,
  ScopeDiffReport,
  SystemHealthStatus,
  WorkspaceMode,
} from "@/types/workspace";

interface MyProjectsViewProps {
  projects: SavedProject[];
  activeProjectId: string | null;
  workspaceMode: WorkspaceMode;
  health: SystemHealthStatus;
  modePreference: AnalysisModePreference;
  onSelectProject: (id: string) => void;
  onUpdateProject: (updatedProject: SavedProject) => void;
  onNewProjectFromAnalysis: () => void;
  onLoadProjectIntoEditor: (project: SavedProject) => void;
  onRenameProject: (id: string, name: string) => void;
  onUpdateProjectStatus: (id: string, status: ProjectStatus) => void;
  onDeleteProject: (id: string) => void;
  onSaveVersionSnapshot: (id: string, label?: string) => void;
  onRestoreVersion: (projectId: string, versionId: string) => void;
  onAddScopeDiff: (projectId: string, diff: ScopeDiffReport) => void;
  onUpdateScopeDiff: (projectId: string, diff: ScopeDiffReport) => void;
  onDeleteScopeDiff: (projectId: string, diffId: string) => void;
  onSaveProposal: (projectId: string, proposal: ProposalDocument) => void;
  onAddMeetingNotes: (projectId: string, analysis: MeetingNotesAnalysis) => void;
  onSaveEstimation: (projectId: string, estimate: EstimationDraft) => void;
  onSaveEstimateAndProposal: (
    projectId: string,
    estimate: EstimationDraft,
    proposal: ProposalDocument
  ) => void;
}

type ProjectTab =
  | "overview"
  | "scope-diff"
  | "proposal"
  | "meeting-notes"
  | "estimation"
  | "client-approval";

const STATUS_STYLES: Record<ProjectStatus, string> = {
  Draft:
    "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
  "In Discovery":
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  "Ready for Proposal":
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  Shared:
    "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  "Under Review":
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  "Changes Requested":
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  Approved:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  Revoked:
    "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
};

export function MyProjectsView({
  projects,
  activeProjectId,
  workspaceMode,
  health,
  modePreference,
  onSelectProject,
  onUpdateProject,
  onNewProjectFromAnalysis,
  onLoadProjectIntoEditor,
  onRenameProject,
  onUpdateProjectStatus,
  onDeleteProject,
  onSaveVersionSnapshot,
  onRestoreVersion,
  onAddScopeDiff,
  onUpdateScopeDiff,
  onDeleteScopeDiff,
  onSaveProposal,
  onAddMeetingNotes,
  onSaveEstimation,
  onSaveEstimateAndProposal,
}: MyProjectsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ProjectTab>("overview");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [notesInput, setNotesInput] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const filteredProjects = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      p.brief.projectCategory.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  async function handleAnalyzeNotes() {
    if (!activeProject || notesInput.trim().length < 10) {
      setNotesError("Paste at least 10 characters of meeting notes.");
      return;
    }
    setNotesLoading(true);
    setNotesError(null);
    try {
      const res = await fetch("/api/meeting-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notesText: notesInput.trim(),
          mode: modePreference,
        }),
      });
      const data = (await res.json()) as {
        analysis?: MeetingNotesAnalysis;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || "Meeting notes analysis failed.");
      }
      onAddMeetingNotes(activeProject.id, data.analysis);
      setNotesInput("");
    } catch (err) {
      setNotesError(
        err instanceof Error ? err.message : "Failed to analyze meeting notes."
      );
    } finally {
      setNotesLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] dark:text-white">
            My Projects
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Reopen saved briefs, compare scope revisions, track versions, generate proposals, analyze meeting notes, and draft estimates.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewProjectFromAnalysis}
          className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#0b1f3a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          <Plus className="h-4 w-4 text-teal-300 dark:text-white" aria-hidden="true" />
          New Project Analysis
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111a2e]">
          <FolderOpen className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-[#0b1f3a] dark:text-white">
            No projects saved yet
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Analyze a client request in New Analysis and click <strong>Save to My Projects</strong> to unlock history, scope change detection, proposals, meeting notes, and estimation tools.
          </p>
          <button
            type="button"
            onClick={onNewProjectFromAnalysis}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            Go to New Analysis
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left sidebar: Project List */}
          <aside className="min-w-0 space-y-3 lg:col-span-4">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              aria-label="Search saved projects"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-[#0b1f3a] placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-[#111a2e] dark:text-slate-100"
            />

            <div className="space-y-2.5">
              {filteredProjects.map((project) => {
                const isActive = activeProject?.id === project.id;
                const isRenaming = renamingId === project.id;
                const isConfirmingDelete = confirmDeleteId === project.id;
                const isDemoMode = workspaceMode === "demo";
                const isProtectedDemoReadOnly =
                  isDemoMode && project.id.startsWith("demo-seed-");

                return (
                  <div
                    key={project.id}
                    className={`rounded-2xl border p-4 transition-all ${
                      isActive
                        ? "border-teal-600 bg-white shadow-md ring-1 ring-teal-500/20 dark:border-teal-500 dark:bg-[#111a2e]"
                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#111a2e] dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      {isRenaming ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            aria-label="New project name"
                            className="w-full rounded-lg border border-teal-500 bg-white px-2 py-1 text-xs font-semibold text-[#0b1f3a] focus:outline-none dark:bg-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (renameValue.trim()) {
                                onRenameProject(project.id, renameValue.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="rounded-lg bg-teal-700 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectProject(project.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <h3 className="truncate text-sm font-bold text-[#0b1f3a] dark:text-white">
                            {project.name}
                          </h3>
                        </button>
                      )}

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(project.id);
                            setRenameValue(project.name);
                          }}
                          title="Rename project"
                          aria-label={`Rename ${project.name}`}
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0b1f3a] dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isProtectedDemoReadOnly) {
                              setConfirmDeleteId(project.id);
                            }
                          }}
                          disabled={isProtectedDemoReadOnly}
                          title={
                            isProtectedDemoReadOnly
                              ? "Sample project — restore in Settings"
                              : "Delete project"
                          }
                          aria-label={
                            isProtectedDemoReadOnly
                              ? `${project.name} is a protected sample project`
                              : `Delete ${project.name}`
                          }
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-semibold ${STATUS_STYLES[project.status]}`}
                        >
                          {project.status}
                        </span>
                        {project.id.startsWith("demo-seed-") && isDemoMode && (
                          <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                            Sample
                          </span>
                        )}
                      </div>
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        {project.brief.completeness.score}% indicative
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                      Updated {new Date(project.updatedAt).toLocaleString()}
                    </p>

                    {isConfirmingDelete && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs dark:border-rose-900 dark:bg-rose-950/50">
                        <span className="font-medium text-rose-800 dark:text-rose-200">
                          Delete project?
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(project.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded bg-white px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right detail workbench */}
          {activeProject && (
            <section className="min-w-0 space-y-5 lg:col-span-8">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e]">
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      {activeProject.brief.projectCategory}
                    </span>
                    <h2 className="truncate text-lg font-bold text-[#0b1f3a] dark:text-white">
                      {activeProject.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Project status"
                      value={activeProject.status}
                      onChange={(e) =>
                        onUpdateProjectStatus(
                          activeProject.id,
                          e.target.value as ProjectStatus
                        )
                      }
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${STATUS_STYLES[activeProject.status]}`}
                    >
                      <option value="Draft">Draft</option>
                      <option value="In Discovery">In Discovery</option>
                      <option value="Ready for Proposal">Ready for Proposal</option>
                      <option value="Shared">Shared</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Changes Requested">Changes Requested</option>
                      <option value="Approved">Approved</option>
                      <option value="Revoked">Revoked</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onLoadProjectIntoEditor(activeProject)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1f3a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Open in Brief Editor
                    </button>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "overview", label: "Brief & Versions", icon: History },
                      { id: "scope-diff", label: "Scope Change Detector", icon: GitCompare },
                      { id: "proposal", label: "Proposal Generator", icon: FileCheck2 },
                      { id: "meeting-notes", label: "Meeting Notes", icon: NotebookPen },
                      { id: "estimation", label: "Estimation Assistant", icon: Calculator },
                      { id: "client-approval", label: "Client Share & Approval", icon: Share2 },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "bg-teal-700 text-white dark:bg-teal-600"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-[#0b1f3a] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB 1: Brief & Version History */}
              {activeTab === "overview" && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                        Saved Brief Snapshot
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveVersionSnapshot(
                            activeProject.id,
                            `Manual snapshot (${new Date().toLocaleTimeString()})`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        Save Version Snapshot
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {activeProject.brief.executiveSummary}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">Completeness</span>
                        <p className="mt-1 font-bold text-[#0b1f3a] dark:text-white">
                          {activeProject.brief.completeness.score}%
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">Requirements</span>
                        <p className="mt-1 font-bold text-[#0b1f3a] dark:text-white">
                          {activeProject.brief.confirmedRequirements.length}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">Deliverables</span>
                        <p className="mt-1 font-bold text-[#0b1f3a] dark:text-white">
                          {activeProject.brief.deliverablesChecklist.filter((d) => d.completed).length}/
                          {activeProject.brief.deliverablesChecklist.length}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">Questions</span>
                        <p className="mt-1 font-bold text-[#0b1f3a] dark:text-white">
                          {activeProject.brief.questionsForClient.filter((q) => q.status === "Resolved").length}/
                          {activeProject.brief.questionsForClient.length} resolved
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                    <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                      Version History ({activeProject.versions.length})
                    </h3>
                    <div className="mt-3 space-y-2">
                      {activeProject.versions.map((ver) => (
                        <div
                          key={ver.versionId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <div>
                            <p className="font-semibold text-[#0b1f3a] dark:text-white">
                              {ver.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {new Date(ver.createdAt).toLocaleString()} · Completeness{" "}
                              {ver.briefSnapshot.completeness.score}%
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRestoreVersion(activeProject.id, ver.versionId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Restore Version
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Scope Change Detector */}
              {activeTab === "scope-diff" && (
                <ScopeDiffPanel
                  project={activeProject}
                  modePreference={modePreference}
                  onAddScopeDiff={onAddScopeDiff}
                  onUpdateScopeDiff={onUpdateScopeDiff}
                  onDeleteScopeDiff={onDeleteScopeDiff}
                />
              )}

              {/* TAB 3: Proposal Generator */}
              {activeTab === "proposal" && (
                <ProposalGeneratorPanel
                  project={activeProject}
                  modePreference={modePreference}
                  onSaveProposal={onSaveProposal}
                  onSaveEstimateAndProposal={onSaveEstimateAndProposal}
                  onSwitchToEstimation={() => setActiveTab("estimation")}
                />
              )}

              {/* TAB 4: Meeting Notes Analyzer */}
              {activeTab === "meeting-notes" && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                    <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                      Meeting Notes Analyzer
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Extract decisions, action items, new requirements, and open questions. Unnamed owners are marked &ldquo;Not specified&rdquo;.
                    </p>

                    <textarea
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      rows={5}
                      placeholder="Example:
- Decided to launch Phase 1 with Stripe checkout.
- Priya will send brand logo files by Friday.
- Send updated sitemap for approval.
- Client also wants multi-currency INR and USD pricing?"
                      className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-[#0b1f3a] focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />

                    {notesError && (
                      <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {notesError}
                      </p>
                    )}

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={handleAnalyzeNotes}
                        disabled={notesLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143460] disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
                      >
                        {notesLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Extract Meeting Outcomes
                      </button>
                    </div>
                  </div>

                  {activeProject.meetingNotes.map((note) => (
                    <div
                      key={note.id}
                      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0b1f3a] dark:text-white">
                            Meeting Notes Summary
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              note.sourceMode === "ai"
                                ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {note.sourceMode === "ai" ? "AI Analysis" : "Rule-Based Preview"}
                          </span>
                        </div>
                        <span className="text-slate-400">
                          {new Date(note.analyzedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-emerald-50/50 p-3 dark:bg-emerald-950/20">
                        <p className="font-bold text-emerald-900 dark:text-emerald-300">Decisions</p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                          {note.decisions.length > 0 ? (
                            note.decisions.map((d, i) => <li key={i}>{d}</li>)
                          ) : (
                            <li>None detected</li>
                          )}
                        </ul>
                      </div>
                      <div className="rounded-xl bg-sky-50/50 p-3 dark:bg-sky-950/20">
                        <p className="font-bold text-sky-900 dark:text-sky-300">Action Items</p>
                        <ul className="mt-1.5 space-y-1.5 text-slate-700 dark:text-slate-300">
                          {note.actionItems.length > 0 ? (
                            note.actionItems.map((a, i) => (
                              <li key={i}>
                                • {a.item}{" "}
                                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-slate-800 dark:text-sky-300">
                                  Owner: {a.owner}
                                </span>
                              </li>
                            ))
                          ) : (
                            <li>None detected</li>
                          )}
                        </ul>
                      </div>
                      <div className="rounded-xl bg-violet-50/50 p-3 dark:bg-violet-950/20">
                        <p className="font-bold text-violet-900 dark:text-violet-300">
                          New Requirements
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                          {note.newRequirements.length > 0 ? (
                            note.newRequirements.map((r, i) => <li key={i}>{r}</li>)
                          ) : (
                            <li>None detected</li>
                          )}
                        </ul>
                      </div>
                      <div className="rounded-xl bg-amber-50/50 p-3 dark:bg-amber-950/20">
                        <p className="font-bold text-amber-900 dark:text-amber-300">
                          Pending Questions
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                          {note.pendingQuestions.length > 0 ? (
                            note.pendingQuestions.map((q, i) => <li key={i}>{q}</li>)
                          ) : (
                            <li>None detected</li>
                          )}
                        </ul>
                      </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 5: Estimation Assistant */}
              {activeTab === "estimation" && (
                <EstimationWorkspacePanel
                  project={activeProject}
                  modePreference={modePreference}
                  onSaveEstimation={onSaveEstimation}
                  onSaveEstimateAndProposal={onSaveEstimateAndProposal}
                  onSwitchToProposal={() => setActiveTab("proposal")}
                />
              )}

              {/* TAB 6: Client Collaboration & Approval */}
              {activeTab === "client-approval" && (
                <ClientApprovalPanel
                  project={activeProject}
                  health={health}
                  isDemoMode={workspaceMode === "demo"}
                  onUpdateProject={onUpdateProject}
                />
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
