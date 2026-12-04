export interface IcsNoticeInput {
  id: number;
  title: string;
  sourceName: string;
  officialUrl: string;
  applicationEndDate: string | null;
  examDate: string | null;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function formatIcsDate(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  return `${match[1]}${match[2]}${match[3]}`;
}

export function nextDayIcsDate(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  const utc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1),
  );
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function formatUtcStamp(now: Date): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function buildVevent(params: {
  uid: string;
  dtstamp: string;
  isoDate: string;
  summary: string;
  description: string;
  url: string;
}): string[] | null {
  const start = formatIcsDate(params.isoDate);
  const end = nextDayIcsDate(params.isoDate);
  if (!start || !end) {
    return null;
  }
  return [
    "BEGIN:VEVENT",
    `UID:${params.uid}`,
    `DTSTAMP:${params.dtstamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `URL:${params.url}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(params.summary)}`,
    "END:VALARM",
    "END:VEVENT",
  ];
}

export function buildNoticeIcs(
  notice: IcsNoticeInput,
  now: Date = new Date(),
): string | null {
  const dtstamp = formatUtcStamp(now);
  const events: string[][] = [];

  if (notice.applicationEndDate) {
    const ev = buildVevent({
      uid: `examtithi-${notice.id}-deadline@examtithi.vercel.app`,
      dtstamp,
      isoDate: notice.applicationEndDate,
      summary: `Last Date: ${notice.title} (${notice.sourceName})`,
      description: `Application / correction deadline for ${notice.title}.\nOfficial verification link: ${notice.officialUrl}\nAlways confirm on the official portal before applying.`,
      url: notice.officialUrl,
    });
    if (ev) {
      events.push(ev);
    }
  }

  if (notice.examDate) {
    const ev = buildVevent({
      uid: `examtithi-${notice.id}-exam@examtithi.vercel.app`,
      dtstamp,
      isoDate: notice.examDate,
      summary: `Exam Date: ${notice.title} (${notice.sourceName})`,
      description: `Scheduled exam date for ${notice.title}.\nOfficial verification link: ${notice.officialUrl}\nAlways confirm on the official portal.`,
      url: notice.officialUrl,
    });
    if (ev) {
      events.push(ev);
    }
  }

  if (events.length === 0) {
    return null;
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ExamTithi//Official Exam Notice Board//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flat(),
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}
