# Heater Control PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A black, phone-installable web app that controls a KEPLAND IHP-600W1 panel (on/off, target temperature, timer, weekly schedule) through the Tuya Cloud API.

**Architecture:** One Cloudflare Worker serves the static PWA, exposes a small JSON API protected by a shared password, talks to Tuya Cloud (signed requests), stores schedules/timers in KV, and runs a once-a-minute cron that applies due schedules and timers.

**Tech Stack:** TypeScript, Cloudflare Workers + KV + static assets, Wrangler, Vitest, plain HTML/CSS/JS frontend (no framework).

**Spec:** `docs/superpowers/specs/2026-12-08-heater-app-design.md`

## Global Constraints

- Project lives in `heater-app/` at the repo root.
- Tuya region: EU (`https://openapi.tuyaeu.com`). Time zone: `Europe/Warsaw`.
- Tuya keys and the app password are Worker secrets only (`TUYA_CLIENT_ID`, `TUYA_CLIENT_SECRET`, `TUYA_DEVICE_ID`, `APP_PASSWORD`); never in code, repo, or browser.
- UI: simple black. Background `#000`, text `#fff`, one accent colour for "on", large buttons, no animations.
- Schedules are stored by us (KV), not as Tuya timers.
- Tuya data-point codes for on/off and target temperature are NOT known; they are read from the real device (Task 6) and set via the `DP_SWITCH` / `DP_TEMP_SET` vars. Defaults to try first: `switch`, `temp_set`.

## Review Focus

- Wrong or missing password: API returns 401, UI shows the password prompt again.
- Cron fires twice in the same minute (or Worker retries): an action must apply once (`lastRun` key per entry).
- Schedule time near the Warsaw DST change: evaluated in Europe/Warsaw local time, not UTC.
- Target temperature outside the panel's range or not a number: rejected with 400, never sent to Tuya.
- Tuya token expired mid-use (error code 1010) or panel offline: one automatic token refresh; offline surfaces as a clear UI error, schedule keeps retrying next minute.

---

## File Structure

- `heater-app/package.json`, `tsconfig.json`, `wrangler.toml`, `vitest.config.ts`: tooling and bindings.
- `src/auth.ts`: password check.
- `src/tuya.ts`: request signing and Tuya client (token cache, status, commands).
- `src/schedule.ts`: pure logic, no I/O: which actions are due now.
- `src/store.ts`: KV persistence of schedules, timer, last-run marks.
- `src/index.ts`: HTTP routes and cron handler wiring.
- `public/`: `index.html`, `app.js`, `style.css`, `manifest.webmanifest`, `icon.png`.
- `test/*.test.ts`: one test file per `src` module.
- `README.md`: one-time setup (Tuya, Cloudflare, secrets, install on iPhone).

### Task 1: Scaffold and password auth

**Files:**
- Create: `heater-app/package.json`, `tsconfig.json`, `wrangler.toml`, `vitest.config.ts`, `src/auth.ts`
- Test: `heater-app/test/auth.test.ts`

**Interfaces:**
- Produces: `isAuthorized(request: Request, password: string): boolean`: true only when header `Authorization: Bearer <password>` matches exactly (constant-time compare).

- [ ] **Step 1:** Set up the project (wrangler, vitest, TypeScript, `@cloudflare/workers-types`); `wrangler.toml` declares a KV binding `KV`, assets directory `public`, cron `* * * * *`, vars `DP_SWITCH="switch"`, `DP_TEMP_SET="temp_set"`, `TZ="Europe/Warsaw"`.
- [ ] **Step 2:** Write failing tests: correct password → true; wrong → false; missing header → false; empty configured password → false.
- [ ] **Step 3:** Run `npx vitest run test/auth.test.ts`; expect FAIL (module missing).
- [ ] **Step 4:** Implement `isAuthorized` with a constant-time comparison.
- [ ] **Step 5:** Run the tests; expect PASS. Commit `feat: scaffold and auth`.

### Task 2: Tuya signing and client

**Files:**
- Create: `src/tuya.ts`
- Test: `test/tuya.test.ts`

**Interfaces:**
- Produces:
  - `signRequest(a: {clientId: string; secret: string; accessToken: string; t: string; nonce: string; method: string; path: string; body: string}): Promise<string>`: uppercase hex HMAC-SHA256 of `clientId + accessToken + t + nonce + stringToSign`, where `stringToSign = METHOD + "\n" + sha256hex(body) + "\n\n" + path`. For the token request `accessToken` is `""`.
  - `class TuyaClient { constructor(env: {TUYA_CLIENT_ID; TUYA_CLIENT_SECRET; TUYA_DEVICE_ID}, fetchFn?: typeof fetch); getStatus(): Promise<{code: string; value: unknown}[]>; sendCommands(cmds: {code: string; value: unknown}[]): Promise<void>; getFunctions(): Promise<unknown> }`. Gets/caches the token, refreshes once on error code 1010, throws `TuyaError(code, msg)` on `success:false`.

- [ ] **Step 1:** Write failing tests: `signRequest` against a hand-computed fixed vector (fixed inputs, known HMAC output computed with Node `crypto` inside the test); client with a fake `fetchFn`: fetches token first then calls the device endpoint with correct headers (`client_id`, `sign`, `t`, `nonce`, `sign_method: HMAC-SHA256`, `access_token`); on a 1010 response it refetches the token once and retries; on `success:false` throws `TuyaError`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement with WebCrypto. Endpoints: `GET /v1.0/token?grant_type=1`, `GET /v1.0/devices/{id}/status`, `POST /v1.0/devices/{id}/commands` body `{"commands":[...]}`, `GET /v1.0/devices/{id}/functions`.
- [ ] **Step 4:** Run; expect PASS. Commit `feat: tuya client`.

### Task 3: Schedule and timer logic (pure)

**Files:**
- Create: `src/schedule.ts`
- Test: `test/schedule.test.ts`

**Interfaces:**
- Produces:
  - `type Entry = { id: string; days: number[] /*0=Sun..6=Sat*/; time: string /*"HH:MM"*/; action: {on: boolean; temp?: number}; enabled: boolean }`
  - `type Timer = { at: number /*epoch ms*/; action: {on: boolean} } | null`
  - `localParts(nowMs: number, tz: string): {day: number; time: string; key: string /*"YYYY-MM-DD HH:MM"*/}`
  - `dueActions(nowMs: number, tz: string, entries: Entry[], timer: Timer, lastRun: Record<string, string>): {actions: {id: string; on: boolean; temp?: number}[]; timerFired: boolean}`: an entry is due when enabled, today's local weekday is in `days`, `time` equals the local `HH:MM`, and `lastRun[id] !== key`. A timer is due when `now >= at`.
  - `validateEntry(x: unknown, range: {min: number; max: number}): Entry`: throws on bad time format, empty days, out-of-range or non-numeric temp.

- [ ] **Step 1:** Write failing tests: entry fires at its minute on a listed weekday only; not twice with the same `lastRun` key; disabled never fires; local-time handling for Warsaw winter (UTC+1) and summer (UTC+2) and across the last-Sunday-of-March change; timer fires when overdue and not before; `validateEntry` rejects `"25:00"`, `[]` days, temp `"abc"`, temp 99.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement using `Intl.DateTimeFormat` with the `tz` option.
- [ ] **Step 4:** Run; expect PASS. Commit `feat: schedule logic`.

### Task 4: Store, API routes, cron

**Files:**
- Create: `src/store.ts`, `src/index.ts`
- Test: `test/index.test.ts`

**Interfaces:**
- Consumes: `isAuthorized`, `TuyaClient`, `dueActions`, `validateEntry`.
- Produces: store `getEntries/putEntries/getTimer/putTimer/getLastRun/putLastRun` over KV keys `entries`, `timer`, `lastRun`. HTTP API (all require auth, JSON):
  - `GET /api/state` → `{on: boolean; temp: number; current?: number; online: boolean}`
  - `POST /api/power` `{on}`; `POST /api/temp` `{temp}` (range 5–35, my call, adjustable once real range known)
  - `GET/PUT /api/schedule` (full list of `Entry`); `GET/PUT/DELETE /api/timer` (`{minutes, on}` → stored as `at`)
  - `scheduled(event, env)` cron: loads entries/timer/lastRun, calls `dueActions` with `Date.now()`, sends commands for each action, records `lastRun` only after the send succeeds.

- [ ] **Step 1:** Write failing tests with a fake Tuya client and in-memory KV: 401 without auth; `/api/temp` with `"abc"` or 99 → 400 and no Tuya call; `/api/power` sends `{code: DP_SWITCH, value}`; cron applies a due entry once, a second cron run in the same minute does nothing; a failed send leaves `lastRun` unset (retries next minute); timer fires and is cleared; `/api/state` reports `online: false` on `TuyaError` instead of crashing.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement; static assets are served by Wrangler assets, so the Worker handles only `/api/*`.
- [ ] **Step 4:** Run the whole suite; expect PASS. Commit `feat: api and cron`.

### Task 5: Black PWA frontend

**Files:**
- Create: `public/index.html`, `public/app.js`, `public/style.css`, `public/manifest.webmanifest`, `public/icon.png`

**Interfaces:**
- Consumes: the API from Task 4 (`Authorization: Bearer <password>` header, password kept in `localStorage`; 401 shows the password prompt).

- [ ] **Step 1:** Build one mobile page: status line (on/off, current and target °C), big on/off button, `−` / `+` target temperature buttons (0.5° steps, 5–35), "Таймер" (pick minutes, on/off), "Расписание" (list entries with days, time, on/off + temp, enable toggle, add/delete). Black theme per Global Constraints, Russian labels, no animations. Manifest + `apple-touch-icon` meta so Safari "Add to Home Screen" works full-screen.
- [ ] **Step 2:** Open it in headless Chromium with a stubbed API (mobile viewport 390×844), take a screenshot, and check: black background, readable text, buttons not clipped, no console errors.
- [ ] **Step 3:** Commit `feat: black pwa ui`.

### Task 6: Setup guide and device discovery

**Files:**
- Create: `heater-app/README.md`
- Modify: `src/index.ts` (add `GET /api/debug/functions` returning `TuyaClient.getFunctions()`, auth required)
- Test: `test/index.test.ts` (extend)

- [ ] **Step 1:** Add a failing test that `/api/debug/functions` requires auth and returns the client's result; implement; run; PASS.
- [ ] **Step 2:** Write the README in Russian: create the Tuya cloud project (EU data centre) and link the Smart Life account by QR; copy Access ID/Secret; find the Device ID; `wrangler kv namespace create`, set the four secrets with `wrangler secret put`, `wrangler deploy`; open the URL in Safari → enter password → Share → "На экран «Домой»"; how to read real data-point codes via `/api/debug/functions` and set `DP_SWITCH` / `DP_TEMP_SET`.
- [ ] **Step 3:** Run the full suite and a final `npx wrangler deploy --dry-run`; expect no errors. Commit `docs: setup guide`.

## Self-Review notes

- Spec coverage: state/on-off/temp (T4, T5), timer (T3–T5), weekly schedule running without the phone (T3–T4 cron), black UI (T5), secrets handling (T1, T6), unknown DP codes (T6), tests with a mocked Tuya (T2–T4). Real-panel verification is the user's, per the spec.
- Left open on purpose: exact temperature range (5–35 is my guess; confirm via Task 6).
