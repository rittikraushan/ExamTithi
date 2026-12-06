"use client";

import { useState } from "react";

import type { AdminDashboardData, ReviewQueueItem } from "@/lib/admin";
import { ReviewQueueSection } from "@/components/admin/ReviewQueueSection";

export function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const [queue, setQueue] = useState<ReviewQueueItem[]>(data.reviewQueue);

  const healthyCount = data.scraperHealth.filter(
    (s) => s.lastStatus === "success" || s.lastStatus === "partial",
  ).length;
  const sentOutbox = data.deliveryStats
    .filter((d) => d.status === "sent")
    .reduce((acc, d) => acc + d.count, 0);
  const failedOrDeadOutbox = data.deliveryStats
    .filter((d) => d.status === "failed" || d.status === "dead")
    .reduce((acc, d) => acc + d.count, 0);

  return (
    <div className="account-grid">
      <section className="account-card">
        <h1 style={{ fontSize: 26 }}>Owner Admin Dashboard</h1>
        <p className="auth-sub" style={{ marginBottom: 14 }}>
          Protected review queue, scraper health, notification delivery,
          subscriber counts, and manual audit trail.
        </p>

        <div className="admin-metrics">
          <div className="metric-card">
            <div className="metric-label">Open Review Queue</div>
            <div className="metric-value">{queue.length}</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Healthy Sources</div>
            <div className="metric-value">
              {healthyCount} / {data.scraperHealth.length}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Users (TG / Push)</div>
            <div className="metric-value">
              {data.subscriberStats.totalUsers}{" "}
              <small style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                ({data.subscriberStats.telegramLinkedUsers} TG ·{" "}
                {data.subscriberStats.webPushUsers} Push)
              </small>
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Outbox Sent / Issues</div>
            <div className="metric-value">
              {sentOutbox}{" "}
              <small style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                ({failedOrDeadOutbox} failed/dead)
              </small>
            </div>
          </div>
        </div>
      </section>

      <ReviewQueueSection
        queue={queue}
        onItemRemoved={(id) =>
          setQueue((prev) => prev.filter((item) => item.id !== id))
        }
      />

      <section className="account-card">
        <h2>Scraper Health</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th>Found / New</th>
                <th>Errors</th>
                <th>HTTP</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {data.scraperHealth.map((row) => (
                <tr key={row.sourceKey}>
                  <td>
                    <strong>{row.sourceName}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {row.sourceKey}
                    </div>
                  </td>
                  <td>{row.lastStatus ?? "never"}</td>
                  <td>
                    {row.itemsFound} / {row.itemsNew}
                  </td>
                  <td>{row.parseErrors}</td>
                  <td>{row.httpStatus ?? "—"}</td>
                  <td>
                    {row.durationMs !== null ? `${row.durationMs} ms` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="account-card">
        <h2>Notification Delivery &amp; Subscriptions</h2>
        <p className="auth-sub">
          Active subscriptions: {data.subscriberStats.telegramSubscriptions}{" "}
          Telegram · {data.subscriberStats.webPushSubscriptions} Web Push
        </p>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Channel</th>
                <th>Status</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              {data.deliveryStats.length === 0 ? (
                <tr>
                  <td colSpan={3}>No outbox deliveries recorded yet.</td>
                </tr>
              ) : (
                data.deliveryStats.map((row) => (
                  <tr key={`${row.channel}-${row.status}`}>
                    <td>{row.channel}</td>
                    <td>{row.status}</td>
                    <td>{row.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="account-card">
        <h2>Audit Log (Recent Manual Changes)</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {data.auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4}>No manual audit entries recorded yet.</td>
                </tr>
              ) : (
                data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{log.createdAt.slice(0, 19).replace("T", " ")}</td>
                    <td>{log.actorName || log.actorEmail || "System"}</td>
                    <td>{log.action}</td>
                    <td>
                      {log.targetTable} #{log.targetId}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
