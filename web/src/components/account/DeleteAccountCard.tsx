"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function DeleteAccountCard() {
  const router = useRouter();
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function handleDeleteAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDeleteError("");
    if (deleteConfirm !== "DELETE") {
      setDeleteError("Please type DELETE in capital letters to confirm.");
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteConfirm }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setDeleteError(data.error || "Could not delete account.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting account.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="account-card">
      <h2>Delete Account</h2>
      <p className="auth-sub">
        Permanently deletes your ExamTithi account, saved exam subscriptions,
        and pending personal alerts. This cannot be undone.
      </p>

      {deleteError ? (
        <div className="alert-error" role="alert">
          {deleteError}
        </div>
      ) : null}

      <form className="form-stack" onSubmit={handleDeleteAccount}>
        <div className="form-field" style={{ maxWidth: 320 }}>
          <label htmlFor="delete-confirm">Type DELETE to confirm</label>
          <input
            id="delete-confirm"
            type="text"
            placeholder="DELETE"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
          />
        </div>
        <div>
          <button className="btn-danger" type="submit" disabled={deleting}>
            {deleting ? "Deleting..." : "Delete account permanently"}
          </button>
        </div>
      </form>
    </section>
  );
}
