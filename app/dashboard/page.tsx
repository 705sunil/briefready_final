import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { BriefReadyApp } from "@/components/BriefWorkspace";
import {
  getServerAuthenticatedUser,
  isDemoAccountUser,
} from "@/lib/supabase/server";

async function DashboardEntryGate({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  await connection();
  const sp = await searchParams;

  if (sp.demo === "1") {
    return (
      <BriefReadyApp
        initialView="dashboard"
        workspaceMode="demo"
        initialUser={null}
      />
    );
  }

  const auth = await getServerAuthenticatedUser();
  if (!auth.configured || !auth.user) {
    redirect("/");
  }

  return (
    <BriefReadyApp
      initialView="dashboard"
      workspaceMode="authenticated"
      initialUser={{
        id: auth.user.id,
        email: auth.user.email ?? "",
        isDemo: isDemoAccountUser(auth.user),
      }}
    />
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-slate-600 dark:bg-[#090e1a] dark:text-slate-300">
          Loading BriefReady workspace...
        </div>
      }
    >
      <DashboardEntryGate searchParams={searchParams} />
    </Suspense>
  );
}
