import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { getSessionUser, isGoogleOAuthConfigured } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Sign Up",
};

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/account");
  }

  return (
    <AuthForm mode="signup" googleEnabled={isGoogleOAuthConfigured()} />
  );
}
