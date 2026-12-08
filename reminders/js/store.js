const KEY = 'reminders.v1';

export function load(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function save(list, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* хранилище недоступно или переполнено: приложение продолжает работать в памяти */
  }
}
