import { Suspense } from "react";
import { ClientReviewPortal } from "@/components/ClientReviewPortal";

export default function ClientReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-slate-600 dark:bg-[#090e1a] dark:text-slate-300">
          Loading review portal...
        </div>
      }
    >
      <ClientReviewPortal />
    </Suspense>
  );
}
