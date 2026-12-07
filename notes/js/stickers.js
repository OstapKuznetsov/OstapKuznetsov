// Sticker panel: built-in packs (panda, fox) by category, plus your own stickers.
const Stickers = (() => {
  let tab = 'panda';
  let editing = false;

  // turn a built-in SVG sticker into a PNG, so it behaves like any photo (crop, PDF, ...)
  async function rasterize(svgUrl) {
    const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = svgUrl; });
    if (!im) return svgUrl;
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 400;
      cv.getContext('2d').drawImage(im, 0, 0, 400, 400);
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
    const body = UI.h(`<div class="stk">
      <div class="seg stk-tabs"><button data-t="panda">🐼 Panda</button><button data-t="fox">🦊 Lisek</button><button data-t="own">⭐ Moje</button></div>
      <div class="stk-list"></div></div>`);
    const list = body.querySelector('.stk-list');
    let closeModal = null;
    const pick = async (src) => { closeModal && closeModal(null); onPick(src); };

    async function render() {
      body.querySelectorAll('.stk-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
      list.innerHTML = '';
      if (tab !== 'own') {
        const all = StickerArt.all().filter((s) => s.pack === tab);
        StickerArt.RUBRICS.forEach(([rid, rname]) => {
          const items = all.filter((s) => s.rubric === rid);
          if (!items.length) return;
          list.appendChild(UI.h(`<div class="stk-head">${UI.esc(rname)}</div>`));
          const g = UI.h('<div class="stk-grid"></div>');
          items.forEach((s) => {
            const b = UI.h(`<button class="stk-item" aria-label="${UI.esc(s.name)}"><img alt="" src="${StickerArt.url(s.svg)}"></button>`);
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
    body.querySelectorAll('.stk-tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; editing = false; render(); }; });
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
