# Сервер уведомлений (Cloudflare Worker)

Бесплатно, один раз, около 10 минут. Нужен аккаунт на cloudflare.com.

## 1. Создать Worker
1. В панели Cloudflare: **Workers & Pages → Create application → Start with Hello World → Deploy**. Имя: `reminders`.
2. Нажать **Edit code**, удалить всё и вставить весь файл `reminders/worker/worker.js`. Нажать **Deploy**.

## 2. Хранилище
1. **Storage & databases → KV → Create** (имя `reminders`).
2. В Worker: **Settings → Bindings → Add → KV namespace**. Variable name строго `KV`, выбрать созданное хранилище. Сохранить.

## 3. Ключи
1. Открыть страницу `…/reminders/worker/keys.html` (на вашем сайте), нажать «Создать ключи».
2. В Worker: **Settings → Variables and Secrets → Add**, три записи:
   - `VAPID_PUBLIC` — тип Text, значение из первого поля;
   - `VAPID_PRIVATE_JWK` — тип **Secret**, значение из второго поля;
   - `VAPID_SUBJECT` — тип Text, `mailto:` и ваша почта.
3. Нажать Deploy.

## 4. Расписание
**Settings → Trigger Events → Cron Triggers → Add**: `*/5 * * * *` (каждые 5 минут).

## 5. Проверка
Открыть `https://reminders.<ваш-поддомен>.workers.dev/vapid`. Должен показаться JSON с `publicKey`.

## 6. В приложении
Открыть приложение, нажать ⚙, ввести адрес Worker (например `https://reminders.ostapkuznetsov.workers.dev`), нажать «Включить уведомления» и разрешить.

## Ограничения
- iPhone: iOS 16.4 или новее, приложение добавлено на экран «Домой».
- Уведомление приходит в пределах нескольких минут после времени заметки.
- Без времени уведомление приходит в 09:00.
- На сервере хранятся тексты невыполненных заметок с датами (иначе нечего показывать в уведомлении).
