// Library: notebook list, folders, favourites, trash, settings.
const App = { notebooks: [], folders: [], settings: { penOnly: null, sort: 'updated', hideHint: false } };
App.saveSettings = () => DB.put('meta', { k: 'settings', v: App.settings });
App.isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const COVERS = ['#1f5c4a', '#2c4a86', '#c99a2e', '#a63d40', '#5b3f8c', '#2b2b30', '#d4733a', '#2f8a8f', '#7a8b3c', '#c75b8a'];

async function createNotebook({ title, color, paper, folder = null }) {
  const now = Date.now();
  const page = { id: uid(), paper, items: [] };
  const nb = { id: uid(), title: title || 'Nowy zeszyt', color, paper, folder, fav: false, created: now, updated: now, opened: now, trashed: 0, pages: [page.id] };
  page.nb = nb.id;
  await DB.put('pages', page);
  await DB.put('notebooks', nb);
  App.notebooks.push(nb);
  return nb;
}
const saveNb = (nb) => DB.put('notebooks', nb);

async function exportNotebookPdf(nb, pagesArg) {
  const done = UI.busy('Tworzę PDF…');
  try {
    const pages = pagesArg || (await DB.getMany('pages', nb.pages)).filter(Boolean);
    const blob = await PDF.fromPages(pages);
    done();
    await UI.shareFile(blob, safeName(nb.title) + '.pdf');
  } catch (e) { done(); UI.toast('Nie udało się utworzyć PDF'); console.error(e); }
}
const safeName = (s) => (s || 'zeszyt').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'zeszyt';

function paperPicker(selected, onPick) {
  const wrap = UI.h('<div class="papers"></div>');
  Paper.all.forEach((t) => {
    const o = UI.h(`<button class="paper-opt ${t.id === selected ? 'on' : ''}"><div class="pv"><div></div></div><span>${t.name}</span></button>`);
    const inner = o.querySelector('.pv > div');
    o.onclick = () => { wrap.querySelectorAll('.paper-opt').forEach((x) => x.classList.remove('on')); o.classList.add('on'); onPick(t.id); };
    wrap.appendChild(o);
    requestAnimationFrame(() => { const w = o.querySelector('.pv').clientWidth; inner.style.width = '100%'; inner.style.height = '100%'; Paper.css(inner, t.id, Math.max(0.2, w / 1000 * 2.4)); });
  });
  return wrap;
}
function colorPicker(selected, onPick) {
  const wrap = UI.h('<div class="swatches"></div>');
  COVERS.forEach((c) => {
    const s = UI.h(`<button class="swatch ${c === selected ? 'on' : ''}" style="--c:${c}" aria-label="Kolor"></button>`);
    s.onclick = () => { wrap.querySelectorAll('.swatch').forEach((x) => x.classList.remove('on')); s.classList.add('on'); onPick(c); };
    wrap.appendChild(s);
  });
  return wrap;
}

const Library = (() => {
  let view = { kind: 'all' };
  let query = '';
  const SORTS = [['updated', 'Ostatnio zmienione'], ['title', 'Nazwa'], ['created', 'Data utworzenia']];
  const $ = (id) => document.getElementById(id);

  function init() {
    UI.fillIcons($('library'));
    $('btnNew').onclick = newNotebook;
    $('search').oninput = (e) => { query = e.target.value.trim().toLowerCase(); renderGrid(); };
    $('btnSort').onclick = (e) => UI.menu(e.currentTarget, [{ label: 'Sortuj według' }, ...SORTS.map(([k, t]) => ({ text: t, check: App.settings.sort === k, on: () => { App.settings.sort = k; App.saveSettings(); renderGrid(); } }))]);
    $('btnMenu').onclick = () => toggleSide(true);
    $('scrim').onclick = () => toggleSide(false);
    $('btnSettings').onclick = () => { toggleSide(false); openSettings(); };
    $('btnEmptyTrash').onclick = emptyTrash;
  }
  const toggleSide = (on) => { $('sidebar').classList.toggle('open', on); $('scrim').classList.toggle('open', on); };

  function visible() {
    let l = App.notebooks.filter((n) => (view.kind === 'trash' ? n.trashed : !n.trashed));
    if (view.kind === 'fav') l = l.filter((n) => n.fav);
    if (view.kind === 'folder') l = l.filter((n) => n.folder === view.id);
    if (query) l = l.filter((n) => n.title.toLowerCase().includes(query));
    if (view.kind === 'recent') return l.filter((n) => n.opened).sort((a, b) => b.opened - a.opened).slice(0, 12);
    const s = App.settings.sort;
    if (s === 'title') l.sort((a, b) => a.title.localeCompare(b.title, 'pl'));
    else if (s === 'created') l.sort((a, b) => b.created - a.created);
    else l.sort((a, b) => b.updated - a.updated);
    return l;
  }
  function title() {
    if (view.kind === 'recent') return 'Ostatnio otwarte';
    if (view.kind === 'fav') return 'Ulubione';
    if (view.kind === 'trash') return 'Kosz';
    if (view.kind === 'folder') { const f = App.folders.find((x) => x.id === view.id); return f ? f.name : 'Folder'; }
    return 'Wszystkie zeszyty';
  }

  function render() { renderNav(); renderGrid(); renderHint(); renderStorage(); }

  function renderNav() {
    const nav = $('nav'); nav.innerHTML = '';
    const live = App.notebooks.filter((n) => !n.trashed);
    const item = (icon, text, v, count, extra = '') => {
      const on = view.kind === v.kind && view.id === v.id;
      const b = UI.h(`<button class="nav-item ${on ? 'on' : ''} ${extra}">${ICON(icon)}<span>${UI.esc(text)}</span>${count != null ? `<em>${count}</em>` : ''}</button>`);
      b.onclick = () => { view = v; toggleSide(false); render(); $('libMain').scrollTop = 0; };
      nav.appendChild(b);
    };
    item('book', 'Wszystkie zeszyty', { kind: 'all' }, live.length);
    item('clock', 'Ostatnio otwarte', { kind: 'recent' });
    item('star', 'Ulubione', { kind: 'fav' }, live.filter((n) => n.fav).length || null);
    const sec = UI.h(`<div class="nav-sec"><span>FOLDERY</span><button class="icon-btn sm" aria-label="Nowy folder">${ICON('plus')}</button></div>`);
    sec.querySelector('button').onclick = newFolder;
    nav.appendChild(sec);
    App.folders.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl')).forEach((f) => item('folder', f.name, { kind: 'folder', id: f.id }, live.filter((n) => n.folder === f.id).length));
    if (!App.folders.length) { const b = UI.h(`<button class="nav-item dim">${ICON('folderPlus')}<span>Nowy folder</span></button>`); b.onclick = newFolder; nav.appendChild(b); }
    nav.appendChild(UI.h('<div style="height:14px"></div>'));
    item('trash', 'Kosz', { kind: 'trash' }, App.notebooks.filter((n) => n.trashed).length || null);
  }

  function renderGrid() {
    const l = visible();
    $('libTitle').textContent = title();
    $('libCount').textContent = UI.plural(l.length, 'zeszyt', 'zeszyty', 'zeszytów');
    $('trashBar').hidden = !(view.kind === 'trash' && l.length);
    $('btnNew').hidden = view.kind === 'trash';
    // folder menu next to the title
    let fm = document.getElementById('folderMore');
    if (view.kind === 'folder') {
      if (!fm) { fm = UI.h(`<button class="icon-btn" id="folderMore" aria-label="Opcje folderu">${ICON('more')}</button>`); $('libTitle').parentElement.appendChild(fm); }
      fm.onclick = (e) => folderMenu(e.currentTarget, view.id);
    } else if (fm) fm.remove();

    const g = $('grid'); g.innerHTML = '';
    l.forEach((nb) => g.appendChild(card(nb)));
    const em = $('empty');
    em.hidden = l.length > 0;
    if (!l.length) {
      em.innerHTML = query ? `<b>Nic nie znaleziono</b>Spróbuj innej nazwy.` :
        view.kind === 'trash' ? '<b>Kosz jest pusty</b>' :
        view.kind === 'fav' ? '<b>Brak ulubionych</b>Stuknij gwiazdkę na okładce, aby dodać zeszyt do ulubionych.' :
        '<b>Brak zeszytów</b>Stuknij „Nowy”, aby założyć pierwszy zeszyt.';
    }
  }

  function card(nb) {
    const n = nb.pages.length;
    const c = UI.h(`<div class="card" role="button" tabindex="0">
      <div class="cover" style="--c:${nb.color}">${nb.band ? '<div class="band"></div>' : ''}<div class="label"></div>
        ${nb.trashed ? '' : `<button class="fav ${nb.fav ? 'on' : ''}" aria-label="Ulubione">${ICON(nb.fav ? 'starFill' : 'star')}</button>`}</div>
      <div class="meta"><div><div class="name"></div><div class="sub">${UI.when(nb.updated)} · ${UI.plural(n, 'strona', 'strony', 'stron')}</div></div>
        <button class="icon-btn" aria-label="Opcje">${ICON('more')}</button></div></div>`);
    c.querySelector('.label').textContent = nb.title;
    c.querySelector('.name').textContent = nb.title;
    c.onclick = () => { if (nb.trashed) cardMenu(c.querySelector('.meta .icon-btn'), nb); else Editor.open(nb); };
    const fav = c.querySelector('.fav');
    if (fav) fav.onclick = (e) => { e.stopPropagation(); nb.fav = !nb.fav; saveNb(nb); render(); };
    c.querySelector('.meta .icon-btn').onclick = (e) => { e.stopPropagation(); cardMenu(e.currentTarget, nb); };
    return c;
  }

  function cardMenu(anchor, nb) {
    if (nb.trashed) {
      UI.menu(anchor, [
        { icon: 'restore', text: 'Przywróć', on: () => { nb.trashed = 0; saveNb(nb); render(); UI.toast('Przywrócono zeszyt'); } },
        { icon: 'trash', text: 'Usuń na zawsze', danger: true, on: async () => {
          if (await UI.confirm('Usunąć na zawsze?', `Zeszytu „${nb.title}” nie będzie można odzyskać.`)) { await deleteForever([nb]); render(); }
        } },
      ]);
      return;
    }
    UI.menu(anchor, [
      { icon: 'book', text: 'Otwórz', on: () => Editor.open(nb) },
      { icon: 'edit', text: 'Zmień nazwę', on: async () => { const t = await UI.prompt('Zmień nazwę', nb.title, 'Nazwa zeszytu'); if (t) { nb.title = t; saveNb(nb); render(); } } },
      { icon: 'palette', text: 'Okładka', on: () => coverDialog(nb) },
      { icon: 'folder', text: 'Przenieś do folderu', on: () => moveDialog(anchor, nb) },
      { icon: 'copy', text: 'Duplikuj', on: () => duplicate(nb) },
      { icon: 'share', text: 'Eksportuj do PDF', on: () => exportNotebookPdf(nb) },
      '-',
      { icon: 'trash', text: 'Przenieś do kosza', danger: true, on: () => { nb.trashed = Date.now(); saveNb(nb); render(); UI.toast('Przeniesiono do kosza'); } },
    ]);
  }

  async function coverDialog(nb) {
    let color = nb.color, band = !!nb.band;
    const body = UI.h('<div></div>');
    body.appendChild(colorPicker(color, (c) => { color = c; }));
    const row = UI.h(`<div class="set-row" style="margin-top:12px"><div>Gumka na okładce</div><button class="switch ${band ? 'on' : ''}"></button></div>`);
    row.querySelector('.switch').onclick = (e) => { band = !band; e.currentTarget.classList.toggle('on', band); };
    body.appendChild(row);
    const ok = await UI.modal({ title: 'Okładka', body, buttons: [{ text: 'Anuluj', value: false }, { text: 'Gotowe', primary: true, value: true }] });
    if (ok) { nb.color = color; nb.band = band; saveNb(nb); render(); }
  }

  function moveDialog(anchor, nb) {
    UI.menu(anchor, [
      { label: 'Przenieś do' },
      { icon: 'book', text: 'Bez folderu', check: !nb.folder, on: () => { nb.folder = null; saveNb(nb); render(); } },
      ...App.folders.map((f) => ({ icon: 'folder', text: f.name, check: nb.folder === f.id, on: () => { nb.folder = f.id; saveNb(nb); render(); UI.toast('Przeniesiono do „' + f.name + '”'); } })),
      '-',
      { icon: 'folderPlus', text: 'Nowy folder…', on: async () => { const f = await newFolder(); if (f) { nb.folder = f.id; saveNb(nb); render(); } } },
    ]);
  }

  async function duplicate(nb) {
    const pages = (await DB.getMany('pages', nb.pages)).filter(Boolean);
    const now = Date.now();
    const copy = { ...nb, id: uid(), title: nb.title + ' (kopia)', created: now, updated: now, opened: 0, fav: false };
    const newPages = pages.map((p) => ({ ...p, id: uid(), nb: copy.id }));
    copy.pages = newPages.map((p) => p.id);
    await DB.putMany('pages', newPages); await DB.put('notebooks', copy);
    App.notebooks.push(copy); render(); UI.toast('Utworzono kopię');
  }

  async function deleteForever(list) {
    for (const nb of list) {
      await DB.delMany('pages', nb.pages); await DB.del('notebooks', nb.id);
      App.notebooks = App.notebooks.filter((x) => x !== nb);
    }
    renderStorage();
  }
  async function emptyTrash() {
    const l = App.notebooks.filter((n) => n.trashed);
    if (!l.length) return;
    if (await UI.confirm('Opróżnić kosz?', `${UI.plural(l.length, 'zeszyt zostanie usunięty', 'zeszyty zostaną usunięte', 'zeszytów zostanie usuniętych')} na zawsze.`)) { await deleteForever(l); render(); }
  }

  async function newFolder() {
    const name = await UI.prompt('Nowy folder', '', 'np. Matematyka', 'Utwórz');
    if (!name) return null;
    const f = { id: uid(), name, created: Date.now() };
    await DB.put('folders', f); App.folders.push(f); render();
    return f;
  }
  function folderMenu(anchor, id) {
    const f = App.folders.find((x) => x.id === id); if (!f) return;
    UI.menu(anchor, [
      { icon: 'edit', text: 'Zmień nazwę folderu', on: async () => { const n = await UI.prompt('Zmień nazwę folderu', f.name); if (n) { f.name = n; DB.put('folders', f); render(); } } },
      { icon: 'trash', text: 'Usuń folder', danger: true, on: async () => {
        if (!(await UI.confirm('Usunąć folder?', 'Zeszyty z tego folderu nie zostaną usunięte — trafią do „Wszystkie zeszyty”.'))) return;
        App.notebooks.filter((n) => n.folder === id).forEach((n) => { n.folder = null; saveNb(n); });
        await DB.del('folders', id); App.folders = App.folders.filter((x) => x !== f); view = { kind: 'all' }; render();
      } },
    ]);
  }

  async function newNotebook() {
    let color = COVERS[App.notebooks.length % COVERS.length], paper = 'lined';
    const body = UI.h(`<div><input type="text" class="field" maxlength="80" placeholder="np. Historia" value="Nowy zeszyt">
      <div class="form-label">Okładka</div><div class="c"></div><div class="form-label">Papier</div><div class="p"></div></div>`);
    body.querySelector('.c').appendChild(colorPicker(color, (c) => { color = c; }));
    body.querySelector('.p').appendChild(paperPicker(paper, (p) => { paper = p; }));
    const inp = body.querySelector('input');
    const ok = await UI.modal({ title: 'Nowy zeszyt', body, buttons: [{ text: 'Anuluj', value: false }, { text: 'Utwórz', primary: true, value: true }] });
    if (!ok) return;
    const nb = await createNotebook({ title: inp.value.trim(), color, paper, folder: view.kind === 'folder' ? view.id : null });
    Editor.open(nb);
  }

  function renderHint() {
    const el = $('installHint');
    const show = !App.isStandalone() && !App.settings.hideHint;
    el.hidden = !show;
    if (!show) return;
    el.innerHTML = `${ICON('download')}<div><b>Zainstaluj Zeszyt na iPadzie</b>W Safari stuknij <b style="display:inline">Udostępnij</b> ${ICON('share').replace('<svg', '<svg style="width:16px;height:16px;vertical-align:-3px"')} → <b style="display:inline">Do ekranu początkowego</b>. Aplikacja działa bez internetu, nie wygasa po 7 dniach i nie trzeba jej przeinstalowywać.</div><button class="icon-btn sm" aria-label="Zamknij">${ICON('close')}</button>`;
    el.querySelector('button').onclick = () => { App.settings.hideHint = true; App.saveSettings(); renderHint(); };
  }

  async function renderStorage() {
    const el = $('storage');
    if (!navigator.storage || !navigator.storage.estimate) { el.textContent = ''; return; }
    const { usage = 0 } = await navigator.storage.estimate();
    el.textContent = `${usage > 1048576 ? (usage / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(usage / 1024)) + ' KB'} zajęte na tym urządzeniu`;
  }

  async function openSettings() {
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const body = UI.h(`<div>
      <div class="set-row"><div>Rysuj tylko rysikiem<small>Apple Pencil pisze, a palcem przewijasz i powiększasz. Włącza się samo, gdy użyjesz rysika.</small></div><button class="switch ${App.settings.penOnly ? 'on' : ''}" id="sPen"></button></div>
      <div class="set-row"><div>Kopia zapasowa<small>Zapisz wszystkie zeszyty w jednym pliku (np. w Plikach lub na iCloud Drive).</small></div><button class="ghost" id="sBackup">Zapisz</button></div>
      <div class="set-row"><div>Przywróć z kopii<small>Wczytaj plik kopii zapasowej. Istniejące zeszyty zostaną zachowane.</small></div><button class="ghost" id="sRestore">Wczytaj</button></div>
      <div class="set-row"><div>Instalacja na iPadzie<small>${App.isStandalone() ? 'Aplikacja jest zainstalowana ✓' : 'Safari → Udostępnij → Do ekranu początkowego'}. Zainstalowana aplikacja działa offline i nigdy nie wygasa — nie trzeba jej przeinstalowywać co 7 dni.</small></div></div>
      <div class="set-row"><div>Wersja aplikacji<small id="sVer">Sprawdzanie…</small></div><button class="ghost" id="sUpd">Sprawdź aktualizacje</button></div>
      <div class="set-row"><div>Dane<small>Notatki są przechowywane tylko na tym urządzeniu${persisted ? ' (pamięć trwała włączona)' : ''}. Rób czasem kopię zapasową.</small></div></div>
    </div>`);
    body.querySelector('#sPen').onclick = (e) => { App.settings.penOnly = !App.settings.penOnly; e.currentTarget.classList.toggle('on', App.settings.penOnly); App.saveSettings(); };
    if (App.version) App.version().then((v) => { body.querySelector('#sVer').textContent = v ? 'Zainstalowana wersja: ' + v.slice(7) : 'Brak informacji o wersji'; });
    else body.querySelector('#sVer').textContent = 'Tryb bez offline';
    body.querySelector('#sUpd').onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Sprawdzam…';
      const r = App.checkUpdate ? await App.checkUpdate() : 'unsupported';
      b.disabled = false; b.textContent = 'Sprawdź aktualizacje';
      UI.toast({ current: 'Masz najnowszą wersję', updated: 'Zaktualizowano — uruchom aplikację ponownie', offline: 'Brak internetu', error: 'Nie udało się sprawdzić — spróbuj za chwilę', unsupported: 'Aktualizacje niedostępne w tym trybie' }[r] || 'Gotowe', 2600);
      if (r === 'updated') { const v = await App.version(); body.querySelector('#sVer').textContent = 'Zainstalowana wersja: ' + v.slice(7); }
    };
    body.querySelector('#sBackup').onclick = exportBackup;
    body.querySelector('#sRestore').onclick = () => $('fileBackup').click();
    UI.modal({ title: 'Ustawienia', body, wide: true });
  }

  async function exportBackup() {
    const done = UI.busy('Przygotowuję kopię…');
    try {
      const data = { app: 'zeszyt', v: 1, at: Date.now(), notebooks: await DB.all('notebooks'), folders: await DB.all('folders'), pages: await DB.all('pages'), stickers: await DB.all('stickers') };
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      done();
      const d = new Date();
      await UI.shareFile(blob, `zeszyt-kopia-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`);
    } catch (e) { done(); UI.toast('Nie udało się zapisać kopii'); }
  }
  async function importBackup(file) {
    const done = UI.busy('Wczytuję kopię…');
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'zeszyt' || !Array.isArray(data.notebooks)) throw new Error('bad');
      await DB.putMany('pages', data.pages || []);
      await DB.putMany('folders', data.folders || []);
      await DB.putMany('stickers', data.stickers || []);
      await DB.putMany('notebooks', data.notebooks);
      App.notebooks = await DB.all('notebooks'); App.folders = await DB.all('folders');
      done(); UI.closeMenu(); document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
      render(); UI.toast(`Wczytano ${UI.plural(data.notebooks.length, 'zeszyt', 'zeszyty', 'zeszytów')}`);
    } catch (e) { done(); UI.toast('To nie jest plik kopii Zeszytu'); }
  }

  return { init, render, importBackup, renderStorage };
})();
