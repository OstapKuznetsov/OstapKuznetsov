// Startup: load data, create a sample notebook on first launch, enable offline mode.
(async function main() {
  try { await DB.open(); } catch (e) {
    document.body.innerHTML = '<p style="padding:40px;font:16px system-ui">Nie można otworzyć pamięci urządzenia. Wyłącz tryb prywatny w Safari i spróbuj ponownie.</p>';
    return;
  }
  const s = await DB.get('meta', 'settings');
  if (s) Object.assign(App.settings, s.v);
  App.notebooks = await DB.all('notebooks');
  App.folders = await DB.all('folders');
  if (!(await DB.get('meta', 'seeded'))) { await seed(); await DB.put('meta', { k: 'seeded', v: 1 }); }

  Library.init();
  Editor.init();
  Library.render();

  // ask the browser not to clear our data
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // When a new version has been downloaded, restart into it — but never in the middle of writing.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      if (document.getElementById('editor').hidden) location.reload();
      else App.reloadOnClose = true;
    });
    let reg = null;
    const check = () => { if (reg && navigator.onLine !== false) reg.update().catch(() => {}); };
    navigator.serviceWorker.register('sw.js').then((r) => { reg = r; check(); }).catch(() => {});
    // An installed iPad app is usually resumed, not restarted, so the browser would never look for a new
    // version. Look whenever the app comes back to the screen, and every 15 minutes.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.addEventListener('pageshow', check);
    window.addEventListener('online', check);
    setInterval(check, 15 * 60 * 1000);
    // for Settings: which version is installed, and "check now"
    App.version = async () => { try { return (await caches.keys()).filter((k) => /^zeszyt-v\d+$/.test(k)).sort((a, b) => a.slice(8) - b.slice(8)).pop() || ''; } catch (e) { return ''; } };
    App.checkUpdate = async () => {
      if (!reg) return 'unsupported';
      if (navigator.onLine === false) return 'offline';
      const before = await App.version();
      try { await reg.update(); } catch (e) { return 'error'; }
      if (reg.installing || reg.waiting) {
        // the page restarts by itself as soon as the new version takes over
        await new Promise((res) => setTimeout(res, 15000));
      }
      return (await App.version()) !== before ? 'updated' : 'current';
    };
  }
  document.getElementById('fileBackup').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) Library.importBackup(f); };
  // iOS: block pinch-zooming the whole page
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
})();

async function seed() {
  const T = (x, y, w, text, size = 26, c = '#2b2b2e') => ({ t: 'text', id: uid(), x, y, w, text, size, c });
  const S = (pts, c, w, extra = {}) => ({ t: 'stroke', id: uid(), tool: 'pen', kind: 'ball', c, w, pts, ...extra });
  const wave = []; for (let x = 92; x <= 600; x += 6) wave.push(x, 205 + Math.sin(x / 38) * 3, 0.5);
  const ell = []; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2; ell.push(185 + 92 * Math.cos(a), 1190 + 58 * Math.sin(a), 0.5); }
  const items = [
    T(90, 110, 820, 'Witaj w Zeszycie!', 64, '#1d1d1f'),
    S(wave, '#2453c6', 4),
    T(90, 240, 820, 'Zeszyt do notatek na lekcjach. Pisz rysikiem, rysuj, zaznaczaj i wysyłaj notatki jako PDF.', 26, '#55554f'),
    T(90, 370, 380, 'Pisanie', 36, '#1d1d1f'),
    T(90, 420, 380, 'Wybierz pióro na górnym pasku. Stuknij narzędzie jeszcze raz, aby schować jego opcje.'),
    T(530, 370, 380, 'Nawigacja', 36, '#1d1d1f'),
    T(530, 420, 380, 'Jeden palec przewija, dwa palce powiększają. Stuknięcie dwoma palcami cofa, trzema — ponawia.'),
    T(90, 640, 380, 'Idealne kształty', 36, '#1d1d1f'),
    T(90, 690, 380, 'Narysuj koło, prostokąt, trójkąt albo linię i przytrzymaj rysik na chwilę — kształt sam się wyrówna.'),
    T(530, 640, 380, 'Przesuwanie', 36, '#1d1d1f'),
    T(530, 690, 380, 'Lasso zaznacza pismo, tekst i obrazy. Przeciągnij, aby przesunąć; kółko w rogu zmienia rozmiar.'),
    T(90, 910, 380, 'Eksport', 36, '#1d1d1f'),
    T(90, 960, 380, 'Menu ⋯ → „Eksportuj zeszyt do PDF” — wyślij notatki nauczycielowi lub zapisz w Plikach.'),
    T(530, 910, 380, 'Bez wygasania', 36, '#1d1d1f'),
    T(530, 960, 380, 'Dodaj Zeszyt do ekranu początkowego (Safari → Udostępnij). Działa offline i nie trzeba go instalować co 7 dni.'),
    { t: 'stroke', id: uid(), tool: 'hl', kind: 'ball', c: '#ffd43b', w: 26, pts: [528, 1006, 0.5, 900, 1006, 0.5] },
    S(ell, '#d2343c', 4, { sharp: true }),
    S([350, 1132, .5, 500, 1132, .5, 500, 1250, .5, 350, 1250, .5, 350, 1132, .5], '#1e8a4c', 4, { sharp: true }),
    S([660, 1130, .5, 735, 1250, .5, 585, 1250, .5, 660, 1130, .5], '#6b3fc4', 4, { sharp: true }),
    S([790, 1190, .5, 910, 1190, .5], '#1c1c1e', 4),
  ];
  const p1 = { id: uid(), paper: 'dots', items };
  const p2 = { id: uid(), paper: 'lined', items: [T(120, 150, 700, 'Wypróbuj tutaj: pisz, zakreślaj, wymazuj ✍️', 28, '#2453c6')] };
  const now = Date.now();
  const nb = { id: uid(), title: 'Witaj w Zeszycie', color: '#1f5c4a', paper: 'dots', folder: null, fav: false, created: now, updated: now + 1000, opened: 0, trashed: 0, pages: [p1.id, p2.id] };
  p1.nb = p2.nb = nb.id;
  await DB.putMany('pages', [p1, p2]);
  await DB.put('notebooks', nb);
  App.notebooks.push(nb);
  await createNotebook({ title: 'Matematyka', color: '#2c4a86', paper: 'grid' });
  const n3 = await createNotebook({ title: 'Notatki', color: '#c99a2e', paper: 'lined' });
  n3.band = true; await DB.put('notebooks', n3);
}
