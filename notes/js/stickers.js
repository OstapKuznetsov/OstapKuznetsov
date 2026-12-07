// Sticker panel: 12 animal packs (with or without captions), decorations and your own stickers.
const Stickers = (() => {
  let tab = 'panda';
  let caps = true;   // animal stickers: with or without captions
  let editing = false;

  // turn a built-in SVG sticker into a PNG, so it behaves like any photo (crop, PDF, ...)
  async function rasterize(svgUrl) {
    const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = svgUrl; });
    if (!im) return svgUrl;
    try {
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth || 400; cv.height = im.naturalHeight || 400;
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      return cv.toDataURL('image/png');
    } catch (e) { return svgUrl; }
  }

  // own stickers: shrink to 512 px and keep transparency
  async function addFromFiles(files) {
    let n = 0;
    for (const f of files) {
      try {
        const url = URL.createObjectURL(f);
        const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
        URL.revokeObjectURL(url);
        if (!im) continue;
        const k = Math.min(1, 512 / Math.max(im.naturalWidth, im.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        await addOwn(cv.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9));
        n++;
      } catch (e) { /* skip this file */ }
    }
    return n;
  }
  const addOwn = (src) => DB.put('stickers', { id: uid(), src, created: Date.now() });

  function open(onPick) {
    const tabs = [...StickerArt.ANIMALS.map(([id, name, emo]) => [id, `${emo} ${name}`]), ['decor', '✨ Ozdoby'], ['own', '⭐ Moje']];
    const body = UI.h(`<div class="stk">
      <div class="seg stk-tabs">${tabs.map(([id, t]) => `<button data-t="${id}">${t}</button>`).join('')}</div>
      <div class="seg stk-mode"><button data-c="1">Z napisami</button><button data-c="0">Bez napisów</button></div>
      <div class="stk-list"></div></div>`);
    const list = body.querySelector('.stk-list');
    let closeModal = null;
    const pick = async (src) => { closeModal && closeModal(null); onPick(src); };

    async function render() {
      body.querySelectorAll('.stk-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
      body.querySelector('.stk-mode').hidden = tab === 'decor' || tab === 'own';
      body.querySelectorAll('.stk-mode button').forEach((b) => b.classList.toggle('on', (b.dataset.c === '1') === caps));
      list.innerHTML = '';
      if (tab !== 'own') {
        const isDecor = tab === 'decor';
        const all = isDecor ? StickerArt.decor() : StickerArt.pack(tab, caps);
        (isDecor ? StickerArt.DECOR_RUBRICS : StickerArt.RUBRICS).forEach(([rid, rname]) => {
          const items = all.filter((s) => s.rubric === rid);
          if (!items.length) return;
          list.appendChild(UI.h(`<div class="stk-head">${UI.esc(rname)}</div>`));
          const g = UI.h(`<div class="stk-grid"></div>`);
          items.forEach((s) => {
            const b = UI.h(`<button class="stk-item" ${s.w > s.h * 1.5 ? `style="grid-column:span 3;aspect-ratio:${s.w}/${s.h}"` : ''} aria-label="${UI.esc(s.name)}"><img alt="" loading="lazy" src="${StickerArt.url(s.svg)}"></button>`);
            b.onclick = async () => pick(await rasterize(StickerArt.url(s.svg)));
            g.appendChild(b);
          });
          list.appendChild(g);
        });
        return;
      }
      const own = (await DB.all('stickers')).sort((a, b) => a.created - b.created);
      const head = UI.h(`<div class="stk-head stk-own-head"><span>Moje naklejki</span>${own.length ? `<button class="ghost sm">${editing ? 'Gotowe' : 'Edytuj'}</button>` : ''}</div>`);
      const eb = head.querySelector('button');
      if (eb) eb.onclick = () => { editing = !editing; render(); };
      list.appendChild(head);
      const g = UI.h('<div class="stk-grid"></div>');
      const add = UI.h(`<button class="stk-item stk-add">${ICON('plus')}<span>Dodaj</span></button>`);
      add.onclick = () => document.getElementById('fileSticker').click();
      g.appendChild(add);
      own.forEach((s) => {
        const b = UI.h(`<button class="stk-item ${editing ? 'shake' : ''}"><img alt="" src="${s.src}">${editing ? `<span class="stk-del">${ICON('close')}</span>` : ''}</button>`);
        b.onclick = async () => {
          if (!editing) { pick(s.src); return; }
          await DB.del('stickers', s.id); render();
        };
        g.appendChild(b);
      });
      list.appendChild(g);
      list.appendChild(UI.h(`<p class="muted stk-tip">Dodaj zdjęcie lub obrazek (najlepiej PNG z przezroczystym tłem). Możesz też zaznaczyć obraz na stronie lassem i stuknąć „Naklejka”.</p>`));
    }
    body.querySelectorAll('.stk-tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; editing = false; render(); list.scrollTop = 0; }; });
    body.querySelectorAll('.stk-mode button').forEach((b) => { b.onclick = () => { caps = b.dataset.c === '1'; render(); }; });
    const fileInp = document.getElementById('fileSticker');
    fileInp.onchange = async (e) => {
      const fs = [...e.target.files]; e.target.value = '';
      if (!fs.length) return;
      const n = await addFromFiles(fs);
      UI.toast(n ? `Dodano ${UI.plural(n, 'naklejkę', 'naklejki', 'naklejek')}` : 'Nie udało się wczytać obrazu');
      tab = 'own'; render();
    };
    render();
    UI.modal({ title: 'Naklejki', body, wide: true, onOpen: (m, close) => { closeModal = close; } });
  }

  return { open, addOwn };
})();
