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
