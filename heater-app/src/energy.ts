import { localParts } from "./schedule";

/** Heating minutes per local hour, keyed by local date "YYYY-MM-DD". */
export type EnergyData = Record<string, number[]>;
export type Totals = { minutes: number; kwh: number; cost: number | null };
export type EnergySummary = {
  watts: number;
  tariff: number | null;
  perHour: number | null;
  today: Totals;
  month: Totals;
  days: (Totals & { date: string })[];
};

export const SAMPLE_MINUTES = 5;

export function addHeatingSample(data: EnergyData, date: string, hour: number, minutes: number): EnergyData {
  const hours = (data[date] ?? Array(24).fill(0)).slice();
  hours[hour] = (hours[hour] ?? 0) + minutes;
  return { ...data, [date]: hours };
}

function shiftDate(date: string, deltaDays: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function localDateHour(ts: number, tz: string): { date: string; hour: number } {
  const p = localParts(ts, tz);
  return { date: p.key.slice(0, 10), hour: Number(p.time.slice(0, 2)) };
}

export function pruneOld(data: EnergyData, nowMs: number, tz: string, keepDays: number): EnergyData {
  const oldest = shiftDate(localDateHour(nowMs, tz).date, -keepDays);
  return Object.fromEntries(Object.entries(data).filter(([date]) => date >= oldest));
}

export function summarize(data: EnergyData, nowMs: number, tz: string, watts: number, tariff: number | null): EnergySummary {
  const kw = watts / 1000;
  const totals = (minutes: number): Totals => {
    const kwh = (minutes / 60) * kw;
    return { minutes, kwh, cost: tariff === null ? null : kwh * tariff };
  };
  const sum = (date: string) => (data[date] ?? []).reduce((a, b) => a + b, 0);
  const today = localDateHour(nowMs, tz).date;
  const month = today.slice(0, 7);
  const monthMinutes = Object.keys(data)
    .filter((d) => d.startsWith(month) && d <= today)
    .reduce((a, d) => a + sum(d), 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(today, -i);
    return { date, ...totals(sum(date)) };
  });
  return {
    watts,
    tariff,
    perHour: tariff === null ? null : kw * tariff,
    today: totals(sum(today)),
    month: totals(monthMinutes),
    days,
  };
}
