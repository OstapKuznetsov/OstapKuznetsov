import { syncItems } from './logic.js';
import { DEFAULT_WORKER_URL } from './config.js';

const KEY = 'reminders.push.v1';

export function urlBase64ToUint8Array(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function buildSyncBody(deviceId, sub, list, now) {
  return { deviceId, sub, reminders: syncItems(list, now) };
}

function readRaw(storage) {
  try { return JSON.parse(storage.getItem(KEY)) || {}; } catch { return {}; }
}

export function getSettings(storage) {
  storage ??= globalThis.localStorage;
  const s = readRaw(storage);
  if (!s.deviceId) {
    s.deviceId = crypto.randomUUID();
    try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* без хранилища идентификатор будет новым при каждом запуске */ }
  }
  return { workerUrl: s.workerUrl || DEFAULT_WORKER_URL, deviceId: s.deviceId };
}

export function saveWorkerUrl(url, storage) {
  storage ??= globalThis.localStorage;
  const s = { ...readRaw(storage), workerUrl: url.replace(/\/+$/, '') };
  try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

async function currentSub() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ? sub.toJSON() : null;
}

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('http ' + res.status);
}

export async function enable(workerUrl, list = []) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return { ok: false, reason: 'unsupported' };
  const base = workerUrl.trim().replace(/\/+$/, '');
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return { ok: false, reason: 'denied' };
    const { publicKey } = await (await fetch(base + '/vapid')).json();
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
    saveWorkerUrl(base);
    await post(base + '/sync', buildSyncBody(getSettings().deviceId, sub.toJSON(), list, Date.now()));
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

let timer = null;
let pending = null;

async function doSync(list) {
  const { workerUrl, deviceId } = getSettings();
  try { await post(workerUrl + '/sync', buildSyncBody(deviceId, await currentSub(), list, Date.now())); } catch { /* повторится при открытии, возврате в сеть или следующем изменении */ }
}

// Отправить отложенную синхронизацию сразу (например, при сворачивании приложения).
export async function flushSync(list) {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  pending = null;
  await doSync(list);
}

export function scheduleSync(list) {
  const { workerUrl } = getSettings();
  if (!workerUrl || !('serviceWorker' in navigator) || globalThis.Notification?.permission !== 'granted') return;
  clearTimeout(timer);
  pending = list;
  timer = setTimeout(async () => {
    timer = null;
    pending = null;
    await doSync(list);
  }, 1000);
}

// Разрешение уже дано, а подписки нет (например, после переустановки): подписываемся молча, без кнопки.
export async function ensureSubscribed(list = []) {
  if (!('serviceWorker' in navigator) || !('PushManager' in globalThis) || globalThis.Notification?.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (await reg.pushManager.getSubscription()) return;
    const { workerUrl, deviceId } = getSettings();
    const { publicKey } = await (await fetch(workerUrl + '/vapid')).json();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
    await post(workerUrl + '/sync', buildSyncBody(deviceId, sub.toJSON(), list, Date.now()));
  } catch { /* повторим при следующем запуске */ }
}
