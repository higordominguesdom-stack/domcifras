// Gera o PDF de um repertório no padrão dos PDFs de cifras: capa com índice e uma música por página.
const BROWN = [90, 58, 34], GOLD = [184, 137, 43], INK = [34, 26, 20], GREY = [120, 110, 100], RED = [178, 34, 34];
const W = 595.28, H = 841.89, MX = 72, TOP = 64, BOTTOM = 56;

let libPromise;
function loadLib() {
  if (window.jspdf) return Promise.resolve();
  return libPromise ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    s.onload = ok; s.onerror = () => { libPromise = null; fail(new Error('Sem internet para carregar o gerador de PDF')); };
    document.head.append(s);
  });
}
async function logoData() {
  try { const b = await (await fetch('logo-pdf.png')).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch { return null; }
}
// Troca caracteres que as fontes padrão do PDF não têm.
const safe = s => (s || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\x00-\xff·]/g, '');

/**
 * rep: {name, when}; items: [{song, shift}] ; helpers: {trLine, tomOf, useFlat, fmtDate}
 */
export async function buildPdf(rep, items, h) {
  await loadLib();
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const head = safe(rep.name).toUpperCase();
  const logo = await logoData();
  const first = logo ? 14 : 16, PER = 24; // músicas no índice: 1ª página (capa) e seguintes
  const idxPages = 1 + Math.max(0, Math.ceil((items.length - first) / PER));
  const range = ip => ip === 0 ? [0, Math.min(items.length, first)] : [first + (ip - 1) * PER, Math.min(items.length, first + ip * PER)];

  // Planeja as páginas de cada música antes, para o índice saber o número da página.
  const plans = items.map(it => planSong(pdf, it, h));
  let page = idxPages + 1; const startPage = plans.map(p => { const s = page; page += p.pages.length; return s; });

  // ---------- capa e índice ----------
  const LINE = [228, 213, 181];
  for (let ip = 0; ip < idxPages; ip++) {
    if (ip) pdf.addPage();
    let y = 92;
    if (ip === 0) {
      if (logo) { const lh = 72, lw = lh * 360 / 284; pdf.addImage(logo, 'PNG', (W - lw) / 2, 36, lw, lh); y = 136; }
      if (rep.local) { pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(...GOLD); pdf.text(safe(rep.local).toUpperCase(), W / 2, y, { align: 'center', charSpace: 0.6 }); }
      y += 52;
      pdf.setFont('times', 'normal'); pdf.setTextColor(...BROWN);
      let fs = 34; pdf.setFontSize(fs); while (pdf.getTextWidth(safe(rep.name)) > W - 2 * MX && fs > 18) pdf.setFontSize(--fs);
      pdf.text(safe(rep.name), W / 2, y, { align: 'center' });
      y += 28;
      const when = [h.fmtDate(rep.when, true), h.fmtHora(rep.hora)].filter(Boolean).join(' · ');
      pdf.setTextColor(...INK);
      if (when) { pdf.setFont('times', 'normal'); pdf.setFontSize(12.5); pdf.text(safe(when), W / 2, y, { align: 'center' }); y += 17; }
      if (rep.obs) {
        pdf.setFont('times', 'italic'); pdf.setFontSize(12.5);
        for (const l of pdf.splitTextToSize(safe(rep.obs), W - 2 * MX - 40).slice(0, 5)) { pdf.text(l, W / 2, y, { align: 'center' }); y += 16; }
      }
      y += 40;
    } else y = 80;
    pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.8); pdf.line(MX - 20, y, W - MX + 20, y);
    const RH = 29;
    for (let i = range(ip)[0]; i < range(ip)[1]; i++) {
      const it = items[i], s = it.song, cy = y + RH / 2 + 3.5;
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5); pdf.setTextColor(...GOLD);
      pdf.text(safe(it.mom || String(i + 1).padStart(2, '0')).toUpperCase(), MX - 20, cy);
      const tx = MX + 68, pn = String(startPage[i]);
      pdf.setFont('times', 'normal'); pdf.setFontSize(11.5); pdf.setTextColor(...INK);
      let t = safe(s.t + (s.a ? ' - ' + s.a : '')), cut = false;
      while (pdf.getTextWidth(t + (cut ? '...' : '')) > W - MX + 20 - tx - 30 && t.length > 4) { t = t.slice(0, -1); cut = true; }
      if (cut) t = t.trimEnd() + '...';
      pdf.text(t, tx, cy);
      pdf.text(pn, W - MX + 20, cy, { align: 'right' });
      y += RH;
      pdf.setDrawColor(...LINE); pdf.setLineWidth(0.6); pdf.line(MX - 20, y, W - MX + 20, y);
    }
  }

  // ---------- músicas ----------
  plans.forEach((p, i) => {
    p.pages.forEach(lines => {
      pdf.addPage();
      const pg = pdf.internal.getNumberOfPages();
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(...GOLD);
      if (h.missa && items[i].mom) pdf.text(safe(items[i].mom).toUpperCase(), W - MX + 20, 36, { align: 'right' });
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...GREY);
      pdf.text(String(pg), W / 2, H - 30, { align: 'center' });
      let y = TOP;
      for (const L of lines) { drawLine(pdf, L, y, p.fs); y += L.h; }
    });
  });
  return pdf.output('blob');
}

function planSong(pdf, it, h) {
  const s = it.song, n = it.shift || 0, fl = h.useFlat(s, n);
  const raw = [];
  raw.push({ k: 'title', t: safe(s.t).toUpperCase() });
  if (s.a) raw.push({ k: 'artist', t: safe(s.a) });
  if (s.o) raw.push({ k: 'orig', t: 'Original: ' + safe(s.o) });
  raw.push({ k: 'tom', t: safe(h.tomOf(s, n)) });
  raw.push({ k: 'gap' });
  for (const l of s.lines || []) {
    const k = l[0], x = l.slice(1);
    if (k === 'b') raw.push({ k: 'gap' });
    else if (k === 's') { const [lab, c = ''] = x.split('\t'); raw.push({ k: 'sec', t: '[' + safe(lab) + ']' + (c ? '  ' : ''), c: safe(h.trLine(c, n, fl)) }); }
    else if (k === 'c') raw.push({ k: 'chord', t: safe(h.trLine(x, n, fl)) });
    else raw.push({ k: 'lyric', t: safe(x) });
  }
  const avail = H - TOP - BOTTOM, width = W - 2 * MX + 30;
  const maxChars = Math.max(...raw.map(r => (r.t || '').length + (r.c || '').length), 1);
  const measure = fs => raw.reduce((a, r) => a + heightOf(r, fs), 0);
  let fs = 11;
  while (fs > 8 && (measure(fs) > avail || maxChars * 0.6 * fs > width)) fs -= 0.5;
  raw.forEach(r => r.h = heightOf(r, fs));
  // Se não couber em uma página, continua na seguinte sem separar acorde da letra.
  const pages = []; let cur = [], used = 0;
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i], pair = r.k === 'chord' && raw[i + 1] && raw[i + 1].k === 'lyric' ? r.h + raw[i + 1].h : r.h;
    if (used + pair > avail && cur.length) { pages.push(cur); cur = []; used = 0; if (r.k === 'gap') continue; }
    cur.push(r); used += r.h;
  }
  if (cur.length) pages.push(cur);
  return { fs, pages };
}
function heightOf(r, fs) {
  return r.k === 'title' ? fs * 1.55 : r.k === 'gap' ? fs * 0.6 : r.k === 'orig' ? fs * 1.05 : fs * 1.16;
}
function drawLine(pdf, r, y, fs) {
  const x = MX - 10;
  if (r.k === 'gap') return;
  if (r.k === 'title') { pdf.setFont('courier', 'bold'); pdf.setFontSize(fs + 3); pdf.setTextColor(...INK); pdf.text(r.t, x, y + fs); return; }
  if (r.k === 'artist') { pdf.setFont('courier', 'normal'); pdf.setFontSize(fs); pdf.setTextColor(...INK); pdf.text(r.t, x, y + fs * 0.9); return; }
  if (r.k === 'orig') { pdf.setFont('courier', 'italic'); pdf.setFontSize(fs - 2); pdf.setTextColor(...INK); pdf.text(r.t, x, y + fs * 0.85); return; }
  if (r.k === 'tom') { pdf.setFont('courier', 'bold'); pdf.setFontSize(fs); pdf.setTextColor(...INK); pdf.text('Tom: ', x, y + fs * 0.9); pdf.setTextColor(...RED); pdf.text(r.t, x + pdf.getTextWidth('Tom: '), y + fs * 0.9); return; }
  pdf.setFontSize(fs);
  if (r.k === 'sec') { pdf.setFont('courier', 'bold'); pdf.setTextColor(...INK); pdf.text(r.t, x, y + fs * 0.9); if (r.c) { pdf.setTextColor(...RED); pdf.text(r.c, x + pdf.getTextWidth(r.t), y + fs * 0.9); } return; }
  if (r.k === 'chord') { pdf.setFont('courier', 'bold'); pdf.setTextColor(...RED); pdf.text(r.t, x, y + fs * 0.9); return; }
  pdf.setFont('courier', 'normal'); pdf.setTextColor(...INK); pdf.text(r.t, x, y + fs * 0.9);
}
