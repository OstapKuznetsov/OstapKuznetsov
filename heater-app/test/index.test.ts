import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/index";
import { TuyaError } from "../src/tuya";
import type { Entry } from "../src/schedule";

const PW = "secret";
const env = { APP_PASSWORD: PW, DP_SWITCH: "switch", DP_TEMP_SET: "temp_set", TZ: "UTC" };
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

function setup(opts: { onSend?: () => void | Promise<void>; now?: number; failSend?: boolean; functions?: unknown; failFunctions?: boolean; status?: () => Promise<{ code: string; value: unknown }[]> } = {}) {
  const kv = makeKV();
  const sent: { code: string; value: unknown }[][] = [];
  const state = { now: opts.now ?? T0, failSend: opts.failSend ?? false };
  const client = {
    getStatus: opts.status ?? (async () => [
      { code: "switch", value: true },
      { code: "temp_set", value: 22 },
      { code: "temp_current", value: 19 },
    ]),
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
    expect(await r.json()).toEqual({ on: true, temp: 22, current: 19, online: true });
  });
  it("online false on TuyaError", async () => {
    const r = await setup({ status: async () => { throw new TuyaError(1, "x"); } }).req("/api/state");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ on: false, temp: 0, online: false });
  });
  it("online false on network failure", async () => {
    const r = await setup({ status: async () => { throw new TypeError("fetch failed"); } }).req("/api/state");
    expect(await r.json()).toEqual({ on: false, temp: 0, online: false });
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
