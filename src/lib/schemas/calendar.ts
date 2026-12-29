const WEEK_RE = /^(\d{4})-W(\d{2})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function isoWeekMonday(year: number, weekNum: number): Date {
  const jan4 = new Date(0);
  jan4.setUTCFullYear(year, 0, 4);
  const dayOfWeek = jan4.getUTCDay() || 7;
  return new Date(jan4.getTime() + ((weekNum - 1) * 7 - (dayOfWeek - 1)) * DAY_MS);
}

export function assertDate(value: unknown): string {
  if (typeof value !== "string" || !DATE_RE.test(value)) {
    throw new Error("Date must be in YYYY-MM-DD format.");
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new Error(`Not a real calendar date: ${value}`);
  }
  return value;
}

export function assertWeek(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Week must be in YYYY-Www format (for example 2026-W48).");
  }
  const m = WEEK_RE.exec(value);
  if (!m) {
    throw new Error("Week must be in YYYY-Www format (for example 2026-W48).");
  }
  const year = Number(m[1]);
  const weekNum = Number(m[2]);
  if (weekNum < 1 || weekNum > 53) {
    throw new Error(`Invalid week number: ${value}`);
  }
  const monday = isoWeekMonday(year, weekNum);
  if (weekNum === 53) {
    const thursday = new Date(monday.getTime() + 3 * DAY_MS);
    if (thursday.getUTCFullYear() !== year) {
      throw new Error(`Year ${year} does not have a week 53.`);
    }
  }
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  if (monday.getUTCFullYear() < 0 || sunday.getUTCFullYear() > 9999) {
    throw new Error(`Week ${value} is out of range.`);
  }
  return value;
}

export function weekPostId(week: string, id: string): string {
  return id.startsWith(`${week}-`) ? id : `${week}-${id}`;
}

export function getWeekDates(week: string): string[] {
  assertWeek(week);
  const [, yStr, wStr] = WEEK_RE.exec(week)!;
  const monday = isoWeekMonday(Number(yStr), Number(wStr));
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getTime() + i * DAY_MS);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function assertDateInWeek(week: string, date: string): string {
  const w = assertWeek(week);
  const d = assertDate(date);
  if (!getWeekDates(w).includes(d)) {
    throw new Error(`Date ${d} does not belong to week ${w}.`);
  }
  return d;
}
