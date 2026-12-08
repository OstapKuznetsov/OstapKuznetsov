const BASE_URL = "https://openapi.tuyaeu.com";
const TOKEN_PATH = "/v1.0/token?grant_type=1";
const TOKEN_INVALID = 1010;
const EXPIRY_MARGIN_MS = 60_000;

const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}

export async function signRequest(a: {
  clientId: string;
  secret: string;
  accessToken: string;
  t: string;
  nonce: string;
  method: string;
  path: string;
  body: string;
}): Promise<string> {
  const stringToSign = `${a.method}\n${await sha256Hex(a.body)}\n\n${a.path}`;
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(a.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(a.clientId + a.accessToken + a.t + a.nonce + stringToSign),
  );
  return hex(sig).toUpperCase();
}

export class TuyaError extends Error {
  constructor(
    public code: number | string | undefined,
    msg: string,
  ) {
    super(msg);
    this.name = "TuyaError";
  }
}

export interface TuyaEnv {
  TUYA_CLIENT_ID: string;
  TUYA_CLIENT_SECRET: string;
  TUYA_DEVICE_ID: string;
}

interface TuyaResponse<T = unknown> {
  success: boolean;
  result?: T;
  code?: number;
  msg?: string;
}

export class TuyaClient {
  private token: string | null = null;
  private tokenExpiresAt = 0;

  constructor(
    private env: TuyaEnv,
    private fetchFn: typeof fetch = (...args) => globalThis.fetch(...args),
  ) {}

  private async call<T>(
    method: string,
    path: string,
    accessToken: string,
    bodyObj?: unknown,
  ): Promise<TuyaResponse<T>> {
    const body = bodyObj === undefined ? "" : JSON.stringify(bodyObj);
    const t = String(Date.now());
    const nonce = crypto.randomUUID();
    const sign = await signRequest({
      clientId: this.env.TUYA_CLIENT_ID,
      secret: this.env.TUYA_CLIENT_SECRET,
      accessToken,
      t,
      nonce,
      method,
      path,
      body,
    });
    const headers: Record<string, string> = {
      client_id: this.env.TUYA_CLIENT_ID,
      sign,
      t,
      nonce,
      sign_method: "HMAC-SHA256",
    };
    if (accessToken) headers.access_token = accessToken;
    if (body) headers["Content-Type"] = "application/json";
    const res = await this.fetchFn(BASE_URL + path, {
      method,
      headers,
      ...(body ? { body } : {}),
    });
    return (await res.json()) as TuyaResponse<T>;
  }

  private async getToken(force = false): Promise<string> {
    if (!force && this.token && Date.now() < this.tokenExpiresAt) return this.token;
    const r = await this.call<{ access_token: string; expire_time: number }>("GET", TOKEN_PATH, "");
    if (!r.success || !r.result) throw new TuyaError(r.code, r.msg ?? "token request failed");
    this.token = r.result.access_token;
    this.tokenExpiresAt = Date.now() + r.result.expire_time * 1000 - EXPIRY_MARGIN_MS;
    return this.token;
  }

  private async request<T>(method: string, path: string, bodyObj?: unknown): Promise<T> {
    let r = await this.call<T>(method, path, await this.getToken(), bodyObj);
    if (!r.success && r.code === TOKEN_INVALID) {
      r = await this.call<T>(method, path, await this.getToken(true), bodyObj);
    }
    if (!r.success) throw new TuyaError(r.code, r.msg ?? "tuya request failed");
    return r.result as T;
  }

  private get devicePath(): string {
    return `/v1.0/devices/${this.env.TUYA_DEVICE_ID}`;
  }

  getStatus(): Promise<{ code: string; value: unknown }[]> {
    return this.request("GET", `${this.devicePath}/status`);
  }

  async getDevice(): Promise<{ online: boolean; status: { code: string; value: unknown }[] }> {
    const r = await this.request<{ online?: boolean; status?: { code: string; value: unknown }[] }>(
      "GET",
      this.devicePath,
    );
    return { online: r?.online === true, status: Array.isArray(r?.status) ? r.status : [] };
  }

  async sendCommands(cmds: { code: string; value: unknown }[]): Promise<void> {
    await this.request("POST", `${this.devicePath}/commands`, { commands: cmds });
  }

  getFunctions(): Promise<unknown> {
    return this.request("GET", `${this.devicePath}/functions`);
  }
}
