const KEY = 'reminders.v1';

const valid = (r) => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.text === 'string';

export function load(storage) {
  try {
    storage ??= globalThis.localStorage;
    const v = JSON.parse(storage.getItem(KEY));
    return Array.isArray(v) ? v.filter(valid) : [];
  } catch {
    return [];
  }
}

export function save(list, storage) {
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* хранилище недоступно или переполнено: приложение продолжает работать в памяти */
  }
}
