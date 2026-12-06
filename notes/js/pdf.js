// Builds a PDF from page images (no third-party libraries).
const PDF = (() => {
  async function fromPages(pages, scale = 1.7) {
    const imgs = [];
    for (const p of pages) {
      const cv = await R.renderPage(p, scale);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      imgs.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
      cv.width = cv.height = 0;
    }
    return build(imgs);
  }
  function build(imgs) {
    const enc = new TextEncoder(); const chunks = []; const off = []; let pos = 0;
    const push = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); pos += b.length; };
    const obj = (id, body) => { off[id] = pos; push(`${id} 0 obj\n${body}\nendobj\n`); };
    const PWpt = 595.28, PHpt = 841.89, n = imgs.length;
    push('%PDF-1.4\n%âãÏÓ\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${n} >>`);
    imgs.forEach((im, i) => {
      const pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
      obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PWpt} ${PHpt}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
      const cs = `q ${PWpt} 0 0 ${PHpt} 0 0 cm /Im0 Do Q`;
      obj(cid, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
      off[iid] = pos;
      push(`${iid} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`);
      push(im.bytes); push('\nendstream\nendobj\n');
    });
    const total = 3 + n * 3, xref = pos;
    let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let i = 1; i < total; i++) x += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }
  return { fromPages };
})();
