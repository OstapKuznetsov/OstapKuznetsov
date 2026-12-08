import { isAuthorized } from "./auth";
import { addHeatingSample, localDateHour, pruneOld, summarize, SAMPLE_MINUTES } from "./energy";
import { dueActions, localParts, validateEntry, type Entry, type Timer } from "./schedule";
import { Store, type CronIssue, type KVLike } from "./store";
import { TuyaClient } from "./tuya";

export interface Env {
  KV: KVNamespace;
  APP_PASSWORD: string;
  TUYA_CLIENT_ID: string;
  TUYA_CLIENT_SECRET: string;
  TUYA_DEVICE_ID: string;
  DP_SWITCH: string;
  DP_TEMP_SET: string;
  TZ: string;
  TEMP_SCALE?: string;
  TEMP_MIN?: string;
  TEMP_MAX?: string;
  PANEL_WATTS?: string;
}

export interface TuyaClientLike {
  getDevice(): Promise<{ online: boolean; status: { code: string; value: unknown }[] }>;
  getStatus(): Promise<{ code: string; value: unknown }[]>;
  getFunctions(): Promise<unknown>;
  sendCommands(cmds: { code: string; value: unknown }[]): Promise<void>;
}

export interface Deps {
  client: TuyaClientLike;
  kv: KVLike;
  now: () => number;
  env: {
    APP_PASSWORD: string;
    DP_SWITCH: string;
    DP_TEMP_SET: string;
    TZ: string;
    TEMP_SCALE?: string;
    TEMP_MIN?: string;
    TEMP_MAX?: string;
    PANEL_WATTS?: string;
  };
}

function numVar(v: string | undefined, fallback: number, positive = false): number {
  if (v === undefined || v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) && (!positive || n > 0) ? n : fallback;
}
const MINUTE = 60_000;
const CATCH_UP_MINUTES = 5;
const CURRENT_TEMP_CODE = "temp_current";
const WORK_STATE_CODE = "work_state";
const HEATING = "heating";
const ENERGY_KEEP_DAYS = 120;
const MAX_TARIFF = 1000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const err = (status: number, message: string) => json({ error: message }, status);

class BadRequest extends Error {}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  let b: unknown;
  try {
    b = await request.json();
  } catch {
    throw new BadRequest("invalid JSON body");
  }
  if (typeof b !== "object" || b === null || Array.isArray(b)) throw new BadRequest("body must be an object");
  return b as Record<string, unknown>;
}

export function createApp(deps: Deps) {
  const { client, now, env } = deps;
  const store = new Store(deps.kv);
  // The API speaks degrees; the panel speaks degrees * TEMP_SCALE (1 or 10).
  const scale = numVar(env.TEMP_SCALE, 1, true);
  const RANGE = { min: numVar(env.TEMP_MIN, 5), max: numVar(env.TEMP_MAX, 35) };
  const watts = numVar(env.PANEL_WATTS, 600, true);
  const toDevice = (deg: number) => Math.round(deg * scale);
  const fromDevice = (v: number) => Math.round((v / scale) * 2) / 2;

  async function send(cmds: { code: string; value: unknown }[]): Promise<Response> {
    try {
      await client.sendCommands(cmds);
    } catch (e) {
      return err(502, `device command failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    return json({ ok: true });
  }

  async function route(request: Request, path: string): Promise<Response> {
    const m = request.method;
    if (path === "/api/state" && m === "GET") {
      const cronIssue = await store.getCronIssue();
      const base = { min: RANGE.min, max: RANGE.max, cronIssue };
      try {
        const dev = await client.getDevice();
        if (!dev.online) return json({ on: false, temp: 0, online: false, offline: true, ...base });
        const get = (code: string) => dev.status.find((s) => s.code === code)?.value;
        const on = get(env.DP_SWITCH);
        const temp = get(env.DP_TEMP_SET);
        const current = get(CURRENT_TEMP_CODE);
        return json({
          on: on === true,
          temp: typeof temp === "number" ? fromDevice(temp) : 0,
          ...(typeof current === "number" ? { current: fromDevice(current) } : {}),
          online: true,
          ...base,
        });
      } catch (e) {
        return json({ on: false, temp: 0, online: false, error: e instanceof Error ? e.message : String(e), ...base });
      }
    }
    if (path === "/api/debug/status" && m === "GET") {
      try {
        return json(await client.getStatus());
      } catch (e) {
        return err(502, `could not read device status: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (path === "/api/debug/functions" && m === "GET") {
      try {
        return json(await client.getFunctions());
      } catch (e) {
        return err(502, `could not read device functions: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (path === "/api/power" && m === "POST") {
      const b = await readBody(request);
      if (typeof b.on !== "boolean") return err(400, "on must be boolean");
      return send([{ code: env.DP_SWITCH, value: b.on }]);
    }
    if (path === "/api/temp" && m === "POST") {
      const b = await readBody(request);
      const t = b.temp;
      if (typeof t !== "number" || !Number.isFinite(t) || t < RANGE.min || t > RANGE.max)
        return err(400, `temp must be a number in ${RANGE.min}..${RANGE.max}`);
      return send([{ code: env.DP_TEMP_SET, value: toDevice(t) }]);
    }
    if (path === "/api/schedule" && m === "GET") return json(await store.getEntries());
    if (path === "/api/schedule" && m === "PUT") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return err(400, "invalid JSON body");
      }
      if (!Array.isArray(body)) return err(400, "body must be an array of entries");
      const entries: Entry[] = [];
      try {
        for (const x of body) entries.push(validateEntry(x, RANGE));
      } catch (e) {
        return err(400, e instanceof Error ? e.message : "invalid entry");
      }
      if (new Set(entries.map((e) => e.id)).size !== entries.length) return err(400, "entry ids must be unique");
      await store.putEntries(entries);
      const issue = await store.getCronIssue();
      if (issue && !entries.some((e) => e.id === issue.entryId && e.enabled)) await store.putCronIssue(null);
      return json(entries);
    }
    if (path === "/api/timer" && m === "GET") return json(await store.getTimer());
    if (path === "/api/timer" && m === "PUT") {
      const b = await readBody(request);
      const minutes = b.minutes;
      if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0 || minutes > 7 * 24 * 60)
        return err(400, "minutes must be a positive number");
      if (typeof b.on !== "boolean") return err(400, "on must be boolean");
      const timer: Timer = { at: now() + minutes * MINUTE, action: { on: b.on } };
      await store.putTimer(timer);
      return json(timer);
    }
    if (path === "/api/timer" && m === "DELETE") {
      await store.putTimer(null);
      return json({ ok: true });
    }
    if (path === "/api/energy" && m === "GET") {
      const [e, tariff] = await Promise.all([store.getEnergy(), store.getTariff()]);
      return json(summarize(e.days, now(), env.TZ, watts, tariff));
    }
    if (path === "/api/energy/tariff" && m === "PUT") {
      const b = await readBody(request);
      const t = b.tariff;
      if (t !== null && (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t > MAX_TARIFF))
        return err(400, `tariff must be null or a number in 0..${MAX_TARIFF}`);
      await store.putTariff(t);
      return json({ tariff: t });
    }
    return err(404, "not found");
  }

  async function fetch(request: Request): Promise<Response> {
    if (!isAuthorized(request, env.APP_PASSWORD)) return err(401, "unauthorized");
    const path = new URL(request.url).pathname;
    try {
      return await route(request, path);
    } catch (e) {
      if (e instanceof BadRequest) return err(400, e.message);
      return err(500, "internal error");
    }
  }

  async function runSchedule(): Promise<void> {
    const nowMs = now();
    const entries = await store.getEntries();
    let timer = await store.getTimer();
    const lastRun = await store.getLastRun();
    const ids = new Set(entries.map((e) => e.id));
    const before = JSON.stringify(lastRun);
    let issue = await store.getCronIssue();
    const issueBefore = JSON.stringify(issue);
    if (issue && !entries.some((e) => e.id === issue!.entryId && e.enabled)) issue = null;
    for (const id of Object.keys(lastRun)) if (!ids.has(id)) delete lastRun[id];

    const minuteStart = nowMs - (nowMs % MINUTE);
    let failed = false;
    for (let i = CATCH_UP_MINUTES - 1; i >= 0; i--) {
      const ts = i === 0 ? nowMs : minuteStart - i * MINUTE;
      const { actions, timerFired } = dueActions(ts, env.TZ, entries, i === 0 ? timer : null, lastRun);
      for (const a of actions) {
        const cmds: { code: string; value: unknown }[] = [{ code: env.DP_SWITCH, value: a.on }];
        if (a.temp !== undefined) cmds.push({ code: env.DP_TEMP_SET, value: toDevice(a.temp) });
        try {
          await client.sendCommands(cmds);
        } catch (e) {
          // Device unreachable: stop here so newer minutes never overtake an unapplied older one.
          console.error(`cron: command for entry ${a.id} failed`, e);
          failed = true;
          issue = {
            at: nowMs,
            entryId: a.id,
            time: entries.find((x) => x.id === a.id)?.time ?? "",
            on: a.on,
            ...(a.temp !== undefined ? { temp: a.temp } : {}),
            message: e instanceof Error ? e.message : String(e),
          } satisfies CronIssue;
          break;
        }
        lastRun[a.id] = localKey(ts, env.TZ);
        if (issue && issue.entryId === a.id) issue = null;
      }
      if (failed) break;
      if (timerFired && timer) {
        try {
          await client.sendCommands([{ code: env.DP_SWITCH, value: timer.action.on }]);
          // Re-read so a timer set during this run is not cleared.
          const cur = await store.getTimer();
          if (cur && cur.at === timer.at) await store.putTimer(null);
          timer = null;
        } catch (e) {
          console.error("cron: timer command failed", e);
          failed = true;
        }
      }
    }
    if (JSON.stringify(lastRun) !== before) await store.putLastRun(lastRun);
    if (JSON.stringify(issue) !== issueBefore) await store.putCronIssue(issue);
  }

  // Once per 5-minute slot: ask Tuya whether the panel is heating and book 5 minutes if so.
  // Independent of the schedule: any failure here is logged and never affects commands.
  async function sampleEnergy(): Promise<void> {
    try {
      const nowMs = now();
      const { date, hour } = localDateHour(nowMs, env.TZ);
      const minute = Number(localParts(nowMs, env.TZ).time.slice(3, 5));
      const slot = `${date} ${String(hour).padStart(2, "0")}:${String(minute - (minute % SAMPLE_MINUTES)).padStart(2, "0")}`;
      const cur = await store.getEnergy();
      if (cur.last === slot) return;
      const dev = await client.getDevice(); // throws on a Tuya error: the slot stays unmarked and is retried next minute
      const heating = dev.online && dev.status.find((s) => s.code === WORK_STATE_CODE)?.value === HEATING;
      const days = heating ? addHeatingSample(cur.days, date, hour, SAMPLE_MINUTES) : cur.days;
      await store.putEnergy({ days: pruneOld(days, nowMs, env.TZ, ENERGY_KEEP_DAYS), last: slot });
    } catch (e) {
      console.error("energy sample failed", e);
    }
  }

  async function scheduled(): Promise<void> {
    try {
      await runSchedule();
    } finally {
      await sampleEnergy();
    }
  }

  return { fetch, scheduled };
}

function localKey(ts: number, tz: string): string {
  return localParts(ts, tz).key;
}

// Module-scope cache so a warm isolate reuses the Tuya access token across requests and cron runs.
let cached: { key: string; client: TuyaClient } | null = null;

function clientFor(env: Env): TuyaClient {
  const key = `${env.TUYA_CLIENT_ID}\n${env.TUYA_CLIENT_SECRET}\n${env.TUYA_DEVICE_ID}`;
  if (!cached || cached.key !== key) cached = { key, client: new TuyaClient(env) };
  return cached.client;
}

function fromEnv(env: Env) {
  return createApp({
    client: clientFor(env),
    kv: env.KV,
    now: () => Date.now(),
    env,
  });
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return fromEnv(env).fetch(request);
  },
  scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    return fromEnv(env).scheduled();
  },
};
