# Напоминания: время, уведомления, двойное нажатие — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить в `reminders/` время напоминания, push-уведомления через Cloudflare Worker и открытие новой заметки двойным нажатием.

**Architecture:** Приложение держит на сервере полную копию невыполненных заметок (`fireAt` в UTC мс). Worker (один файл, без импортов) по cron раз в 5 минут находит сработавшие и шлёт Web Push (VAPID + aes128gcm на WebCrypto). Service worker приложения показывает уведомление. Чистая логика (время, выбор «что слать», шифрование, жест) покрыта `node --test`.

**Tech Stack:** Vanilla ES-модули, Web Push/Notifications, Cloudflare Workers + KV + Cron, WebCrypto, `node --test` (Node 18+).

**Spec:** `docs/superpowers/specs/2026-12-08-reminders-notifications-design.md` (и базовый `2026-12-08-reminders-design.md`)

## Global Constraints

- Всё в `reminders/`; интерфейс на русском; тема чёрная, акцент `#f5a524`, зоны нажатия не меньше 44px.
- Время `HH:MM`, необязательное; без времени уведомление в `09:00`; время без даты невозможно (`null`).
- Время считается в часовом поясе телефона; `fireAt` = локальный момент, переведённый в UTC мс на устройстве.
- Cron Worker: раз в 5 минут (`*/5 * * * *`). Лимит 200 заметок на устройство.
- Не слать: выполненные, удалённые, с `fireAt` в прошлом на момент сохранения, и сработавшие больше 6 часов назад. Одно срабатывание уведомляет не больше одного раза.
- Ключ устройства: случайный UUID в localStorage; других аккаунтов нет.
- `worker/worker.js` — один файл без `import`, вставляется в панель Cloudflare. VAPID (ES256) и aes128gcm (RFC 8291) на WebCrypto.
- Двойное нажатие: до 300 мс и 30 px между нажатиями; детектор через `pointerup`, не `dblclick`.
- iOS: уведомления с 16.4, только установленное на «Домой» приложение; разрешение просить по нажатию кнопки.
- Хранилище `localStorage` `reminders.v1`; старые записи без `time` должны работать.

## Review Focus

- Время без даты и неверный формат (`25:99`, `abc`) не сохраняются, дают `time = null`.
- Старые заметки без поля `time` загружаются и показываются как раньше.
- Смена часового пояса/перевод часов: `fireAt` считается через локальный `new Date(y, m-1, d, hh, mm)`, не сложением 24 ч.
- Cron не шлёт одно и то же дважды; не шлёт выполненные, удалённые и сработавшие больше 6 часов назад.
- Мёртвая подписка (HTTP 404/410) удаляется; сбой push одного устройства не мешает остальным.
- Битый или слишком большой `/sync` даёт 400, не падение; больше 200 заметок отклоняется.
- Двойное нажатие по заметке или кнопке не открывает новую; одно нажатие по пустому месту ничего не делает; три нажатия подряд не открывают второй лист.
- Запрещённое разрешение (`denied`) и браузер без Push показывают понятный текст, а не ошибку.

---

### Task 1: Время и fireAt в логике

**Files:**
- Modify: `reminders/js/logic.js`, `reminders/tests/logic.test.js`

**Interfaces:**
- Consumes: существующие `createReminder`, `updateReminder`, `groupReminders`.
- Produces: `Reminder` получает `time: string|null`. `normalizeTime(t: unknown): string|null` (только `HH:MM` 00:00–23:59). `createReminder({text, date, time?}, id, now)` (time → `null`, если нет даты или формат неверен). `updateReminder(list, id, {text?, date?, time?})` (при `date === null` время обнуляется). `fireAt(r, defaultTime = '09:00'): number|null` (локальный момент в мс, `null` без даты). `syncItems(list, now: number, defaultTime = '09:00'): {id:string, text:string, fireAt:number}[]` (только невыполненные с датой и `fireAt > now`, по возрастанию `fireAt`). `groupReminders` сортирует датированные по дате, затем по `time || '09:00'`, затем `createdAt`.

- [ ] **Step 1: Write failing tests** в `logic.test.js`: `normalizeTime('18:30')==='18:30'`, `normalizeTime('25:99')===null`, `normalizeTime('abc')===null`, `normalizeTime('9:05')===null`; `createReminder({text:'a',date:null,time:'10:00'},'a',0).time===null`; `createReminder({text:'a',date:'2026-12-09',time:'10:00'},'a',0).time==='10:00'`; `updateReminder(list,'a',{date:null})` обнуляет `time`; `fireAt({date:'2026-12-09',time:'18:30'})` равен `new Date(2026,11,9,18,30).getTime()`; без времени равен 09:00 того же дня; `fireAt({date:null})===null`; `syncItems` пропускает выполненные, без даты и в прошлом, сортирует по `fireAt`; `groupReminders` ставит заметку 08:00 перед заметкой без времени в один день; старая запись без поля `time` даёт `fireAt` 09:00 и не падает.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL (новые функции не определены).
- [ ] **Step 3: Implement** функции выше в `logic.js`; `fireAt` через `new Date(y, m-1, d, hh, mm).getTime()`.
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: все PASS.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Напоминания: время и fireAt в логике"`

### Task 2: Поле «Время» в листе и в списке

**Files:**
- Modify: `reminders/index.html`, `reminders/css/app.css`, `reminders/js/app.js`

**Interfaces:**
- Consumes: `createReminder`, `updateReminder` с `time` из Task 1.
- Produces: `<input type="time" id="fTime">` в листе; функции `setTimeLabel()` в `app.js`.

- [ ] **Step 1: Implement** в листе рядом с датой кнопку-метку «🕘 Время» (скрытый `<input type="time">`, как у даты); пока дата не выбрана, она неактивна и подписана «🕘 Время (после выбора дня)»; когда дата есть, а времени нет, подпись «🕘 09:00 по умолчанию»; рядом маленькая кнопка ✕ сбрасывает время. Сброс даты обнуляет время. Список: если у заметки есть `time`, показывать его в строке под текстом (для «Сегодня» и «Завтра» тоже, вместе с датой для остальных). Сохранение передаёт `time` в `createReminder`/`updateReminder`.
- [ ] **Step 2: Verify** скриптом Playwright (390×844): добавить «Тест» на «Завтра» с временем 18:30 → в блоке «Завтра» видно `18:30`; добавить без времени → время не показано; открыть правку, очистить день → время тоже пропало; старая запись `{id,text,date,done,createdAt}` без `time` в localStorage отображается. Expected: все проверки проходят, ошибок консоли нет.
- [ ] **Step 3: Run** `cd reminders && node --test` — Expected: PASS.
- [ ] **Step 4: Commit** `git add reminders && git commit -m "Напоминания: выбор времени в листе и в списке"`

### Task 3: Двойное нажатие

**Files:**
- Create: `reminders/js/gestures.js`, `reminders/tests/gestures.test.js`
- Modify: `reminders/js/app.js`, `reminders/css/app.css`

**Interfaces:**
- Produces: `isDoubleTap(prev: {t:number,x:number,y:number}|null, cur: {t:number,x:number,y:number}, ms = 300, px = 30): boolean`; `createDoubleTap(onDouble: () => void): (cur: {t:number,x:number,y:number}) => void` (после срабатывания сбрасывает память, чтобы третье нажатие не стало новым двойным).
- Consumes: `openSheet()` из `app.js`.

- [ ] **Step 1: Write failing tests** `gestures.test.js`: `isDoubleTap(null, cur)` ложно; нажатия через 200 мс и 10 px истинны; через 400 мс ложны; через 200 мс, но 50 px ложны; `createDoubleTap`: три нажатия подряд по 100 мс вызывают `onDouble` ровно один раз, четвёртое после этого вместе с третьим не повторяет вызов (нужны ещё два нажатия для второго срабатывания).
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL (модуль не найден).
- [ ] **Step 3: Implement** `gestures.js`. В `app.js`: слушать `pointerup` на `document`, пропускать цели внутри `.item, button, .sheet, input, textarea, label, .toast`, иначе передавать `{t: e.timeStamp, x: e.clientX, y: e.clientY}` в детектор; при срабатывании вызывать `openSheet()`. В CSS: `body{touch-action:manipulation;min-height:100dvh}` и растянуть `main` на оставшуюся высоту, чтобы пустое место ниже списка тоже ловило нажатия.
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS. Затем Playwright (`hasTouch:true`, 390×844): два `touchscreen.tap` по пустому месту открывают лист и `document.activeElement.id==='fText'`; одно нажатие не открывает; два нажатия по заметке не открывают новую заметку (открывается только правка от одного нажатия); три нажатия подряд оставляют один лист.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Напоминания: двойное нажатие открывает новую заметку"`

### Task 4: Логика Worker (выбор и слияние)

**Files:**
- Create: `reminders/worker/worker.js` (пока только чистые функции), `reminders/tests/worker-core.test.js`

**Interfaces:**
- Produces (named exports `worker.js`, без `import`):
  - `type Device = {sub: object|null, reminders: {id,text,fireAt}[], sent: string[]}`
  - `validateSync(body: unknown): {deviceId:string, sub:object|null, reminders:{id,text,fireAt}[]}|null` (UUID-подобный `deviceId` 16–64 символа `[A-Za-z0-9-]`; `reminders` массив ≤ 200; `id` строка ≤ 64; `text` строка ≤ 1000, обрезается; `fireAt` конечное число; всё иное → `null`)
  - `mergeSync(existing: Device|null, incoming: {sub, reminders}): Device` (заменяет `reminders` и `sub`; сохраняет в `sent` только ключи `id:fireAt` существующих заметок)
  - `selectDue(device: Device, now: number): {id,text,fireAt,key:string}[]` (`fireAt <= now`, `now - fireAt <= 6*3600*1000`, ключ `id:fireAt` не в `sent`)

- [ ] **Step 1: Write failing tests** `worker-core.test.js`: `validateSync` принимает корректное тело; отклоняет `null`, строку, `deviceId:'x'`, 201 заметку, `fireAt:'abc'`, `text` не строка; обрезает текст до 1000; `mergeSync` убирает из `sent` ключ удалённой заметки и ключ со старым `fireAt`, сохраняет ключ неизменной; `selectDue` пропускает будущую заметку, пропускает сработавшую 7 часов назад, пропускает уже в `sent`, возвращает сработавшую 1 минуту назад.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL.
- [ ] **Step 3: Implement** три функции в `worker.js`.
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Worker: валидация, слияние, выбор сработавших"`

### Task 5: Web Push на WebCrypto

**Files:**
- Modify: `reminders/worker/worker.js`
- Create: `reminders/tests/webpush.test.js`, `reminders/worker/gen-keys.mjs`

**Interfaces:**
- Produces (named exports `worker.js`): `encryptPayload(sub: {endpoint, keys:{p256dh:string, auth:string}}, plaintext: Uint8Array): Promise<Uint8Array>` (тело aes128gcm по RFC 8291, `rs=4096`, свежие соль и эфемерный ключ); `vapidHeaders(endpoint: string, vapid: {publicKey:string, privateJwk:object, subject:string}, now = Date.now()): Promise<{Authorization:string}>` (`vapid t=<JWT ES256>, k=<publicKey>`, `aud` — origin endpoint, `exp` ≤ 12 ч); `sendPush(sub, payload: object, vapid): Promise<{status:number}>` (POST, заголовки `Content-Encoding: aes128gcm`, `TTL: 3600`, `Urgency: high`).
- `gen-keys.mjs`: печатает `PUBLIC_KEY` (base64url, 65 байт) и `PRIVATE_JWK` (одна строка JSON) для вставки в Worker.

- [ ] **Step 1: Write failing tests** `webpush.test.js`: тест-помощник расшифровывает `encryptPayload` ключами «получателя» (сгенерированными в тесте через WebCrypto, `p256dh` — 65-байтный сырой ключ, `auth` — 16 байт) по RFC 8291 и сравнивает с исходным текстом (кириллица); два шифрования одного текста дают разные байты; `vapidHeaders` возвращает JWT, подпись которого проверяется публичным ключом через `crypto.subtle.verify` (формат ECDSA P-256 raw r‖s), `aud` равен origin эндпоинта, `exp` > `now/1000` и ≤ `now/1000 + 43200`.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL.
- [ ] **Step 3: Implement** функции в `worker.js` (HKDF-SHA256, AES-128-GCM, ECDH P-256; только `crypto.subtle`, без Node-API) и `gen-keys.mjs`.
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS. Запустить `node reminders/worker/gen-keys.mjs` — Expected: напечатаны обе строки.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Worker: Web Push (VAPID, aes128gcm) на WebCrypto"`

### Task 6: HTTP, cron и инструкция Worker

**Files:**
- Modify: `reminders/worker/worker.js`
- Create: `reminders/tests/worker-http.test.js`, `reminders/worker/README.md`

**Interfaces:**
- Consumes: `validateSync`, `mergeSync`, `selectDue`, `sendPush`.
- Produces: `export default { fetch(request, env, ctx), scheduled(event, env, ctx) }`. `env`: `KV` (привязка), `VAPID_PUBLIC` (строка), `VAPID_PRIVATE_JWK` (секрет, JSON), `VAPID_SUBJECT` (строка `mailto:` или https). Маршруты: `GET /vapid` → `{publicKey}`; `POST /sync` (тело как у `validateSync`) → 200 `{ok:true}` или 400; `POST /unsubscribe` `{deviceId}` → удаляет устройство; `OPTIONS *` и все ответы с `Access-Control-Allow-Origin: *`. Ключ KV: `dev:<deviceId>`, значение — `Device` в JSON. `scheduled` обходит `dev:*`, для каждого устройства шлёт `sendPush(sub, {title:'Напоминание', body: text, tag: id})` по `selectDue`, записывает `sent`, при статусе 404/410 удаляет устройство; ошибка одного устройства ловится и не прерывает остальных.

- [ ] **Step 1: Write failing tests** `worker-http.test.js` с поддельным KV (`Map` с `get/put/delete/list({prefix})`) и подменой `globalThis.fetch` для push: `GET /vapid` возвращает ключ; `POST /sync` с битым JSON → 400, с корректным → 200 и запись в KV; `POST /unsubscribe` удаляет; `OPTIONS` отдаёт CORS; `scheduled` при одной сработавшей заметке делает ровно один исходящий push и повторный запуск сразу после — ноль (идемпотентность через `sent`); ответ 410 удаляет устройство; push-ошибка первого устройства не мешает второму.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL.
- [ ] **Step 3: Implement** `fetch` и `scheduled`. Написать `worker/README.md`: пошагово для новичка (регистрация на cloudflare.com; Workers & Pages → Create Worker → вставить `worker.js` → Deploy; Storage & Databases → KV → создать пространство `reminders` → в Worker Settings → Bindings привязать как `KV`; `node reminders/worker/gen-keys.mjs` или онлайн-готовые значения → Settings → Variables: `VAPID_PUBLIC`, `VAPID_PRIVATE_JWK` (Secret), `VAPID_SUBJECT`; Settings → Triggers → Cron `*/5 * * * *`; проверить `https://<worker>.workers.dev/vapid`; затем в приложении ввести адрес). Пометить: iOS 16.4+, установка на «Домой».
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Worker: HTTP, cron, инструкция по настройке"`

### Task 7: Клиент уведомлений в приложении и service worker

**Files:**
- Create: `reminders/js/push.js`, `reminders/tests/push.test.js`
- Modify: `reminders/index.html`, `reminders/css/app.css`, `reminders/js/app.js`, `reminders/sw.js`, `reminders/README.md`

**Interfaces:**
- Consumes: `syncItems` (Task 1), маршруты Worker (Task 6).
- Produces (`push.js`): `urlBase64ToUint8Array(s: string): Uint8Array`; `buildSyncBody(deviceId: string, sub: object|null, list: Reminder[], now: number): object` (`reminders` = `syncItems(list, now)`); `getSettings(storage?): {workerUrl:string|null, deviceId:string}` (создаёт `deviceId` UUID один раз; ключ `reminders.push.v1`); `saveWorkerUrl(url, storage?)`; `enable(workerUrl): Promise<{ok:true}|{ok:false, reason:'unsupported'|'denied'|'network'}>`; `scheduleSync(list)` (дебаунс 1 с, молча не делает ничего, если уведомления не включены). `sw.js`: обработчик `push` показывает `showNotification(data.title, {body: data.body, tag: data.tag, icon:'icons/icon-192.png'})`, `notificationclick` открывает/фокусирует приложение; `CACHE='reminders-v2'`, `push.js` и `gestures.js` в `FILES`.

- [ ] **Step 1: Write failing tests** `push.test.js`: `urlBase64ToUint8Array('AQAB')` равно `[1,0,1]`; `buildSyncBody` включает только невыполненные будущие и не содержит выполненные; `getSettings` с поддельным storage дважды возвращает один и тот же `deviceId`.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL.
- [ ] **Step 3: Implement** `push.js`. В `index.html` кнопка ⚙ в шапке открывает лист «Уведомления»: поле адреса Worker, кнопка «Включить уведомления» (результат `enable` показывается строкой: «Готово», «Разрешение не дано», «Этот браузер не поддерживает уведомления», «Не удалось связаться с сервером»), строка статуса. `app.js` вызывает `scheduleSync(state.list)` внутри `commit`. `enable` запрашивает `Notification.requestPermission()` по нажатию, берёт `publicKey` у `GET /vapid`, подписывается через `registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey})`, шлёт `POST /sync`. Обновить `README.md`: как включить, ограничения iOS.
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS. Затем Playwright (Chromium, `permissions:['notifications']`): без адреса Worker `scheduleSync` не делает запросов; через CDP `ServiceWorker.deliverPushMessage` с телом `{"title":"Напоминание","body":"Тест"}` после регистрации SW `registration.getNotifications()` возвращает одно уведомление с текстом «Тест»; при `denied` показывается «Разрешение не дано». Скриншот листа «Уведомления» показать пользователю.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Напоминания: клиент уведомлений и service worker"`
