import { buildDemoSeedProjects } from "@/lib/demo-seed-projects";
import type { ProjectBrief } from "@/types/brief";
import type { SavedProject } from "@/types/workspace";

const LOCAL_STORAGE_KEY = "briefready.projects.v1";
const DEMO_STORAGE_KEY = "briefready.demoWorkspace.v1";
const ACTIVE_DRAFT_STORAGE_KEY = "briefready.activeDraft.v1";

export interface ActiveWorkspaceDraft {
  requestText: string;
  generatedBrief: ProjectBrief | null;
  editableBrief: ProjectBrief | null;
  editingSavedProjectId: string | null;
  hasEdits: boolean;
}

export class ServerStorageError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ServerStorageError";
    this.status = status;
    this.code = code;
  }
}

function draftStorageKey(userId?: string): string {
  return userId ? `${ACTIVE_DRAFT_STORAGE_KEY}.${userId}` : ACTIVE_DRAFT_STORAGE_KEY;
}

export function loadActiveDraft(userId?: string): ActiveWorkspaceDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveWorkspaceDraft>;
    if (typeof parsed.requestText !== "string") return null;
    return {
      requestText: parsed.requestText,
      generatedBrief: parsed.generatedBrief ?? null,
      editableBrief: parsed.editableBrief ?? null,
      editingSavedProjectId: parsed.editingSavedProjectId ?? null,
      hasEdits: Boolean(parsed.hasEdits),
    };
  } catch {
    return null;
  }
}

export function saveActiveDraft(
  draft: ActiveWorkspaceDraft,
  userId?: string
): boolean {
  if (typeof window === "undefined") return true;
  try {
    window.localStorage.setItem(draftStorageKey(userId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveDraft(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(draftStorageKey(userId));
  } catch {
    // Ignore
  }
}

export function loadLocalProjects(): SavedProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedProject[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalProjects(projects: SavedProject[]): boolean {
  if (typeof window === "undefined") return true;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalProjects(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadDemoProjects(): SavedProject[] {
  if (typeof window === "undefined") {
    return buildDemoSeedProjects();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const seeds = buildDemoSeedProjects();
      saveDemoProjects(seeds);
      return seeds;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as SavedProject[];
    }
    const seeds = buildDemoSeedProjects();
    saveDemoProjects(seeds);
    return seeds;
  } catch {
    return buildDemoSeedProjects();
  }
}

export function saveDemoProjects(projects: SavedProject[]): boolean {
  if (typeof window === "undefined") return true;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function resetDemoProjectsToSeed(): SavedProject[] {
  const seeds = buildDemoSeedProjects();
  saveDemoProjects(seeds);
  return seeds;
}

export function upsertDemoProject(updatedProject: SavedProject): SavedProject[] {
  const current = loadDemoProjects();
  const exists = current.some((p) => p.id === updatedProject.id);
  const next = exists
    ? current.map((p) => (p.id === updatedProject.id ? updatedProject : p))
    : [updatedProject, ...current];
  saveDemoProjects(next);
  return next;
}

async function parseServerError(res: Response, fallback: string): Promise<ServerStorageError> {
  try {
    const data = (await res.json()) as { error?: string; code?: string };
    return new ServerStorageError(
      data.error || `${fallback} (HTTP ${res.status})`,
      res.status,
      data.code
    );
  } catch {
    return new ServerStorageError(`${fallback} (HTTP ${res.status})`, res.status);
  }
}

export async function fetchProjectsFromServer(): Promise<SavedProject[]> {
  const res = await fetch("/api/projects", { cache: "no-store" });
  if (!res.ok) {
    throw await parseServerError(res, "Database fetch failed");
  }
  const data = (await res.json()) as { projects?: SavedProject[] };
  return data.projects ?? [];
}

export async function saveProjectToServer(project: SavedProject): Promise<SavedProject> {
  const res = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!res.ok) {
    throw await parseServerError(res, "Database save failed");
  }
  const data = (await res.json()) as { project: SavedProject };
  return data.project;
}

export async function deleteProjectFromServer(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw await parseServerError(res, "Database delete failed");
  }
}
