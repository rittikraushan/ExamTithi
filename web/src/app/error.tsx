"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="auth-shell">
      <h1>Something went wrong</h1>
      <p className="auth-sub">
        We hit an unexpected error loading this page. Please try again.
      </p>
      <div className="actions-row">
        <button type="button" className="btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn-secondary" href="/">
          Return to Notice Board
        </Link>
      </div>
    </section>
  );
}
