import { NextResponse } from "next/server";

import { getBoardStats } from "@/lib/notices";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const timestamp = new Date().toISOString();

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      {
        ok: true,
        status: "healthy_no_db",
        timestamp,
      },
      { status: 200 },
    );
  }

  try {
    const stats = await getBoardStats();
    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        activeSources: stats.activeSources,
        publishedNotices: stats.publishedNotices,
        timestamp,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "degraded",
        timestamp,
      },
      { status: 503 },
    );
  }
}
