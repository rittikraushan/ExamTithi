import { NextResponse } from "next/server";

import { buildNoticeIcs } from "@/lib/ics";
import { getNoticeById } from "@/lib/notices";
import { checkRateLimit, extractClientIp } from "@/lib/security";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const rl = checkRateLimit(`ics:${extractClientIp(request.headers)}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  const { id } = await context.params;
  const noticeId = Number(id);
  const notice = await getNoticeById(noticeId);
  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const icsBody = buildNoticeIcs({
    id: notice.id,
    title: notice.title,
    sourceName: notice.sourceName,
    officialUrl: notice.officialUrl,
    applicationEndDate: notice.applicationEndDate,
    examDate: notice.examDate,
  });

  if (!icsBody) {
    return NextResponse.json(
      { error: "No validated dates available for calendar export" },
      { status: 404 },
    );
  }

  return new NextResponse(icsBody, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="examtithi-notice-${notice.id}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
