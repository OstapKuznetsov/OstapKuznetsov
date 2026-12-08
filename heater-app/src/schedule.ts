export type Entry = {
  id: string;
  days: number[]; // 0=Sun..6=Sat
  time: string; // "HH:MM"
  action: { on: boolean; temp?: number };
  enabled: boolean;
};
export type Timer = { at: number; action: { on: boolean } } | null;

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function localParts(nowMs: number, tz: string): { day: number; time: string; key: string } {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(nowMs))) p[part.type] = part.value;
  const hour = p.hour === "24" ? "00" : p.hour;
  const time = `${hour}:${p.minute}`;
  return { day: WEEKDAYS[p.weekday], time, key: `${p.year}-${p.month}-${p.day} ${time}` };
}

export function dueActions(
  nowMs: number,
  tz: string,
  entries: Entry[],
  timer: Timer,
  lastRun: Record<string, string>,
): { actions: { id: string; on: boolean; temp?: number }[]; timerFired: boolean } {
  const { day, time, key } = localParts(nowMs, tz);
  const actions: { id: string; on: boolean; temp?: number }[] = [];
  for (const e of entries) {
    if (!e.enabled || !e.days.includes(day) || e.time !== time || lastRun[e.id] === key) continue;
    const a: { id: string; on: boolean; temp?: number } = { id: e.id, on: e.action.on };
    if (e.action.temp !== undefined) a.temp = e.action.temp;
    actions.push(a);
  }
  return { actions, timerFired: timer !== null && nowMs >= timer.at };
}

export function validateEntry(x: unknown, range: { min: number; max: number }): Entry {
  if (typeof x !== "object" || x === null) throw new Error("entry must be an object");
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || o.id === "") throw new Error("id must be a non-empty string");
  if (typeof o.enabled !== "boolean") throw new Error("enabled must be boolean");
  if (typeof o.time !== "string" || !TIME_RE.test(o.time)) throw new Error("time must be HH:MM");
  if (
    !Array.isArray(o.days) ||
    o.days.length === 0 ||
    !o.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  )
    throw new Error("days must be a non-empty array of integers 0-6");
  const a = o.action as Record<string, unknown> | null;
  if (typeof a !== "object" || a === null || typeof a.on !== "boolean")
    throw new Error("action.on must be boolean");
  const action: { on: boolean; temp?: number } = { on: a.on };
  if (a.temp !== undefined) {
    if (typeof a.temp !== "number" || !Number.isFinite(a.temp) || a.temp < range.min || a.temp > range.max)
      throw new Error(`temp must be a number in ${range.min}..${range.max}`);
    action.temp = a.temp;
  }
  return { id: o.id, days: [...(o.days as number[])], time: o.time, action, enabled: o.enabled };
}
