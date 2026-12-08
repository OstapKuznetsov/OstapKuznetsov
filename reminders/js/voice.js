const pick = (g = globalThis) => g.SpeechRecognition || g.webkitSpeechRecognition || null;

export function isSupported(g = globalThis) {
  return !!pick(g);
}

export function listen({ onText, onEnd, onError }, Ctor = pick()) {
  if (!Ctor) {
    onError('unsupported');
    onEnd();
    return { stop() {} };
  }
  const rec = new Ctor();
  rec.lang = 'ru-RU';
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => {
    onText(Array.from(e.results, (r) => r[0].transcript).join(''));
  };
  rec.onerror = (e) => onError(e.error);
  rec.onend = () => onEnd();
  try {
    rec.start();
  } catch {
    onError('start-failed');
    onEnd();
  }
  return { stop: () => { try { rec.stop(); } catch { /* уже остановлено */ } } };
}
