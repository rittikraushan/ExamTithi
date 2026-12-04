import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminDashboard } from "@/components/AdminDashboard";
import { getAdminDashboardData } from "@/lib/admin";
import { getSessionUser, isAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin Dashboard",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  if (!isAdminUser(user)) {
    return (
      <section className="auth-shell">
        <h1>403 — Access Restricted</h1>
        <p className="auth-sub">
          The Admin Dashboard is restricted to the ExamTithi owner account.
        </p>
        <Link className="btn-secondary" href="/">
          &larr; Return to Notice Board
        </Link>
      </section>
    );
  }

  const data = await getAdminDashboardData();
  return <AdminDashboard data={data} />;
}
