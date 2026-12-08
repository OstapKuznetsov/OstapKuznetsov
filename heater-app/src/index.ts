import { isAuthorized } from "./auth";
import { dueActions, localParts, validateEntry, type Entry, type Timer } from "./schedule";
import { Store, type KVLike } from "./store";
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
}

export interface TuyaClientLike {
  getStatus(): Promise<{ code: string; value: unknown }[]>;
  getFunctions(): Promise<unknown>;
  sendCommands(cmds: { code: string; value: unknown }[]): Promise<void>;
}

export interface Deps {
  client: TuyaClientLike;
  kv: KVLike;
  now: () => number;
  env: { APP_PASSWORD: string; DP_SWITCH: string; DP_TEMP_SET: string; TZ: string };
}

// Temperatures are treated as plain degrees (scale to be confirmed against the device).
const RANGE = { min: 5, max: 35 };
const MINUTE = 60_000;
const CATCH_UP_MINUTES = 5;
const CURRENT_TEMP_CODE = "temp_current";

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
      try {
        const status = await client.getStatus();
        const get = (code: string) => status.find((s) => s.code === code)?.value;
        const on = get(env.DP_SWITCH);
        const temp = get(env.DP_TEMP_SET);
        const current = get(CURRENT_TEMP_CODE);
        return json({
          on: on === true,
          temp: typeof temp === "number" ? temp : 0,
          ...(typeof current === "number" ? { current } : {}),
          online: true,
        });
      } catch {
        return json({ on: false, temp: 0, online: false });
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
      return send([{ code: env.DP_TEMP_SET, value: t }]);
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

  async function scheduled(): Promise<void> {
    const nowMs = now();
    const entries = await store.getEntries();
    let timer = await store.getTimer();
    const lastRun = await store.getLastRun();
    const ids = new Set(entries.map((e) => e.id));
    const before = JSON.stringify(lastRun);
    for (const id of Object.keys(lastRun)) if (!ids.has(id)) delete lastRun[id];

    const minuteStart = nowMs - (nowMs % MINUTE);
    let failed = false;
    for (let i = CATCH_UP_MINUTES - 1; i >= 0; i--) {
      const ts = i === 0 ? nowMs : minuteStart - i * MINUTE;
      const { actions, timerFired } = dueActions(ts, env.TZ, entries, i === 0 ? timer : null, lastRun);
      for (const a of actions) {
        const cmds: { code: string; value: unknown }[] = [{ code: env.DP_SWITCH, value: a.on }];
        if (a.temp !== undefined) cmds.push({ code: env.DP_TEMP_SET, value: a.temp });
        try {
          await client.sendCommands(cmds);
        } catch (e) {
          // Device unreachable: stop here so newer minutes never overtake an unapplied older one.
          console.error(`cron: command for entry ${a.id} failed`, e);
          failed = true;
          break;
        }
        lastRun[a.id] = localKey(ts, env.TZ);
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
  }

  return { fetch, scheduled };
}

function localKey(ts: number, tz: string): string {
  return localParts(ts, tz).key;
}

function fromEnv(env: Env) {
  return createApp({
    client: new TuyaClient(env),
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
