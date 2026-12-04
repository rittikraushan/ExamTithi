import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { getSessionUser, isGoogleOAuthConfigured } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Sign In",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) {
    redirect("/account");
  }

  const params = await searchParams;

  return (
    <AuthForm
      mode="login"
      googleEnabled={isGoogleOAuthConfigured()}
      initialError={params.error}
    />
  );
}
