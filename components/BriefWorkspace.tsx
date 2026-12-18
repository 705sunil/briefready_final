"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BriefResultsSection } from "@/components/BriefResultsSection";
import { DashboardHomeView } from "@/components/DashboardHomeView";
import { Header } from "@/components/Header";
import { HeroSection } from "@/components/HeroSection";
import { MyProjectsView } from "@/components/MyProjectsView";
import { RequestInputPanel } from "@/components/RequestInputPanel";
import { SettingsView } from "@/components/SettingsView";
import { TemplatesView } from "@/components/TemplatesView";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  AiServiceError,
  BriefValidationError,
  generateProjectBrief,
} from "@/lib/brief-generator";
import { computeCompletenessAssessment } from "@/lib/completeness";
import { buildClientMessageDraft } from "@/lib/demo-brief-generator";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import { SAMPLE_REQUESTS, type SampleCategoryId } from "@/lib/sample-requests";
import {
  clearActiveDraft,
  clearLocalProjects,
  deleteProjectFromServer,
  fetchProjectsFromServer,
  loadActiveDraft,
  loadDemoProjects,
  loadLocalProjects,
  resetDemoProjectsToSeed,
  saveActiveDraft,
  saveDemoProjects,
  saveLocalProjects,
  saveProjectToServer,
} from "@/lib/storage/projects-store";
import {
  enforceReapprovalIfApprovedScopeChanged,
  recordApprovedVersionOnProject,
} from "@/lib/approval-workflow";
import type {
  ProjectBrief,
  ReadinessKey,
} from "@/types/brief";
import type {
  AppSectionView,
  AuthenticatedUserSummary,
  EstimationDraft,
  MeetingNotesAnalysis,
  ProjectStatus,
  ProposalDocument,
  SavedProject,
  ScopeDiffReport,
  SystemHealthStatus,
  WorkspaceMode,
} from "@/types/workspace";

function cloneBrief(brief: ProjectBrief): ProjectBrief {
  return {
    ...brief,
    contradictionsDetected: brief.contradictionsDetected.map((c) => ({ ...c })),
    completeness: {
      ...brief.completeness,
      whyNotHigher: [...brief.completeness.whyNotHigher],
      toImprove: [...brief.completeness.toImprove],
    },
    priorityActions: brief.priorityActions.map((a) => ({ ...a })),
    readinessChecklist: brief.readinessChecklist.map((r) => ({ ...r })),
    confirmedRequirements: brief.confirmedRequirements.map((item) => ({ ...item })),
    unclearInformation: brief.unclearInformation.map((item) => ({ ...item })),
    missingDecisions: brief.missingDecisions.map((item) => ({ ...item })),
    scopeRisks: brief.scopeRisks.map((item) => ({ ...item })),
    assumptionsToConfirm: brief.assumptionsToConfirm.map((item) => ({ ...item })),
    deliverablesChecklist: brief.deliverablesChecklist.map((item) => ({ ...item })),
    questionsForClient: brief.questionsForClient.map((item) => ({ ...item })),
    dependencies: brief.dependencies.map((d) => ({ ...d })),
    projectConstraints: brief.projectConstraints.map((c) => ({ ...c })),
    recommendedNextSteps: brief.recommendedNextSteps.map((s) => ({ ...s })),
    originalRequestEvidence: brief.originalRequestEvidence.map((item) => ({ ...item })),
  };
}

const DEFAULT_HEALTH: SystemHealthStatus = {
  aiConfigured: false,
  aiProvider: null,
  aiModel: null,
  databaseConfigured: false,
  databaseProvider: null,
  shareStorageConfigured: false,
  shareStorageBlocker: null,
};

export function BriefReadyApp({
  initialView = "new-analysis",
  workspaceMode = "demo",
  initialUser = null,
}: {
  initialView?: AppSectionView;
  workspaceMode?: WorkspaceMode;
  initialUser?: AuthenticatedUserSummary | null;
}) {
  const router = useRouter();
  const isDemoWorkspace = workspaceMode === "demo";
  const draftScopeId = isDemoWorkspace ? "demo" : (initialUser?.id ?? "guest");

  const [activeView, setActiveView] = useState<AppSectionView>(initialView);
  const [health, setHealth] = useState<SystemHealthStatus>(DEFAULT_HEALTH);
  const [isLeavingWorkspace, setIsLeavingWorkspace] = useState(false);
  const [demoResetting, setDemoResetting] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Saved projects state
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // Active brief editor state
  const [requestText, setRequestText] = useState("");
  const [selectedSampleId, setSelectedSampleId] =
    useState<SampleCategoryId | null>(null);
  const [loadedSampleNotice, setLoadedSampleNotice] = useState<string | null>(null);
  const [generatedBrief, setGeneratedBrief] = useState<ProjectBrief | null>(null);
  const [editableBrief, setEditableBrief] = useState<ProjectBrief | null>(null);
  const [editingSavedProjectId, setEditingSavedProjectId] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] =
    useState<BriefValidationError | null>(null);
  const [generationError, setGenerationError] =
    useState<AiServiceError | null>(null);
  const [hasEdits, setHasEdits] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const loadHealthAndProjects = useCallback(async () => {
    // Hydrate drafts immediately so the UI is usable without waiting for network calls
    const draft = loadActiveDraft(draftScopeId);
    if (draft) {
      setRequestText(draft.requestText);
      setGeneratedBrief(draft.generatedBrief ? cloneBrief(draft.generatedBrief) : null);
      setEditableBrief(draft.editableBrief ? cloneBrief(draft.editableBrief) : null);
      setEditingSavedProjectId(draft.editingSavedProjectId);
      setHasEdits(draft.hasEdits);
    }
    setDraftHydrated(true);

    if (isDemoWorkspace) {
      // Load curated sample projects immediately in browser; never block demo entry on network/Supabase
      const demoProjects = loadDemoProjects();
      setProjects(demoProjects);
      setStorageWarning(null);
      if (demoProjects[0]) {
        setActiveProjectId((id) => id ?? demoProjects[0].id);
      }

      // Optional non-blocking health check with short timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as SystemHealthStatus;
          setHealth(data);
        }
      } catch {
        // Optional health probe timed out or unavailable; demo continues seamlessly
      } finally {
        clearTimeout(timeoutId);
      }
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/health", {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await res.json()) as SystemHealthStatus;
      setHealth(data);

      if (data.databaseConfigured || data.authConfigured) {
        try {
          const remoteProjects = await fetchProjectsFromServer();
          setProjects(remoteProjects);
          setStorageWarning(null);
          if (remoteProjects[0]) {
            setActiveProjectId((id) => id ?? remoteProjects[0].id);
          }
        } catch {
          setProjects([]);
          setStorageWarning(
            "Cloud project storage is currently unavailable. Please try again in a moment."
          );
        }
      } else {
        const local = loadLocalProjects();
        setProjects(local);
        if (local[0]) setActiveProjectId((id) => id ?? local[0].id);
      }
    } catch {
      const local = loadLocalProjects();
      setProjects(local);
      if (local[0]) setActiveProjectId((id) => id ?? local[0].id);
    } finally {
      clearTimeout(timeoutId);
    }
  }, [draftScopeId, isDemoWorkspace]);

  // Keep demo workspace synced when returning from the browser demo client portal tab
  useEffect(() => {
    if (!isDemoWorkspace) return;
    function syncDemoStorage() {
      setProjects(loadDemoProjects());
    }
    window.addEventListener("focus", syncDemoStorage);
    window.addEventListener("storage", syncDemoStorage);
    return () => {
      window.removeEventListener("focus", syncDemoStorage);
      window.removeEventListener("storage", syncDemoStorage);
    };
  }, [isDemoWorkspace]);

  useEffect(() => {
    if (!draftHydrated) return;
    const timer = setTimeout(() => {
      if (!requestText && !editableBrief && !generatedBrief) {
        clearActiveDraft(draftScopeId);
        return;
      }
      const ok = saveActiveDraft(
        {
          requestText,
          generatedBrief,
          editableBrief,
          editingSavedProjectId,
          hasEdits,
        },
        draftScopeId
      );
      if (!ok) {
        setStorageWarning("Browser storage quota reached — unable to persist unsaved draft locally.");
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [
    draftHydrated,
    draftScopeId,
    requestText,
    generatedBrief,
    editableBrief,
    editingSavedProjectId,
    hasEdits,
  ]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!active) return;
      await loadHealthAndProjects();
    }
    void init();
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, [loadHealthAndProjects]);

  const persistProject = useCallback(
    (updatedProject: SavedProject) => {
      const useCloud =
        !isDemoWorkspace &&
        Boolean(health.databaseConfigured || health.authConfigured);
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === updatedProject.id);
        const next = exists
          ? prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
          : [updatedProject, ...prev];
        if (isDemoWorkspace) {
          const ok = saveDemoProjects(next);
          setStorageWarning(
            ok
              ? null
              : "Browser storage quota exceeded — restore sample projects in Settings or export a JSON backup."
          );
        } else if (!useCloud) {
          const ok = saveLocalProjects(next);
          setStorageWarning(
            ok
              ? null
              : "Browser localStorage quota exceeded — delete old projects or export a JSON backup."
          );
        }
        return next;
      });
      if (useCloud) {
        void saveProjectToServer(updatedProject)
          .then(() => setStorageWarning(null))
          .catch(() => {
            setStorageWarning(
              "Unable to sync project changes to cloud storage right now."
            );
          });
      }
    },
    [health.authConfigured, health.databaseConfigured, isDemoWorkspace]
  );

  function updateActiveBrief(updater: (prev: ProjectBrief) => ProjectBrief) {
    if (!editableBrief) return;
    const nextBrief = updater(editableBrief);
    setEditableBrief(nextBrief);
    setHasEdits(true);
    if (editingSavedProjectId) {
      const existing = projects.find((p) => p.id === editingSavedProjectId);
      if (existing) {
        const candidate: SavedProject = {
          ...existing,
          updatedAt: new Date().toISOString(),
          brief: cloneBrief(nextBrief),
        };
        persistProject(enforceReapprovalIfApprovedScopeChanged(existing, candidate));
      }
    }
  }

  function handleChangeRequestText(value: string) {
    setRequestText(value);
    if (selectedSampleId) {
      const activeSample = SAMPLE_REQUESTS.find((s) => s.id === selectedSampleId);
      if (!activeSample || activeSample.text !== value) {
        setSelectedSampleId(null);
        setLoadedSampleNotice(null);
      }
    }
    if (validationError) setValidationError(null);
  }

  function handleSelectSample(id: SampleCategoryId, title: string, text: string) {
    setSelectedSampleId(id);
    setRequestText(text);
    setLoadedSampleNotice(`"${title}" sample loaded into the request box.`);
    setValidationError(null);
    setGenerationError(null);
  }

  function handleLoadDefaultSample() {
    const first = SAMPLE_REQUESTS[0];
    handleSelectSample(first.id, first.title, first.text);
    document.getElementById("request-input")?.scrollIntoView({ behavior: "smooth" });
  }

  function handleClearInput() {
    abortControllerRef.current?.abort();
    setRequestText("");
    setSelectedSampleId(null);
    setLoadedSampleNotice(null);
    setValidationError(null);
    setGenerationError(null);
    setIsLoading(false);
  }

  function handleResetAnalysis() {
    abortControllerRef.current?.abort();
    setRequestText("");
    setSelectedSampleId(null);
    setLoadedSampleNotice(null);
    setGeneratedBrief(null);
    setEditableBrief(null);
    setEditingSavedProjectId(null);
    setHasEdits(false);
    setValidationError(null);
    setGenerationError(null);
    setIsLoading(false);
    document.getElementById("request-input")?.scrollIntoView({ behavior: "smooth" });
  }

  async function runAnalysis() {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setValidationError(null);
    setGenerationError(null);
    setIsLoading(true);

    try {
      const result = await generateProjectBrief(
        requestText,
        controller.signal,
        "auto"
      );
      if (controller.signal.aborted) return;

      setGeneratedBrief(cloneBrief(result));
      setEditableBrief(cloneBrief(result));
      setEditingSavedProjectId(null);
      setHasEdits(false);

      requestAnimationFrame(() => {
        document.getElementById("brief-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;

      if (error instanceof BriefValidationError) {
        setValidationError(error);
      } else if (error instanceof AiServiceError) {
        setGenerationError(error);
      } else {
        setGenerationError(
          new AiServiceError(
            error instanceof Error && error.message
              ? error.message
              : "Unexpected error during brief generation."
          )
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }

  function handleSaveCurrentToProject() {
    if (!editableBrief) return;
    const now = new Date().toISOString();

    if (editingSavedProjectId) {
      const existing = projects.find((p) => p.id === editingSavedProjectId);
      if (existing) {
        const candidate: SavedProject = {
          ...existing,
          updatedAt: now,
          brief: cloneBrief(editableBrief),
          versions: [
            {
              versionId: `ver-${Date.now()}`,
              createdAt: now,
              label: `Saved edit (${new Date().toLocaleTimeString()})`,
              originalRequestText: editableBrief.originalRequestText,
              briefSnapshot: cloneBrief(editableBrief),
            },
            ...existing.versions,
          ],
        };
        const updated = enforceReapprovalIfApprovedScopeChanged(
          existing,
          candidate
        );
        persistProject(updated);
        setActiveProjectId(updated.id);
        return;
      }
    }

    const newProject: SavedProject = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: editableBrief.briefTitle,
      status: "Draft",
      createdAt: now,
      updatedAt: now,
      originalRequestText: editableBrief.originalRequestText,
      brief: cloneBrief(editableBrief),
      versions: [
        {
          versionId: `ver-${Date.now()}`,
          createdAt: now,
          label: "Initial brief",
          originalRequestText: editableBrief.originalRequestText,
          briefSnapshot: cloneBrief(editableBrief),
        },
      ],
      scopeDiffs: [],
      proposal: null,
      meetingNotes: [],
      estimation: null,
    };
    persistProject(newProject);
    setEditingSavedProjectId(newProject.id);
    setActiveProjectId(newProject.id);
  }

  function handleRenameProject(id: string, name: string) {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    persistProject({ ...target, name, updatedAt: new Date().toISOString() });
  }

  function handleUpdateProjectStatus(id: string, status: ProjectStatus) {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    if (status === "Approved") {
      persistProject(
        recordApprovedVersionOnProject(target, {
          approvedBy: "Manual status approval",
        })
      );
      return;
    }
    persistProject({ ...target, status, updatedAt: new Date().toISOString() });
  }

  function handleDeleteProject(id: string) {
    if (isDemoWorkspace && id.startsWith("demo-seed-")) {
      setStorageWarning(
        "Sample projects are protected from deletion. You can restore them anytime in Settings."
      );
      return;
    }

    const useCloud =
      !isDemoWorkspace &&
      Boolean(health.databaseConfigured || health.authConfigured);
    const snapshot = projects;
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (isDemoWorkspace) {
        saveDemoProjects(next);
      } else if (!useCloud) {
        saveLocalProjects(next);
      }
      return next;
    });
    if (activeProjectId === id) setActiveProjectId(null);
    if (editingSavedProjectId === id) setEditingSavedProjectId(null);

    if (useCloud) {
      void deleteProjectFromServer(id)
        .then(() => setStorageWarning(null))
        .catch(() => {
          setProjects(snapshot);
          setStorageWarning(
            "Unable to delete project from cloud storage right now."
          );
        });
    }
  }

  function handleClearSavedProjects() {
    if (isDemoWorkspace) {
      setSettingsNotice({
        tone: "error",
        text: "Bulk clearing is disabled when sample projects are active. Use Restore Sample Projects instead.",
      });
      return;
    }
    const useCloud = Boolean(health.databaseConfigured || health.authConfigured);
    const snapshot = projects;
    const ids = projects.map((p) => p.id);
    if (!useCloud) {
      clearLocalProjects();
    }
    setProjects([]);
    setActiveProjectId(null);
    setEditingSavedProjectId(null);
    if (useCloud) {
      void Promise.all(ids.map((id) => deleteProjectFromServer(id)))
        .then(() => {
          setStorageWarning(null);
          setSettingsNotice({
            tone: "success",
            text: "All saved projects were deleted.",
          });
        })
        .catch(() => {
          setProjects(snapshot);
          setStorageWarning(
            "Unable to clear all projects from cloud storage right now."
          );
        });
    }
  }

  async function handleLeaveWorkspace() {
    setIsLeavingWorkspace(true);
    try {
      if (isDemoWorkspace) {
        router.push("/");
        return;
      }
      const supabase = getSupabaseBrowserClient();
      await supabase?.auth.signOut();
      clearActiveDraft(draftScopeId);
      router.replace("/");
      router.refresh();
    } finally {
      setIsLeavingWorkspace(false);
    }
  }

  async function handleResetDemoWorkspace() {
    setDemoResetting(true);
    setSettingsNotice(null);
    try {
      if (isDemoWorkspace) {
        const refreshed = resetDemoProjectsToSeed();
        setProjects(refreshed);
        if (refreshed[0]) {
          setActiveProjectId(refreshed[0].id);
        }
        setStorageWarning(null);
        setSettingsNotice({
          tone: "success",
          text: "Sample projects have been restored to their initial state.",
        });
        return;
      }

      const res = await fetch("/api/auth/demo-reset", { method: "POST" });
      const data = (await res.json()) as {
        projects?: SavedProject[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Unable to reset demo projects.");
      }
      const refreshed = data.projects ?? (await fetchProjectsFromServer());
      setProjects(refreshed);
      if (refreshed[0]) {
        setActiveProjectId(refreshed[0].id);
      }
      setStorageWarning(null);
      setSettingsNotice({
        tone: "success",
        text: "Demo showcase projects have been restored.",
      });
    } catch (err) {
      setSettingsNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Unable to reset demo projects.",
      });
    } finally {
      setDemoResetting(false);
    }
  }

  function handleSaveVersionSnapshot(id: string, label = "Manual snapshot") {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const now = new Date().toISOString();
    persistProject({
      ...target,
      updatedAt: now,
      versions: [
        {
          versionId: `ver-${Date.now()}`,
          createdAt: now,
          label,
          originalRequestText: target.originalRequestText,
          briefSnapshot: cloneBrief(target.brief),
        },
        ...target.versions,
      ],
    });
  }

  function handleRestoreVersion(projectId: string, versionId: string) {
    const target = projects.find((p) => p.id === projectId);
    const ver = target?.versions.find((v) => v.versionId === versionId);
    if (!target || !ver) return;
    const restored = cloneBrief(ver.briefSnapshot);
    const candidate: SavedProject = {
      ...target,
      originalRequestText: ver.originalRequestText || target.originalRequestText,
      updatedAt: new Date().toISOString(),
      brief: restored,
    };
    persistProject(enforceReapprovalIfApprovedScopeChanged(target, candidate));
    if (editingSavedProjectId === projectId) {
      setRequestText(ver.originalRequestText || target.originalRequestText);
      setEditableBrief(cloneBrief(restored));
      setHasEdits(false);
    }
  }

  function handleAddScopeDiff(projectId: string, diff: ScopeDiffReport) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      scopeDiffs: [diff, ...target.scopeDiffs],
    });
  }

  function handleUpdateScopeDiff(projectId: string, updatedDiff: ScopeDiffReport) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      scopeDiffs: target.scopeDiffs.map((d) =>
        d.id === updatedDiff.id ? updatedDiff : d
      ),
    });
  }

  function handleDeleteScopeDiff(projectId: string, diffId: string) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      scopeDiffs: target.scopeDiffs.filter((d) => d.id !== diffId),
    });
  }

  function handleSaveProposal(projectId: string, proposal: ProposalDocument) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const candidate: SavedProject = {
      ...target,
      updatedAt: new Date().toISOString(),
      proposal,
    };
    persistProject(enforceReapprovalIfApprovedScopeChanged(target, candidate));
  }

  function handleAddMeetingNotes(
    projectId: string,
    analysis: MeetingNotesAnalysis
  ) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      meetingNotes: [analysis, ...target.meetingNotes],
    });
  }

  function handleSaveEstimation(projectId: string, estimation: EstimationDraft) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const candidate: SavedProject = {
      ...target,
      updatedAt: new Date().toISOString(),
      estimation,
    };
    persistProject(enforceReapprovalIfApprovedScopeChanged(target, candidate));
  }

  function handleSaveEstimateAndProposal(
    projectId: string,
    estimation: EstimationDraft,
    proposal: ProposalDocument
  ) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const candidate: SavedProject = {
      ...target,
      updatedAt: new Date().toISOString(),
      estimation,
      proposal,
    };
    persistProject(enforceReapprovalIfApprovedScopeChanged(target, candidate));
  }

  function handleLoadProjectIntoEditor(project: SavedProject) {
    setRequestText(project.originalRequestText);
    setGeneratedBrief(cloneBrief(project.brief));
    setEditableBrief(cloneBrief(project.brief));
    setEditingSavedProjectId(project.id);
    setHasEdits(false);
    setActiveView("new-analysis");
    requestAnimationFrame(() => {
      document.getElementById("brief-results")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  function handleToggleReadiness(key: ReadinessKey) {
    updateActiveBrief((prev) => {
      const originalSnapshot = generatedBrief?.readinessChecklist.find(
        (item) => item.key === key
      );
      const nextReadiness = prev.readinessChecklist.map((item) => {
        if (item.key !== key) return item;
        const nextCompleted = !item.completed;
        const nextConfirmedBy: "request" | "user" | "pending" = nextCompleted
          ? originalSnapshot?.confirmedBy === "request"
            ? "request"
            : "user"
          : "pending";
        return {
          ...item,
          completed: nextCompleted,
          confirmedBy: nextConfirmedBy,
        };
      });

      const nextCompleteness = computeCompletenessAssessment(
        nextReadiness,
        prev.unclearInformation.length,
        prev.missingDecisions.length,
        prev.scopeRisks
      );

      return {
        ...prev,
        readinessChecklist: nextReadiness,
        completeness: nextCompleteness,
      };
    });
  }

  function handleUpdateSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string,
    text: string
  ) {
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: prev[section].map((item) =>
        item.id === itemId ? { ...item, text } : item
      ),
    }));
  }

  function handleAddSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps"
  ): string {
    const id = `${section}-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: [...prev[section], { id, text: "" }],
    }));
    return id;
  }

  function handleRemoveSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string
  ) {
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: prev[section].filter((item) => item.id !== itemId),
    }));
  }

  return (
    <div id="top" className="flex min-h-screen flex-col bg-[#f4f7fb] dark:bg-[#090e1a]">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        savedProjectsCount={projects.length}
        workspaceMode={workspaceMode}
        user={initialUser}
        onLeaveWorkspace={() => void handleLeaveWorkspace()}
        isLeavingWorkspace={isLeavingWorkspace}
      />

      {activeView === "new-analysis" && <HeroSection />}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {storageWarning && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
          >
            {storageWarning}
          </div>
        )}
        {activeView === "dashboard" && (
          <DashboardHomeView
            projects={projects}
            onNavigate={setActiveView}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setActiveView("projects");
            }}
          />
        )}

        {activeView === "new-analysis" && (
          <div className="space-y-8">
            <RequestInputPanel
              requestText={requestText}
              selectedSampleId={selectedSampleId}
              loadedSampleNotice={loadedSampleNotice}
              onChangeRequestText={handleChangeRequestText}
              onSelectSample={handleSelectSample}
              onUseValidationExample={(example) => {
                setRequestText(example);
                setValidationError(null);
              }}
              onClear={handleClearInput}
              onGenerate={() => runAnalysis()}
              isLoading={isLoading}
              validationError={validationError}
            />

            <BriefResultsSection
              brief={editableBrief}
              isLoading={isLoading}
              generationError={generationError}
              hasEdits={hasEdits}
              isSavedProject={Boolean(editingSavedProjectId)}
              onRetry={() => runAnalysis()}
              onDismissError={() => setGenerationError(null)}
              onLoadDefaultSample={handleLoadDefaultSample}
              onSaveProject={handleSaveCurrentToProject}
              onResetAnalysis={handleResetAnalysis}
              onRevertEdits={() => {
                if (!generatedBrief) return;
                setEditableBrief(cloneBrief(generatedBrief));
                setHasEdits(false);
              }}
              onUpdateTitle={(briefTitle) =>
                updateActiveBrief((prev) => ({ ...prev, briefTitle }))
              }
              onUpdateSummary={(executiveSummary) =>
                updateActiveBrief((prev) => ({ ...prev, executiveSummary }))
              }
              onUpdateObjective={(projectObjective) =>
                updateActiveBrief((prev) => ({ ...prev, projectObjective }))
              }
              onUpdateAudience={(targetAudience) =>
                updateActiveBrief((prev) => ({ ...prev, targetAudience }))
              }
              onUpdatePriorityAction={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  priorityActions: prev.priorityActions.map((item) =>
                    item.id === itemId ? { ...item, ...patch } : item
                  ),
                }))
              }
              onToggleReadiness={handleToggleReadiness}
              onUpdateRequirement={(itemId, text) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: prev.confirmedRequirements.map((item) =>
                    item.id === itemId ? { ...item, text } : item
                  ),
                }))
              }
              onAddRequirement={() => {
                const id = `req-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: [
                    ...prev.confirmedRequirements,
                    {
                      id,
                      text: "",
                      sourceQuote: null,
                      evidenceStatus: "unverified",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveRequirement={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: prev.confirmedRequirements.filter(
                    (item) => item.id !== itemId
                  ),
                }))
              }
              onUpdateSimpleItem={handleUpdateSimpleItem}
              onAddSimpleItem={handleAddSimpleItem}
              onRemoveSimpleItem={handleRemoveSimpleItem}
              onUpdateRisk={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: prev.scopeRisks.map((r) =>
                    r.id === itemId ? { ...r, ...patch } : r
                  ),
                }))
              }
              onAddRisk={() => {
                const id = `risk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: [
                    ...prev.scopeRisks,
                    {
                      id,
                      title: "",
                      severity: "Medium",
                      whyItMatters: "",
                      sourceEvidence: null,
                    },
                  ],
                }));
                return id;
              }}
              onRemoveRisk={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: prev.scopeRisks.filter((r) => r.id !== itemId),
                }))
              }
              onUpdateAssumption={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: prev.assumptionsToConfirm.map((a) =>
                    a.id === itemId ? { ...a, ...patch } : a
                  ),
                }))
              }
              onAddAssumption={() => {
                const id = `asm-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: [
                    ...prev.assumptionsToConfirm,
                    {
                      id,
                      feature: "",
                      rationale: "",
                      statusLabel: "Not specified — confirm before including",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveAssumption={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: prev.assumptionsToConfirm.filter(
                    (a) => a.id !== itemId
                  ),
                }))
              }
              onUpdateDeliverableText={(itemId, text) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
                    d.id === itemId ? { ...d, text } : d
                  ),
                }))
              }
              onToggleDeliverable={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
                    d.id === itemId ? { ...d, completed: !d.completed } : d
                  ),
                }))
              }
              onAddDeliverable={() => {
                const id = `del-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: [
                    ...prev.deliverablesChecklist,
                    { id, text: "", completed: false },
                  ],
                }));
                return id;
              }}
              onRemoveDeliverable={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.filter(
                    (d) => d.id !== itemId
                  ),
                }))
              }
              onUpdateQuestion={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: prev.questionsForClient.map((q) =>
                    q.id === itemId ? { ...q, ...patch } : q
                  ),
                }))
              }
              onAddQuestion={() => {
                const id = `q-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: [
                    ...prev.questionsForClient,
                    {
                      id,
                      question: "",
                      priority: "Medium",
                      reason: "",
                      status: "Pending",
                      answerNotes: "",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveQuestion={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: prev.questionsForClient.filter(
                    (q) => q.id !== itemId
                  ),
                }))
              }
              onUpdateEvidence={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: prev.originalRequestEvidence.map((item) => {
                    if (item.id !== itemId) return item;
                    const nextQuote =
                      patch.quote !== undefined ? patch.quote : item.quote;
                    const verified = isMeaningfulEvidenceQuote(
                      prev.originalRequestText,
                      nextQuote
                    );
                    return { ...item, ...patch, verified };
                  }),
                }))
              }
              onAddEvidence={() => {
                const id = `evi-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: [
                    ...prev.originalRequestEvidence,
                    { id, label: "Manual note", quote: "", verified: false },
                  ],
                }));
                return id;
              }}
              onRemoveEvidence={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: prev.originalRequestEvidence.filter(
                    (item) => item.id !== itemId
                  ),
                }))
              }
              onUpdateClientMessage={(clientMessageDraft) =>
                updateActiveBrief((prev) => ({ ...prev, clientMessageDraft }))
              }
              onRegenerateClientMessage={() =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  clientMessageDraft: buildClientMessageDraft(
                    prev.briefTitle,
                    prev.questionsForClient,
                    prev.missingDecisions
                  ),
                }))
              }
            />
          </div>
        )}

        {activeView === "projects" && (
          <MyProjectsView
            projects={projects}
            activeProjectId={activeProjectId}
            workspaceMode={workspaceMode}
            health={health}
            modePreference="auto"
            onSelectProject={setActiveProjectId}
            onUpdateProject={persistProject}
            onNewProjectFromAnalysis={() => {
              handleResetAnalysis();
              setActiveView("new-analysis");
            }}
            onLoadProjectIntoEditor={handleLoadProjectIntoEditor}
            onRenameProject={handleRenameProject}
            onUpdateProjectStatus={handleUpdateProjectStatus}
            onDeleteProject={handleDeleteProject}
            onSaveVersionSnapshot={handleSaveVersionSnapshot}
            onRestoreVersion={handleRestoreVersion}
            onAddScopeDiff={handleAddScopeDiff}
            onUpdateScopeDiff={handleUpdateScopeDiff}
            onDeleteScopeDiff={handleDeleteScopeDiff}
            onSaveProposal={handleSaveProposal}
            onAddMeetingNotes={handleAddMeetingNotes}
            onSaveEstimation={handleSaveEstimation}
            onSaveEstimateAndProposal={handleSaveEstimateAndProposal}
          />
        )}

        {activeView === "templates" && (
          <TemplatesView
            onUseTemplate={(id, title, text) => {
              handleSelectSample(id, title, text);
              setActiveView("new-analysis");
            }}
          />
        )}

        {activeView === "settings" && (
          <SettingsView
            projects={projects}
            workspaceMode={workspaceMode}
            user={initialUser}
            onClearSavedProjects={handleClearSavedProjects}
            onResetDemoWorkspace={handleResetDemoWorkspace}
            demoResetting={demoResetting}
            settingsNotice={settingsNotice}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#0d1424]">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            BriefReady — Structured project briefs &amp; scoping workspace
          </span>
          <span>
            Built for freelancers and small teams
          </span>
        </div>
      </footer>
    </div>
  );
}
