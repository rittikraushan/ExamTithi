"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface AuthFormProps {
  mode: "login" | "signup";
  googleEnabled: boolean;
  initialError?: string;
}

const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured:
    "Google Sign-In is not configured yet. Please use Email & Password below.",
  google_state_mismatch: "Google sign-in session expired. Please try again.",
  google_token_failed: "Could not verify Google login token. Please try again.",
  google_profile_failed: "Could not read your Google profile. Please try again.",
  google_unverified_email: "Your Google account email must be verified.",
};

export function AuthForm({ mode, googleEnabled, initialError }: AuthFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    initialError ? (GOOGLE_ERRORS[initialError] ?? initialError) : "",
  );
  const [loading, setLoading] = useState(false);

  const isSignup = mode === "signup";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
      const payload = isSignup
        ? { fullName, email, password }
        : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <h1>{isSignup ? "Create your ExamTithi account" : "Sign in to ExamTithi"}</h1>
      <p className="auth-sub">
        {isSignup
          ? "Save your exam preferences and link Telegram for personal deadline alerts."
          : "Access your saved exam alerts and Telegram link settings."}
      </p>

      {error ? (
        <div className="alert-error" role="alert">
          {error}
        </div>
      ) : null}

      {googleEnabled ? (
        <>
          <a className="btn-secondary" href="/api/auth/google" style={{ width: "100%" }}>
            Continue with Google
          </a>
          <div className="divider-or">or with email</div>
        </>
      ) : null}

      <form className="form-stack" onSubmit={handleSubmit}>
        {isSignup ? (
          <div className="form-field">
            <label htmlFor="fullName">Full Name</label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              required
              minLength={2}
              maxLength={100}
              placeholder="e.g. Rittik Raushan"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
        ) : null}

        <div className="form-field">
          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={isSignup ? 8 : 1}
            maxLength={128}
            placeholder={isSignup ? "At least 8 characters" : "Your password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="btn-primary" type="submit" disabled={loading}>
          {loading
            ? isSignup
              ? "Creating account..."
              : "Signing in..."
            : isSignup
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="auth-sub" style={{ marginTop: 16, marginBottom: 0 }}>
        {isSignup ? (
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        ) : (
          <>
            New to ExamTithi? <Link href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </section>
  );
}
