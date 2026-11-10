const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_PARTS: Record<string, number> = { morning: 9, noon: 12, afternoon: 15, evening: 18 };
const UNIT_MS = { minute: 60_000, min: 60_000, hour: 3_600_000, hr: 3_600_000 };
const DEFAULT_HOUR = 9;

const RELATIVE = /\bin\s+(a|an|\d+)\s+(minute|min|hour|hr|day|week)s?\b/;
const CLOCK =
  /\b(?:at\s+)?(\d{1,2}):(\d{2})\s*(am|pm)?\b|\b(?:at\s+)?(\d{1,2})\s*(am|pm)\b|\bat\s+(\d{1,2})\b/;
const REMIND_LINE = /^\s*remind(?:\s+me)?(?:\s+to)?\s+(.+)$/i;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function clockOf(text: string): { hour: number; minute: number } | null {
  const m = CLOCK.exec(text);
  if (!m) return null;
  let hour = Number(m[1] ?? m[4] ?? m[6]);
  const minute = Number(m[2] ?? 0);
  const meridiem = m[3] ?? m[5];
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  return hour > 23 || minute > 59 ? null : { hour, minute };
}

function dayOf(text: string, now: Date): { date: Date; hour?: number } | null {
  if (/\btonight\b/.test(text)) return { date: startOfDay(now), hour: 20 };
  if (/\btoday\b/.test(text)) return { date: startOfDay(now) };
  if (/\bday after tomorrow\b/.test(text)) return { date: addDays(now, 2) };
  if (/\btomorrow\b/.test(text)) return { date: addDays(now, 1) };
  if (/\bnext week\b/.test(text)) return { date: addDays(now, (8 - now.getDay()) % 7 || 7) };
  const weekday = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(text));
  if (weekday < 0) return null;
  return { date: addDays(now, (weekday - now.getDay() + 7) % 7 || 7) };
}

/**
 * Plain words to a moment: "tomorrow 9am", "in 2 hours", "next monday", "friday 17:30", "5pm".
 * Returns null when nothing is recognised or the moment has already passed.
 * A day without a time means 09:00; a bare time means its next occurrence.
 */
export function parseReminder(phrase: string, now: Date = new Date()): Date | null {
  const text = phrase.toLowerCase();
  const clock = clockOf(text);
  const part = Object.keys(DAY_PARTS).find((w) => new RegExp(`\\b${w}\\b`).test(text));

  const rel = RELATIVE.exec(text);
  if (rel) {
    const n = rel[1] === 'a' || rel[1] === 'an' ? 1 : Number(rel[1]);
    const unit = rel[2] as string;
    if (unit === 'day' || unit === 'week') {
      const day = new Date(now);
      day.setDate(day.getDate() + n * (unit === 'week' ? 7 : 1));
      if (clock) day.setHours(clock.hour, clock.minute, 0, 0);
      return day;
    }
    return new Date(now.getTime() + n * UNIT_MS[unit as keyof typeof UNIT_MS]);
  }

  const day = dayOf(text, now);
  const hour = clock?.hour ?? (part ? DAY_PARTS[part] : day?.hour) ?? DEFAULT_HOUR;
  if (!day && !clock && !part) return null;
  const at = new Date(day?.date ?? startOfDay(now));
  at.setHours(hour, clock?.minute ?? 0, 0, 0);
  if (!day && at <= now) at.setDate(at.getDate() + 1);
  return at > now ? at : null;
}

/** The first "remind me …" line of a body, trimmed; compare it before and after an edit. */
export function reminderLine(body: string): string | null {
  const line = body.split('\n').find((l) => REMIND_LINE.test(l));
  return line ? line.trim() : null;
}

/** A line such as "remind me tomorrow 9am" in a note body sets its reminder. */
export function reminderFromBody(body: string, now: Date = new Date()): string | null {
  for (const line of body.split('\n')) {
    const phrase = REMIND_LINE.exec(line)?.[1];
    const at = phrase ? parseReminder(phrase, now) : null;
    if (at) return at.toISOString();
  }
  return null;
}
