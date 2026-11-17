
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import Dashboard from "@/components/dashboard";

function DashboardLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <p className="text-sm text-gray-500">Loading your workspace...</p>
    </main>
  );
}

async function ProtectedDashboard() {
    await connection();
  
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
  
    if (error || !data?.claims) {
      redirect("/auth");
    }
  
    return <Dashboard />;
  }

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <ProtectedDashboard />
    </Suspense>
  );
}
