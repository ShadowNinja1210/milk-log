// Business timezone is India (IST, UTC+05:30, no DST).
const IST_MS = 5.5 * 3600 * 1000;

export function todayIST(): string {
  return new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function formatDay(date: string, lang: 'en' | 'hi'): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

export function formatTime(iso: string, lang: 'en' | 'hi'): string {
  return new Date(iso).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
  });
}

/** Cutoff moment for a delivery date: (date - daysBefore) at `time` IST. Server enforces the real rule. */
export function cutoffAt(date: string, daysBefore: number, time: string): Date {
  const t = time.length === 5 ? `${time}:00` : time;
  return new Date(`${addDays(date, -daysBefore)}T${t}+05:30`);
}

export function formatShort(date: string, lang: 'en' | 'hi'): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

export type Period = { start: string; end: string };

/** The billing cycle that contains `date`, for cycles starting on day `startDay` (1-28) of a month. */
export function periodFor(date: string, startDay: number): Period {
  const [y, m, d] = date.split('-').map(Number);
  const first = d >= startDay ? m - 1 : m - 2; // zero-based month the cycle starts in
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const start = iso(new Date(Date.UTC(y, first, startDay)));
  const end = addDays(iso(new Date(Date.UTC(y, first + 1, startDay))), -1);
  return { start, end };
}

type Pause = { paused_from: string | null; paused_until: string | null };

export function isPaused(s: Pause, date: string): boolean {
  return !!s.paused_from && date >= s.paused_from && (!s.paused_until || date <= s.paused_until);
}

/** A pause that is running or still to come, if any of the daily-order rows has one. */
export function activePause(rows: Pause[] | undefined, today: string): { from: string; until: string | null } | null {
  const r = rows?.find((x) => x.paused_from && (!x.paused_until || x.paused_until >= today));
  return r?.paused_from ? { from: r.paused_from, until: r.paused_until } : null;
}

/** First delivery date a customer can still change. */
export function firstOpenDate(today: string, daysBefore: number, time: string, now = Date.now()): string {
  let d = today;
  for (let i = 0; i < 5 && now >= cutoffAt(d, daysBefore, time).getTime(); i++) d = addDays(d, 1);
  return d;
}
