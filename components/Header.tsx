"use client";

import {
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  PlusCircle,
  Settings,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type {
  AppSectionView,
  AuthenticatedUserSummary,
  WorkspaceMode,
} from "@/types/workspace";

interface HeaderProps {
  activeView: AppSectionView;
  onChangeView: (view: AppSectionView) => void;
  savedProjectsCount: number;
  workspaceMode: WorkspaceMode;
  user?: AuthenticatedUserSummary | null;
  onLeaveWorkspace: () => void;
  isLeavingWorkspace?: boolean;
}

const NAV_ITEMS: Array<{
  id: AppSectionView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "new-analysis", label: "New Analysis", icon: PlusCircle },
  { id: "projects", label: "My Projects", icon: FolderKanban },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Header({
  activeView,
  onChangeView,
  savedProjectsCount,
  workspaceMode,
  user,
  onLeaveWorkspace,
  isLeavingWorkspace = false,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0d1424]/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6 lg:h-16 lg:py-0 lg:px-8">
        <button
          type="button"
          onClick={() => onChangeView("dashboard")}
          className="group flex shrink-0 items-center gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1f3a] via-[#133863] to-teal-700 text-teal-200 shadow-sm transition-transform duration-150 group-hover:scale-105 dark:from-teal-700 dark:to-sky-800 dark:text-white"
            aria-hidden="true"
          >
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-[#0b1f3a] dark:text-white">
              BriefReady
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 2xl:block">
              Project Scoping Workspace
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav
          aria-label="Workspace navigation"
          className="hidden items-center justify-center gap-1 lg:flex xl:gap-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold leading-none transition-colors xl:px-3 ${
                  active
                    ? "bg-[#0b1f3a] text-white shadow-2xs dark:bg-teal-600 dark:text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#0b1f3a] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === "projects" && savedProjectsCount > 0 && (
                  <span
                    className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none ${
                      active
                        ? "bg-teal-500/30 text-teal-100 dark:bg-white/20 dark:text-white"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {savedProjectsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Demo Workspace indicator, Theme Toggle & Exit Demo / Sign Out */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {workspaceMode === "demo" && (
            <span className="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-xl border border-teal-200 bg-teal-50/90 px-2.5 text-[11px] font-semibold leading-none text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300 sm:inline-flex">
              Demo Workspace
            </span>
          )}

          <div className="hidden items-center sm:flex lg:hidden xl:flex">
            <ThemeToggle />
          </div>
          <div className="flex items-center sm:hidden lg:flex xl:hidden">
            <ThemeToggle compact />
          </div>

          {workspaceMode === "demo" ? (
            <button
              type="button"
              onClick={onLeaveWorkspace}
              disabled={isLeavingWorkspace}
              title="Exit demo workspace"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold leading-none text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isLeavingWorkspace ? "Exiting..." : "Exit Demo"}</span>
            </button>
          ) : (
            user?.email && (
              <button
                type="button"
                onClick={onLeaveWorkspace}
                disabled={isLeavingWorkspace}
                title={`Sign out (${user.email})`}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold leading-none text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {isLeavingWorkspace ? "Signing out..." : "Sign Out"}
                </span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Tablet & Mobile Responsive Nav */}
      <nav
        aria-label="Mobile workspace navigation"
        className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-2 dark:border-slate-800 sm:justify-center sm:px-6 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold leading-none transition-colors ${
                active
                  ? "bg-[#0b1f3a] text-white shadow-2xs dark:bg-teal-600 dark:text-white"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-[#0b1f3a] dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
              {item.id === "projects" && savedProjectsCount > 0 && (
                <span
                  className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none ${
                    active
                      ? "bg-teal-500/30 text-teal-100 dark:bg-white/20 dark:text-white"
                      : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                  }`}
                >
                  {savedProjectsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
