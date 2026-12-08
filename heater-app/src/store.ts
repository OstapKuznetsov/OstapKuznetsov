import type { EnergyData } from "./energy";
import type { Entry, Timer } from "./schedule";

export type CronIssue = { at: number; entryId: string; time: string; on: boolean; temp?: number; message: string };

export type EnergyBlob = { days: EnergyData; last: string };

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

async function readJson<T>(kv: KVLike, key: string, fallback: T): Promise<T> {
  const raw = await kv.get(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class Store {
  constructor(private kv: KVLike) {}

  getEntries(): Promise<Entry[]> {
    return readJson<Entry[]>(this.kv, "entries", []);
  }
  putEntries(entries: Entry[]): Promise<void> {
    return this.kv.put("entries", JSON.stringify(entries));
  }
  getTimer(): Promise<Timer> {
    return readJson<Timer>(this.kv, "timer", null);
  }
  async putTimer(timer: Timer): Promise<void> {
    if (timer === null) await this.kv.delete("timer");
    else await this.kv.put("timer", JSON.stringify(timer));
  }
  getLastRun(): Promise<Record<string, string>> {
    return readJson<Record<string, string>>(this.kv, "lastRun", {});
  }
  putLastRun(lastRun: Record<string, string>): Promise<void> {
    return this.kv.put("lastRun", JSON.stringify(lastRun));
  }
  getCronIssue(): Promise<CronIssue | null> {
    return readJson<CronIssue | null>(this.kv, "cronIssue", null);
  }
  async putCronIssue(issue: CronIssue | null): Promise<void> {
    if (issue === null) await this.kv.delete("cronIssue");
    else await this.kv.put("cronIssue", JSON.stringify(issue));
  }
  async getEnergy(): Promise<EnergyBlob> {
    const e = await readJson<Partial<EnergyBlob> | null>(this.kv, "energy", null);
    return { days: e?.days && typeof e.days === "object" ? e.days : {}, last: typeof e?.last === "string" ? e.last : "" };
  }
  putEnergy(e: EnergyBlob): Promise<void> {
    return this.kv.put("energy", JSON.stringify(e));
  }
  async getTariff(): Promise<number | null> {
    const s = await readJson<{ tariff?: unknown } | null>(this.kv, "energySettings", null);
    return typeof s?.tariff === "number" && Number.isFinite(s.tariff) ? s.tariff : null;
  }
  putTariff(tariff: number | null): Promise<void> {
    return this.kv.put("energySettings", JSON.stringify({ tariff }));
  }
}
