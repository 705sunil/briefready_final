import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { WelcomeDemoScreen } from "@/components/WelcomeDemoScreen";
import { getServerAuthenticatedUser } from "@/lib/supabase/server";

async function EntryGate() {
  await connection();
  const auth = await getServerAuthenticatedUser();
  if (auth.configured && auth.user) {
    redirect("/?view=dashboard");
  }

  return <WelcomeDemoScreen />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-slate-600 dark:bg-[#090e1a] dark:text-slate-300">
          Loading BriefReady...
        </div>
      }
    >
      <EntryGate />
    </Suspense>
  );
}
