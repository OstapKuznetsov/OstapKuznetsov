import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/index";
import { TuyaError } from "../src/tuya";
import type { Entry } from "../src/schedule";

const PW = "secret";
const baseEnv: { APP_PASSWORD: string; DP_SWITCH: string; DP_TEMP_SET: string; TZ: string; TEMP_SCALE?: string; TEMP_MIN?: string; TEMP_MAX?: string; PANEL_WATTS?: string } = { APP_PASSWORD: PW, DP_SWITCH: "switch", DP_TEMP_SET: "temp_set", TZ: "UTC" };
type Dev = { online: boolean; status: { code: string; value: unknown }[] };
const T0 = Date.UTC(2026, 0, 5, 7, 0, 0); // Monday 07:00 UTC

function makeKV() {
  const m = new Map<string, string>();
  return {
    m,
    get: async (k: string) => m.get(k) ?? null,
    put: async (k: string, v: string) => void m.set(k, v),
    delete: async (k: string) => void m.delete(k),
  };
}

function setup(opts: { onSend?: () => void | Promise<void>; now?: number; failSend?: boolean; functions?: unknown; failFunctions?: boolean; device?: () => Promise<Dev>; envExtra?: Partial<typeof baseEnv> } = {}) {
  const env = { ...baseEnv, ...opts.envExtra };
  const kv = makeKV();
  const sent: { code: string; value: unknown }[][] = [];
  const state = { now: opts.now ?? T0, failSend: opts.failSend ?? false };
  const client = {
    getDevice: opts.device ?? (async () => ({
      online: true,
      status: [
        { code: "switch", value: true },
        { code: "temp_set", value: 22 },
        { code: "temp_current", value: 19 },
      ],
    })),
    getStatus: async () => [{ code: "switch", value: true }, { code: "temp_set", value: 220 }],
    getFunctions: async () => {
      if (opts.failFunctions) throw new TuyaError(1, "nope");
      return opts.functions ?? { result: { functions: [{ code: "switch" }] } };
    },
    sendCommands: async (c: { code: string; value: unknown }[]) => {
      sent.push(c);
      await opts.onSend?.();
      if (state.failSend) throw new TuyaError(1, "boom");
    },
  };
  const app = createApp({ client, kv, now: () => state.now, env });
  const req = (path: string, init: RequestInit = {}, auth = true) =>
    app.fetch(
      new Request("https://x" + path, {
        ...init,
        headers: { ...(auth ? { Authorization: `Bearer ${PW}` } : {}), "Content-Type": "application/json" },
      }),
    );
  return { kv, sent, state, app, req };
}

const entry = (o: Partial<Entry> = {}): Entry => ({
  id: "a",
  days: [1],
  time: "07:00",
  action: { on: true, temp: 24 },
  enabled: true,
  ...o,
});

describe("auth", () => {
  it("401 without auth on every route", async () => {
    const { req, sent } = setup();
    for (const [m, p] of [["GET", "/api/state"], ["POST", "/api/power"], ["POST", "/api/temp"], ["GET", "/api/schedule"], ["PUT", "/api/timer"], ["GET", "/nope"]]) {
      const r = await req(p, { method: m, body: m === "GET" ? undefined : "{}" }, false);
      expect(r.status).toBe(401);
    }
    expect(sent).toHaveLength(0);
  });
  it("404 json for unknown path when authed", async () => {
    const r = await setup().req("/api/zzz");
    expect(r.status).toBe(404);
    expect(await r.json()).toHaveProperty("error");
  });
});

describe("debug functions", () => {
  it("401 without auth", async () => {
    const r = await setup().req("/api/debug/functions", {}, false);
    expect(r.status).toBe(401);
  });
  it("returns the client's functions", async () => {
    const functions = { result: { functions: [{ code: "temp_set" }] } };
    const r = await setup({ functions }).req("/api/debug/functions");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(functions);
  });
  it("502 on TuyaError", async () => {
    const r = await setup({ failFunctions: true }).req("/api/debug/functions");
    expect(r.status).toBe(502);
    expect(await r.json()).toHaveProperty("error");
  });
});

describe("commands", () => {
  it("power sends switch dp", async () => {
    const { req, sent } = setup();
    const r = await req("/api/power", { method: "POST", body: JSON.stringify({ on: true }) });
    expect(r.status).toBe(200);
    expect(sent).toEqual([[{ code: "switch", value: true }]]);
  });
  it("power rejects non-boolean", async () => {
    const { req, sent } = setup();
    const r = await req("/api/power", { method: "POST", body: JSON.stringify({ on: "yes" }) });
    expect(r.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  it.each(["abc", 99, 4, null, Infinity])("temp %s -> 400 and no Tuya call", async (t) => {
    const { req, sent } = setup();
    const r = await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: t }) });
    expect(r.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  it("temp valid sends temp_set", async () => {
    const { req, sent } = setup();
    const r = await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: 21 }) });
    expect(r.status).toBe(200);
    expect(sent).toEqual([[{ code: "temp_set", value: 21 }]]);
  });
  it("invalid json -> 400", async () => {
    const r = await setup().req("/api/temp", { method: "POST", body: "{" });
    expect(r.status).toBe(400);
  });
  it("tuya failure -> 502", async () => {
    const { req } = setup({ failSend: true });
    const r = await req("/api/power", { method: "POST", body: JSON.stringify({ on: false }) });
    expect(r.status).toBe(502);
    expect(await r.json()).toHaveProperty("error");
  });
});

describe("state", () => {
  it("maps status", async () => {
    const r = await setup().req("/api/state");
    expect(await r.json()).toEqual({ on: true, temp: 22, current: 19, online: true, min: 5, max: 35, cronIssue: null });
  });
  it("offline panel -> offline:true, not an error", async () => {
    const r = await setup({ device: async () => ({ online: false, status: [{ code: "switch", value: true }] }) }).req("/api/state");
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b).toMatchObject({ online: false, offline: true });
    expect(b).not.toHaveProperty("error");
  });
  it("TuyaError -> online false with error message", async () => {
    const r = await setup({ device: async () => { throw new TuyaError(1106, "permission deny"); } }).req("/api/state");
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b).toMatchObject({ online: false, error: "permission deny" });
    expect(b).not.toHaveProperty("offline");
  });
  it("network exception -> error message", async () => {
    const r = await setup({ device: async () => { throw new TypeError("fetch failed"); } }).req("/api/state");
    expect(await r.json()).toMatchObject({ online: false, error: "fetch failed" });
  });
  it("exposes configured temperature range", async () => {
    const b = await (await setup({ envExtra: { TEMP_MIN: "10", TEMP_MAX: "30" } }).req("/api/state")).json();
    expect(b).toMatchObject({ min: 10, max: 30 });
  });
});

describe("temperature scale", () => {
  const dev10 = async () => ({ online: true, status: [{ code: "switch", value: true }, { code: "temp_set", value: 215 }, { code: "temp_current", value: 193 }] });
  it("scale 10: state divides, rounds to 0.5", async () => {
    const b = await (await setup({ device: dev10, envExtra: { TEMP_SCALE: "10" } }).req("/api/state")).json();
    expect(b).toMatchObject({ temp: 21.5, current: 19.5 });
  });
  it("scale 1 is the default", async () => {
    const b = await (await setup().req("/api/state")).json();
    expect(b).toMatchObject({ temp: 22, current: 19 });
  });
  it("scale 10: /api/temp multiplies, validation stays in degrees", async () => {
    const { req, sent } = setup({ envExtra: { TEMP_SCALE: "10" } });
    expect((await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: 21.5 }) })).status).toBe(200);
    expect(sent).toEqual([[{ code: "temp_set", value: 215 }]]);
    expect((await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: 200 }) })).status).toBe(400);
    expect(sent).toHaveLength(1);
  });
  it("scale 10: cron multiplies entry temp", async () => {
    const { req, app, sent } = setup({ envExtra: { TEMP_SCALE: "10" } });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(sent).toEqual([[{ code: "switch", value: true }, { code: "temp_set", value: 240 }]]);
  });
  it("custom range validates /api/temp and entries", async () => {
    const { req } = setup({ envExtra: { TEMP_MIN: "10", TEMP_MAX: "30" } });
    expect((await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: 8 }) })).status).toBe(400);
    expect((await req("/api/temp", { method: "POST", body: JSON.stringify({ temp: 30 }) })).status).toBe(200);
    expect((await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry({ action: { on: true, temp: 31 } })]) })).status).toBe(400);
  });
});

describe("debug status", () => {
  it("401 without auth", async () => {
    expect((await setup().req("/api/debug/status", {}, false)).status).toBe(401);
  });
  it("returns raw status unscaled", async () => {
    const r = await setup({ envExtra: { TEMP_SCALE: "10" } }).req("/api/debug/status");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual([{ code: "switch", value: true }, { code: "temp_set", value: 220 }]);
  });
});

describe("schedule and timer api", () => {
  it("PUT/GET schedule, rejects invalid without storing", async () => {
    const { req, kv } = setup();
    expect((await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry({ time: "7am" })]) })).status).toBe(400);
    expect((await req("/api/schedule", { method: "PUT", body: JSON.stringify({}) })).status).toBe(400);
    expect(kv.m.has("entries")).toBe(false);
    expect((await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) })).status).toBe(200);
    expect(await (await req("/api/schedule")).json()).toEqual([entry()]);
  });
  it("rejects out of range entry temp", async () => {
    const r = await setup().req("/api/schedule", { method: "PUT", body: JSON.stringify([entry({ action: { on: true, temp: 99 } })]) });
    expect(r.status).toBe(400);
  });
  it("timer PUT/GET/DELETE", async () => {
    const { req } = setup();
    expect(await (await req("/api/timer")).json()).toBeNull();
    expect((await req("/api/timer", { method: "PUT", body: JSON.stringify({ minutes: 0, on: false }) })).status).toBe(400);
    expect((await req("/api/timer", { method: "PUT", body: JSON.stringify({ minutes: 30, on: false }) })).status).toBe(200);
    expect(await (await req("/api/timer")).json()).toEqual({ at: T0 + 30 * 60000, action: { on: false } });
    expect((await req("/api/timer", { method: "DELETE" })).status).toBe(200);
    expect(await (await req("/api/timer")).json()).toBeNull();
  });
});

describe("cron", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it("never replays a stale on after off was applied", async () => {
    const { req, app, sent, state } = setup({ failSend: true });
    const on = entry({ id: "on", time: "07:00", action: { on: true } });
    const off = entry({ id: "off", time: "07:02", action: { on: false } });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([on, off]) });
    await app.scheduled(); // 07:00 fails
    state.now = T0 + 6 * 60000; // device back; on@07:00 is outside the window
    state.failSend = false;
    await app.scheduled();
    state.now = T0 + 7 * 60000;
    await app.scheduled();
    expect(sent.at(-1)).toEqual([{ code: "switch", value: false }]);
    expect(sent.slice(1)).toEqual([[{ code: "switch", value: false }]]);
  });
  it("retries older entries before newer ones, so the last command is off", async () => {
    const { req, app, sent, state } = setup({ failSend: true });
    const on = entry({ id: "on", time: "07:00", action: { on: true } });
    const off = entry({ id: "off", time: "07:02", action: { on: false } });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([on, off]) });
    await app.scheduled();
    state.now = T0 + 1 * 60000;
    await app.scheduled(); // still failing
    state.failSend = false;
    state.now = T0 + 3 * 60000;
    await app.scheduled();
    state.now = T0 + 4 * 60000;
    await app.scheduled();
    const vals = sent.slice(2).map((c) => c[0].value);
    expect(vals).toEqual([true, false]);
  });
  it("a failure stops newer minutes in the same tick", async () => {
    const { req, app, sent, state } = setup({ failSend: true });
    const on = entry({ id: "on", time: "07:00", action: { on: true } });
    const off = entry({ id: "off", time: "07:02", action: { on: false } });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([on, off]) });
    state.now = T0 + 3 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(1);
  });
  it("does not clear a timer replaced while the old one fires", async () => {
    let swap: (() => void) | undefined;
    const { req, app, state, kv } = setup({ onSend: () => swap?.() });
    await req("/api/timer", { method: "PUT", body: JSON.stringify({ minutes: 1, on: false }) });
    state.now = T0 + 2 * 60000;
    const fresh = { at: T0 + 99 * 60000, action: { on: true } };
    swap = () => void kv.m.set("timer", JSON.stringify(fresh));
    await app.scheduled();
    expect(JSON.parse(kv.m.get("timer")!)).toEqual(fresh);
  });
  it("logs failed cron sends", async () => {
    const { req, app } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(console.error).toHaveBeenCalled();
  });
  it("applies due entry once; second run in same minute does nothing", async () => {
    const { req, app, sent } = setup();
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(sent).toEqual([[{ code: "switch", value: true }, { code: "temp_set", value: 24 }]]);
    await app.scheduled();
    expect(sent).toHaveLength(1);
  });
  it("cron 3 minutes late still applies once; second run does not repeat", async () => {
    const { req, app, sent, state } = setup();
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    state.now = T0 + 3 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(1);
    state.now = T0 + 4 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(1);
  });
  it("does not apply an entry older than 5 minutes", async () => {
    const { req, app, sent, state } = setup();
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    state.now = T0 + 5 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(0);
  });
  it("failed send leaves lastRun unset and retries next minute", async () => {
    const { req, app, sent, state, kv } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(sent).toHaveLength(1);
    expect(JSON.parse(kv.m.get("lastRun") ?? "{}")).toEqual({});
    state.failSend = false;
    state.now = T0 + 60000;
    await app.scheduled();
    expect(sent).toHaveLength(2);
    expect(JSON.parse(kv.m.get("lastRun")!)).toEqual({ a: "2026-01-05 07:00" });
    state.now = T0 + 2 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(2);
  });
  it("prunes lastRun for removed entries", async () => {
    const { req, app, kv } = setup();
    kv.m.set("lastRun", JSON.stringify({ gone: "k", a: "k" }));
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(Object.keys(JSON.parse(kv.m.get("lastRun")!))).toEqual(["a"]);
  });
  it("timer fires and is cleared", async () => {
    const { req, app, sent, state, kv } = setup();
    await req("/api/timer", { method: "PUT", body: JSON.stringify({ minutes: 10, on: false }) });
    state.now = T0 + 9 * 60000;
    await app.scheduled();
    expect(sent).toHaveLength(0);
    state.now = T0 + 10 * 60000;
    await app.scheduled();
    expect(sent).toEqual([[{ code: "switch", value: false }]]);
    expect(kv.m.has("timer")).toBe(false);
    await app.scheduled();
    expect(sent).toHaveLength(1);
  });
  it("timer kept when send fails", async () => {
    const { req, app, state, kv } = setup({ failSend: true });
    await req("/api/timer", { method: "PUT", body: JSON.stringify({ minutes: 1, on: true }) });
    state.now = T0 + 2 * 60000;
    await app.scheduled();
    expect(kv.m.has("timer")).toBe(true);
  });
});

describe("cron issue", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const issueOf = async (req: ReturnType<typeof setup>["req"]) => ((await (await req("/api/state")).json()) as { cronIssue: any }).cronIssue;

  it("failure past the retry window leaves a stored issue visible in /api/state", async () => {
    const { req, app, state, kv } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    for (let i = 0; i <= 6; i++) {
      state.now = T0 + i * 60000;
      await app.scheduled();
    }
    const issue = await issueOf(req);
    expect(issue).toMatchObject({ entryId: "a", time: "07:00", on: true, temp: 24, message: "boom" });
    expect(typeof issue.at).toBe("number");
    expect(kv.m.has("cronIssue")).toBe(true);
  });
  it("later success of that entry clears it", async () => {
    const { req, app, state, kv } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(await issueOf(req)).not.toBeNull();
    state.failSend = false;
    state.now = T0 + 60000;
    await app.scheduled();
    expect(await issueOf(req)).toBeNull();
    expect(kv.m.has("cronIssue")).toBe(false);
  });
  it("unchanged issue does not rewrite KV", async () => {
    const { req, app, kv } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    const put = vi.spyOn(kv, "put");
    await app.scheduled();
    expect(put.mock.calls.filter((c) => c[0] === "cronIssue")).toHaveLength(0);
  });
  it("deleting or disabling the entry clears it", async () => {
    for (const next of [[], [entry({ enabled: false })]]) {
      const { req, app, kv } = setup({ failSend: true });
      await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
      await app.scheduled();
      expect(kv.m.has("cronIssue")).toBe(true);
      await req("/api/schedule", { method: "PUT", body: JSON.stringify(next) });
      expect(await issueOf(req)).toBeNull();
    }
  });
  it("a different entry succeeding does not clear it", async () => {
    const { req, app, state } = setup({ failSend: true });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry(), entry({ id: "b", time: "07:10" })]) });
    await app.scheduled();
    state.failSend = false;
    state.now = T0 + 10 * 60000;
    await app.scheduled();
    expect((await issueOf(req)).entryId).toBe("a");
  });
});

describe("client reuse", () => {
  it("two requests through the default export request one token", async () => {
    const worker = (await import("../src/index")).default;
    let tokenCalls = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/token")) {
        tokenCalls++;
        return new Response(JSON.stringify({ success: true, result: { access_token: "T", expire_time: 7200 } }));
      }
      return new Response(JSON.stringify({ success: true, result: { online: true, status: [] } }));
    });
    const kv = makeKV();
    const e = { KV: kv, APP_PASSWORD: PW, TUYA_CLIENT_ID: "reuse-id", TUYA_CLIENT_SECRET: "s", TUYA_DEVICE_ID: "d", DP_SWITCH: "switch", DP_TEMP_SET: "temp_set", TZ: "UTC" } as never;
    const mk = () => new Request("https://x/api/state", { headers: { Authorization: `Bearer ${PW}` } });
    await worker.fetch(mk(), e);
    await worker.fetch(mk(), e);
    vi.unstubAllGlobals();
    expect(tokenCalls).toBe(1);
  });
});

describe("energy", () => {
  const dev = (state: string | null, online = true) => async (): Promise<Dev> => ({
    online,
    status: state === null ? [] : [{ code: "work_state", value: state }],
  });
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); });
  const energy = async (req: ReturnType<typeof setup>["req"]) => (await req("/api/energy")).json() as Promise<any>;

  it("401 without auth", async () => {
    const { req } = setup();
    expect((await req("/api/energy", {}, false)).status).toBe(401);
    expect((await req("/api/energy/tariff", { method: "PUT", body: "{}" }, false)).status).toBe(401);
  });

  it("empty data: zeros, no tariff, default 600 W; PANEL_WATTS overrides", async () => {
    const a = await energy(setup().req);
    expect(a).toMatchObject({ watts: 600, tariff: null, perHour: null });
    expect(a.today.minutes).toBe(0);
    expect(a.days).toHaveLength(7);
    expect((await energy(setup({ envExtra: { PANEL_WATTS: "1000" } }).req)).watts).toBe(1000);
    expect((await energy(setup({ envExtra: { PANEL_WATTS: "abc" } }).req)).watts).toBe(600);
  });

  it("tariff: store, return per-hour cost, validate, clear", async () => {
    const { req } = setup();
    const put = (body: unknown) => req("/api/energy/tariff", { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) });
    expect((await put({ tariff: 1.2 })).status).toBe(200);
    const a = await energy(req);
    expect(a.tariff).toBe(1.2);
    expect(a.perHour).toBeCloseTo(0.72, 5);
    for (const bad of [{ tariff: "abc" }, { tariff: -1 }, { tariff: 5000 }, '{"tariff":1e999}', {}]) {
      expect((await put(bad)).status).toBe(400);
    }
    expect((await energy(req)).tariff).toBe(1.2);
    expect((await put({ tariff: null })).status).toBe(200);
    expect((await energy(req)).tariff).toBeNull();
  });

  it("cron counts a heating sample as 5 minutes, once per 5-minute slot", async () => {
    let calls = 0;
    const { app, req, state } = setup({ device: async () => { calls++; return dev("heating")(); } });
    await app.scheduled();
    expect((await energy(req)).today.minutes).toBe(5);
    state.now += 60_000; // same slot (07:01)
    await app.scheduled();
    expect((await energy(req)).today.minutes).toBe(5);
    expect(calls).toBe(1);
    state.now += 4 * 60_000; // next slot (07:05)
    await app.scheduled();
    expect((await energy(req)).today.minutes).toBe(10);
    expect((await energy(req)).today.kwh).toBeCloseTo((10 / 60) * 0.6, 5);
  });

  it("standby and offline are not counted, but the slot is still marked as sampled", async () => {
    let calls = 0;
    for (const d of [dev("standby"), dev("heating", false), dev(null)]) {
      calls = 0;
      const { app, req, state } = setup({ device: async () => { calls++; return d(); } });
      await app.scheduled();
      state.now += 60_000;
      await app.scheduled();
      expect((await energy(req)).today.minutes).toBe(0);
      expect(calls).toBe(1);
    }
  });

  it("a Tuya error does not mark the slot: the next minute retries and counts", async () => {
    let fail = true;
    const { app, req, state } = setup({ device: async () => { if (fail) throw new TuyaError(1, "down"); return dev("heating")(); } });
    await app.scheduled();
    expect((await energy(req)).today.minutes).toBe(0);
    fail = false;
    state.now += 60_000;
    await app.scheduled();
    expect((await energy(req)).today.minutes).toBe(5);
  });

  it("a failing sample never blocks scheduled commands", async () => {
    const { app, req, sent } = setup({ device: async () => { throw new Error("network"); } });
    await req("/api/schedule", { method: "PUT", body: JSON.stringify([entry()]) });
    await app.scheduled();
    expect(sent).toHaveLength(1);
  });

  it("books minutes into the local hour of the sample", async () => {
    const { app, kv } = setup({ device: dev("heating") });
    await app.scheduled();
    const stored = JSON.parse(kv.m.get("energy")!);
    expect(stored.days["2026-01-05"][7]).toBe(5);
  });
});
