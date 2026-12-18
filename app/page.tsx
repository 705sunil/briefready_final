import { Suspense } from "react";
import { connection } from "next/server";
import { BriefReadyApp } from "@/components/BriefWorkspace";
import { WelcomeDemoScreen } from "@/components/WelcomeDemoScreen";
import {
  getServerAuthenticatedUser,
  isDemoAccountUser,
} from "@/lib/supabase/server";
import type { AppSectionView } from "@/types/workspace";

const VALID_VIEWS = new Set<AppSectionView>([
  "dashboard",
  "new-analysis",
  "projects",
  "templates",
  "settings",
]);

async function HomeEntryGate({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; demo?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const requestedView = sp.view as AppSectionView | undefined;
  const initialView: AppSectionView =
    requestedView && VALID_VIEWS.has(requestedView)
      ? requestedView
      : "dashboard";

  if (sp.demo === "1") {
    return (
      <BriefReadyApp
        initialView={initialView}
        workspaceMode="demo"
        initialUser={null}
      />
    );
  }

  const auth = await getServerAuthenticatedUser();
  if (auth.configured && auth.user) {
    return (
      <BriefReadyApp
        initialView={initialView}
        workspaceMode="authenticated"
        initialUser={{
          id: auth.user.id,
          email: auth.user.email ?? "",
          isDemo: isDemoAccountUser(auth.user),
        }}
      />
    );
  }

  return <WelcomeDemoScreen />;
}

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; demo?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-slate-600 dark:bg-[#090e1a] dark:text-slate-300">
          Loading BriefReady...
        </div>
      }
    >
      <HomeEntryGate searchParams={searchParams} />
    </Suspense>
  );
}
