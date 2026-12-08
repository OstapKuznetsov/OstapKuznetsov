import { describe, it, expect } from "vitest";
import { createHash, createHmac } from "node:crypto";
import { signRequest, TuyaClient, TuyaError } from "../src/tuya";

const env = { TUYA_CLIENT_ID: "cid", TUYA_CLIENT_SECRET: "sec", TUYA_DEVICE_ID: "dev1" };

describe("signRequest", () => {
  it("matches a Node-computed HMAC vector", async () => {
    const a = {
      clientId: "cid", secret: "sec", accessToken: "tok", t: "1700000000000",
      nonce: "abc", method: "POST", path: "/v1.0/devices/dev1/commands", body: '{"commands":[]}',
    };
    const sts = `POST\n${createHash("sha256").update(a.body).digest("hex")}\n\n${a.path}`;
    const expected = createHmac("sha256", "sec")
      .update("cid" + "tok" + a.t + a.nonce + sts).digest("hex").toUpperCase();
    expect(await signRequest(a)).toBe(expected);
  });

  it("uses empty accessToken for token request", async () => {
    const a = { clientId: "cid", secret: "sec", accessToken: "", t: "1", nonce: "n",
      method: "GET", path: "/v1.0/token?grant_type=1", body: "" };
    const sts = `GET\n${createHash("sha256").update("").digest("hex")}\n\n${a.path}`;
    const expected = createHmac("sha256", "sec").update("cid" + "1" + "n" + sts).digest("hex").toUpperCase();
    expect(await signRequest(a)).toBe(expected);
  });
});

type Call = { url: string; init: RequestInit };
function fake(responses: unknown[]) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift();
    return new Response(JSON.stringify(r), { status: 200 });
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const tokenResp = (tok = "T1") => ({ success: true, result: { access_token: tok, expire_time: 7200 } });

describe("TuyaClient", () => {
  it("fetches token then calls device endpoint with headers", async () => {
    const { fn, calls } = fake([tokenResp(), { success: true, result: [{ code: "switch", value: true }] }]);
    const c = new TuyaClient(env, fn);
    const st = await c.getStatus();
    expect(st).toEqual([{ code: "switch", value: true }]);
    expect(calls[0].url).toBe("https://openapi.tuyaeu.com/v1.0/token?grant_type=1");
    expect(calls[1].url).toBe("https://openapi.tuyaeu.com/v1.0/devices/dev1/status");
    const h = calls[1].init.headers as Record<string, string>;
    expect(h.client_id).toBe("cid");
    expect(h.access_token).toBe("T1");
    expect(h.sign_method).toBe("HMAC-SHA256");
    expect(h.sign).toMatch(/^[0-9A-F]{64}$/);
    expect(h.t).toMatch(/^\d+$/);
    expect(h.nonce).toBeTruthy();
    expect((calls[0].init.headers as Record<string, string>).access_token).toBeUndefined();
  });

  it("caches the token across calls", async () => {
    const { fn, calls } = fake([tokenResp(), { success: true, result: [] }, { success: true, result: [] }]);
    const c = new TuyaClient(env, fn);
    await c.getStatus();
    await c.getStatus();
    expect(calls.length).toBe(3);
  });

  it("refetches the token once on 1010 and retries", async () => {
    const { fn, calls } = fake([
      tokenResp("T1"), { success: false, code: 1010, msg: "token invalid" },
      tokenResp("T2"), { success: true, result: [] },
    ]);
    const c = new TuyaClient(env, fn);
    await expect(c.getStatus()).resolves.toEqual([]);
    expect(calls.length).toBe(4);
    expect((calls[3].init.headers as Record<string, string>).access_token).toBe("T2");
  });

  it("throws TuyaError on success:false", async () => {
    const { fn } = fake([tokenResp(), { success: false, code: 2001, msg: "boom" }]);
    const c = new TuyaClient(env, fn);
    await expect(c.getStatus()).rejects.toMatchObject({ name: "TuyaError", code: 2001, message: "boom" });
    expect(new TuyaError(1, "x")).toBeInstanceOf(Error);
  });

  it("getDevice reads online and status in one call", async () => {
    const result = { online: true, status: [{ code: "switch", value: true }] };
    const { fn, calls } = fake([tokenResp(), { success: true, result }]);
    const d = await new TuyaClient(env, fn).getDevice();
    expect(d).toEqual(result);
    expect(calls[1].url).toBe("https://openapi.tuyaeu.com/v1.0/devices/dev1");
  });

  it("getDevice defaults missing status to empty", async () => {
    const { fn } = fake([tokenResp(), { success: true, result: { online: false } }]);
    expect(await new TuyaClient(env, fn).getDevice()).toEqual({ online: false, status: [] });
  });

  it("sendCommands posts body", async () => {
    const { fn, calls } = fake([tokenResp(), { success: true, result: true }]);
    const c = new TuyaClient(env, fn);
    await c.sendCommands([{ code: "switch", value: false }]);
    expect(calls[1].init.method).toBe("POST");
    expect(calls[1].init.body).toBe('{"commands":[{"code":"switch","value":false}]}');
    expect(calls[1].url).toContain("/v1.0/devices/dev1/commands");
  });

  it("getFunctions returns result", async () => {
    const { fn, calls } = fake([tokenResp(), { success: true, result: { functions: [] } }]);
    const c = new TuyaClient(env, fn);
    expect(await c.getFunctions()).toEqual({ functions: [] });
    expect(calls[1].url).toContain("/v1.0/devices/dev1/functions");
  });
});
