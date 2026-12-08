# Напоминания Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Отдельное офлайн-PWA «Напоминания» в `reminders/`: заметка текстом или голосом, день выбирается вручную, список по дням.

**Architecture:** Чистая логика (даты, группировка) в `js/logic.js` без DOM, покрыта тестами `node --test`. `js/store.js` хранит список в localStorage. `js/app.js` рисует интерфейс, `js/voice.js` даёт диктовку. Сборки нет, как у `notes/` и `alien-jump/`.

**Tech Stack:** Vanilla HTML/CSS/ES-модули, Web Speech API, App Badge API, service worker, `node --test` (Node 18+).

**Spec:** `docs/superpowers/specs/2026-12-08-reminders-design.md`

## Global Constraints

- Папка `reminders/`; файлы `notes/` и `alien-jump/` не трогать.
- Интерфейс на русском; `<html lang="ru">`.
- Тема: фон `#000`, текст светло-серый, один янтарный акцент `#f5a524`, крупный шрифт, зоны нажатия не меньше 44px.
- Дата хранится как локальная строка `YYYY-MM-DD` (не UTC); `null` = без даты.
- Голос и текст никогда не задают дату. Без выбранной даты заметка идёт в «Без даты».
- Хранение: localStorage, ключ `reminders.v1`.
- Без внешних библиотек и сети; приложение работает офлайн.

## Review Focus

- Часовой пояс: в 00:30 по местному времени «сегодня» считается по локальной дате, не по UTC.
- Пустой или из одних пробелов текст не сохраняется.
- Повреждённый JSON в localStorage не ломает запуск (пустой список).
- Браузер без распознавания речи: кнопка микрофона показывает подсказку, а не падает.
- Длинная заметка (500+ символов, без пробелов) не вылезает за экран.
- Бейдж сбрасывается, когда дел на сегодня не осталось.
- Удаление можно отменить; повторное нажатие «Отменить» ничего не дублирует.

---

### Task 1: Логика дат и списка

**Files:**
- Create: `reminders/package.json` (`{"type":"module"}`), `reminders/js/logic.js`, `reminders/tests/logic.test.js`

**Interfaces:**
- Produces (`logic.js`):
  - `type Reminder = {id:string, text:string, date:string|null, done:boolean, createdAt:number}`
  - `todayStr(now: Date): string`, `addDays(dateStr: string, n: number): string`
  - `bucketOf(r: Reminder, now: Date): 'done'|'overdue'|'today'|'tomorrow'|'later'|'nodate'`
  - `groupReminders(list: Reminder[], now: Date): Record<bucket, Reminder[]>` (датированные по дате, затем createdAt; `done` — новые сверху)
  - `badgeCount(list, now): number` (не выполненные, просроченные + сегодня)
  - `createReminder({text, date}, id: string, now: number): Reminder|null` (trim; пустой текст → `null`)
  - `updateReminder(list, id, {text?, date?}): Reminder[]`, `toggleDone(list, id): Reminder[]`, `removeReminder(list, id): Reminder[]`, `insertReminder(list, r: Reminder): Reminder[]` (для отмены удаления; не дублирует по `id`)

- [ ] **Step 1: Write failing tests** in `reminders/tests/logic.test.js`: `bucketOf` для вчера/сегодня/завтра/через 3 дня/`null`/done; `todayStr(new Date(2026,11,8,0,30))==='2026-12-08'`; `addDays('2026-12-31',1)==='2027-01-01'`; `createReminder({text:'   ',date:null},'a',0)===null`; `createReminder({text:' Позвонить ',date:null},'a',0).date===null` и `.text==='Позвонить'`; `groupReminders` порядок внутри групп; `badgeCount` считает просроченные и сегодняшние, игнорирует done; `insertReminder` дважды с одним `id` оставляет один элемент.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL (модуль не найден).
- [ ] **Step 3: Implement** все функции в `logic.js` по сигнатурам выше; даты сравнивать как строки, дни считать через `new Date(y, m-1, d)` (локально).
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: все тесты PASS.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Напоминания: логика дат и списка"`

### Task 2: Хранилище и основной экран

**Files:**
- Create: `reminders/index.html`, `reminders/css/app.css`, `reminders/js/store.js`, `reminders/js/app.js`, `reminders/tests/store.test.js`

**Interfaces:**
- Consumes: всё из `logic.js`.
- Produces: `store.js`: `load(storage = localStorage): Reminder[]` (битый JSON или не массив → `[]`), `save(list, storage = localStorage): void`. `app.js`: `render()` перерисовывает блоки; состояние `state.list` меняется только через функции `logic.js`, после каждого изменения `save` + `render`.

- [ ] **Step 1: Write failing test** `store.test.js` с поддельным storage (`{getItem,setItem}`): `load` на `'{bad'` даёт `[]`; `save` затем `load` возвращает тот же список.
- [ ] **Step 2: Run** `cd reminders && node --test` — Expected: FAIL.
- [ ] **Step 3: Implement** `store.js`; затем `index.html` (заголовок «Напоминания», кнопка «＋», контейнер блоков), `app.js` (рендер блоков Просрочено / Сегодня / Завтра / Позже / Без даты / Выполнено, пустые блоки скрыты, пустой экран с текстом «Пока ничего. Нажмите ＋»), `app.css` по Global Constraints; длинный текст переносится (`overflow-wrap:anywhere`).
- [ ] **Step 4: Run** `cd reminders && node --test` — Expected: PASS. Затем открыть `reminders/index.html` через `python3 -m http.server` и сделать скриншот Playwright на 390×844, убедиться что чёрный фон и пустое состояние видны.
- [ ] **Step 5: Commit** `git add reminders && git commit -m "Напоминания: хранилище и основной экран"`

### Task 3: Добавление и правка заметки

**Files:**
- Modify: `reminders/index.html`, `reminders/css/app.css`, `reminders/js/app.js`

**Interfaces:**
- Consumes: `createReminder`, `insertReminder`, `updateReminder`, `toggleDone`, `removeReminder`, `addDays`, `todayStr`.
- Produces: нижний лист «Новая заметка» (`<dialog>` или div): поле текста, кнопка выбора дня (`<input type="date">`), быстрые кнопки «Сегодня / Завтра / Через неделю», кнопка «Сохранить». Дата по умолчанию пустая; подпись «Без даты», пока не выбрана. Кружок слева отмечает выполненным; нажатие на текст открывает тот же лист для правки; кнопка «Удалить» показывает снизу «Удалено · Отменить» на 5 секунд.

- [ ] **Step 1: Implement** лист и действия по описанию выше; быстрые кнопки только подставляют дату в поле, сами ничего не сохраняют; «Сохранить» с пустым текстом неактивна.
- [ ] **Step 2: Verify** скриптом Playwright: добавить «Тест» без даты → появляется в «Без даты»; добавить с «Завтра» → в «Завтра»; отметить выполненным → в «Выполнено»; удалить и «Отменить» → запись вернулась один раз; перезагрузка страницы сохраняет список. Expected: все проверки проходят, ошибок в консоли нет.
- [ ] **Step 3: Commit** `git add reminders && git commit -m "Напоминания: добавление, правка, удаление с отменой"`

### Task 4: Голосовой ввод

**Files:**
- Create: `reminders/js/voice.js`
- Modify: `reminders/index.html`, `reminders/js/app.js`

**Interfaces:**
- Produces: `voice.js`: `isSupported(): boolean`, `listen({onText:(t:string)=>void, onEnd:()=>void, onError:(e:string)=>void}): {stop():void}` на `webkitSpeechRecognition`/`SpeechRecognition`, `lang='ru-RU'`, `interimResults=true`.
- Consumes: поле текста листа из Task 3.

- [ ] **Step 1: Implement** кнопку 🎙 в листе заметки: нажатие начинает запись (кнопка подсвечена акцентом), распознанный текст дописывается в поле текста; поле даты не меняется. Если `isSupported()` ложно или пришла ошибка, под полем показывается подсказка «Диктовка недоступна. Нажмите микрофон на клавиатуре телефона.»
- [ ] **Step 2: Verify** в Playwright (Chromium без микрофона): кнопка не роняет страницу, подсказка или ошибка показана; поле даты осталось пустым после попытки. Expected: нет необработанных исключений.
- [ ] **Step 3: Commit** `git add reminders && git commit -m "Напоминания: голосовой ввод"`

### Task 5: PWA, иконка, бейдж

**Files:**
- Create: `reminders/manifest.webmanifest`, `reminders/sw.js`, `reminders/icons/icon-192.png`, `reminders/icons/icon-512.png`, `reminders/icons/icon-180.png`, `reminders/README.md`
- Modify: `reminders/index.html`, `reminders/js/app.js`

**Interfaces:**
- Consumes: `badgeCount`.
- Produces: `app.js` вызывает `navigator.setAppBadge(n)` при `n>0` и `navigator.clearAppBadge()` при `0` после каждого `render()`, если API есть.

- [ ] **Step 1: Implement** manifest (`name:"Напоминания"`, `display:"standalone"`, `background_color`/`theme_color` `#000000`, иконки), meta-теги iOS (`apple-mobile-web-app-capable`, `apple-touch-icon`, `theme-color`), иконку (чёрный фон, янтарная галочка; сгенерировать через Python Pillow или SVG→PNG в Playwright), `sw.js` (кэш всех файлов приложения под версионным именем `reminders-v1`, сначала кэш, при активации удалять старые кэши), регистрацию SW и вызов бейджа. В `README.md` описать установку на экран «Домой» и что уведомления при закрытом приложении пока не приходят.
- [ ] **Step 2: Verify** через Playwright на `python3 -m http.server`: SW зарегистрирован; после первой загрузки при `context.setOffline(true)` страница открывается и показывает сохранённые записи; manifest отдаётся с валидным JSON; иконки существуют. Скриншот главного экрана с записями в каждом блоке (deviceScaleFactor 2) показать пользователю. Expected: офлайн-открытие работает, консоль без ошибок.
- [ ] **Step 3: Run** `cd reminders && node --test` — Expected: все тесты PASS.
- [ ] **Step 4: Commit** `git add reminders && git commit -m "Напоминания: PWA, иконка, бейдж на иконке"`
