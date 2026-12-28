import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { buildPdf } from './pdf.js?v=17';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDoLk6RLGRr8iH8R7aZGvtBHypG0hM3Caw',
  authDomain: 'domcifras-6beab.firebaseapp.com',
  projectId: 'domcifras-6beab',
  storageBucket: 'domcifras-6beab.firebasestorage.app',
  messagingSenderId: '1057438553640',
  appId: '1:1057438553640:web:b6dd8aa88fff5cca73071d'
};
// Pasta "Cifras" no Google Drive
const FOLDER = '12fHef35NO2c8XPTqw6TNc9TELoUtJfXh';
const CHUNKS = 16;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch { db = initializeFirestore(app, {}); }

const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = document.createElement(tag); if (props) for (const k in props) { if (k === 'on') for (const ev in props.on) e.addEventListener(ev, props.on[ev]); else if (k in e && k !== 'list') e[k] = props[k]; else e.setAttribute(k, props[k]); } for (const c of kids) if (c != null) e.append(c); return e; };
const plain = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const store = { get(k, d) { try { const v = localStorage.getItem('dom.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('dom.' + k, JSON.stringify(v)); } catch {} } };

/* ---------- acordes ---------- */
const SH = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FL = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const IDX = {C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11,Cb:11,Fb:4,'E#':5,'B#':0};
const CHORD = /^[A-G][#b]?(?:[0-9mM#b°º+()\-øΔ]|sus|add|dim|aug|maj|min|\/[A-G][#b]?)*$/;
const isTok = w => CHORD.test(w) || /^(\||\|\||\(?\d+x\)?|\(|\)|-+|\/|%|\.+)$/i.test(w);
const note = (x, n, fl) => { const i = IDX[x]; return i === undefined ? x : (fl ? FL : SH)[((i + n) % 12 + 12) % 12]; };
const chord = (c, n, fl) => { const m = c.match(/^([A-G][#b]?)([^/]*)(\/([A-G][#b]?)(.*))?$/); if (!m || !n || !CHORD.test(c)) return c; return note(m[1], n, fl) + m[2] + (m[3] ? '/' + note(m[4], n, fl) + m[5] : ''); };
const trLine = (s, n, fl) => { if (!n) return s; let out = ''; s.replace(/\S+/g, (t, p) => { out = out.padEnd(Math.max(p, out ? out.length + 1 : 0)) + chord(t, n, fl); return t; }); return out; };
const useFlat = (s, n) => { const k = (s.tom || '').match(/^([A-G][#b]?)/); if (!k) return false; if (!n) return k[1].includes('b'); return [5, 10, 3, 8, 1].includes(((IDX[k[1]] + n) % 12 + 12) % 12); };
const tomOf = (s, n) => { const k = (s.tom || '').match(/^([A-G][#b]?)(.*)$/); return k ? note(k[1], n, useFlat(s, n)) + k[2] : (s.tom || '?'); };

/* ---------- leitura das cifras ---------- */
// Cada linha guardada como texto com prefixo: "c" acordes, "l" letra, "s" seção (rótulo\tacordes), "b" linha em branco.
function parseText(L, name) {
  L = L.map(x => x.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\s+$/, ''));
  while (L.length && !L[0].trim()) L.shift();
  while (L.length && !L[L.length - 1].trim()) L.pop();
  const s = { t: '', a: '', o: '', tom: '', lines: [] };
  let i = 0; const head = [];
  while (i < L.length && head.length < 4) {
    const x = L[i].trim();
    if (!x) { i++; continue; }
    if (/^tom\s*:/i.test(x)) { s.tom = x.replace(/^tom\s*:\s*/i, '').split(/\s+/)[0] || ''; i++; break; }
    if (/^original\s*:/i.test(x)) { s.o = x.replace(/^original\s*:\s*/i, ''); i++; continue; }
    if (/^\[|^(intro|refr|estrofe)/i.test(x) || x.split(/\s+/).every(isTok)) break;
    head.push(x); i++;
  }
  s.t = head[0] || name.replace(/\.(docx?|gdoc)$/i, '').split(' - ')[0];
  s.a = head.slice(1).join(' · ').replace(/^\((.*)\)$/, '$1');
  if (s.t === s.t.toUpperCase()) s.t = s.t.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  const last = () => s.lines[s.lines.length - 1];
  for (; i < L.length; i++) {
    const x = L[i], t = x.trim();
    if (!t) { if (s.lines.length && last() !== 'b') s.lines.push('b'); continue; }
    let m = t.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (m && !CHORD.test(m[1])) { s.lines.push('s' + m[1] + '\t' + m[2]); continue; }
    m = t.match(/^(intro|introdução|fim|final|solo|ponte|interlúdio|refrão|refrao)\.?\s*:\s*(.*)$/i);
    if (m && (!m[2] || m[2].split(/\s+/).every(isTok))) { s.lines.push('s' + m[1][0].toUpperCase() + m[1].slice(1) + '\t' + m[2]); continue; }
    if (/^tom\s*:/i.test(t) && !s.tom) { s.tom = t.replace(/^tom\s*:\s*/i, '').split(/\s+/)[0]; continue; }
    s.lines.push((t.split(/\s+/).every(isTok) ? 'c' : 'l') + x);
  }
  if (!s.tom) {
    const f = s.lines.find(l => l[0] === 'c' || (l[0] === 's' && l.split('\t')[1]));
    const c = f && (f[0] === 'c' ? f.slice(1) : f.split('\t')[1]).trim().split(/\s+/).find(w => CHORD.test(w));
    s.tom = c ? c.replace(/^([A-G][#b]?m?).*/, '$1') : '';
  }
  return s;
}
async function parseDocx(buf, name) {
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const L = [];
  for (const p of d.getElementsByTagNameNS(W, 'p')) {
    let t = '';
    const walk = n => { for (const c of n.childNodes) { if (c.namespaceURI === W && c.localName === 't') t += c.textContent; else if (c.namespaceURI === W && c.localName === 'tab') t += '    '; else if (c.namespaceURI === W && (c.localName === 'br' || c.localName === 'cr')) { L.push(t); t = ''; } else if (c.nodeType === 1 && c.localName !== 'pPr' && c.localName !== 'rPr') walk(c); } };
    walk(p); L.push(t);
  }
  return parseText(L, name);
}

/* ---------- estado ---------- */
let songs = new Map(), chunks = {}, reps = new Map(), tags = [], tag = 'Todas', limit = 80;
let cur = null, shift = store.get('shift', {}), fs = store.get('fs', 15), stage = store.get('stage', false), speed = store.get('speed', 1);
let rollTimer = null, curRep = null, repPos = -1, user = null, token = null, tokenAt = 0, loaded = false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
document.body.classList.toggle('stage', stage);
const canEdit = () => !!user;

function show(v) {
  for (const s of document.querySelectorAll('.view')) s.classList.toggle('on', s.id === v);
  $('tabs').style.display = v === 'song' ? 'none' : '';
  $('tabLib').setAttribute('aria-current', v === 'lib' ? 'page' : 'false');
  $('tabReps').setAttribute('aria-current', v === 'reps' || v === 'rep' ? 'page' : 'false');
  $('tabMissas').setAttribute('aria-current', v === 'missas' || v === 'missa' ? 'page' : 'false');
  if (v !== 'song') stopRoll();
}

/* ---------- biblioteca ---------- */
function buildTags() {
  const cnt = {};
  for (const s of songs.values()) for (const t of s.tags || []) cnt[t] = (cnt[t] || 0) + 1;
  tags = ['Todas', ...Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 16)];
  if (!tags.includes(tag)) tag = 'Todas';
  $('chips').replaceChildren(...tags.map(t => el('button', { className: 'chip', textContent: t, 'aria-pressed': String(t === tag), on: { click: () => { tag = t; limit = 80; buildTags(); renderLib(); } } })));
}
function renderLib() {
  const q = plain($('q').value).trim().split(/\s+/).filter(Boolean);
  const all = [...songs.values()].filter(s => (tag === 'Todas' || (s.tags || []).includes(tag)) && q.every(w => s._f.includes(w))).sort((a, b) => a._k.localeCompare(b._k));
  $('count').textContent = songs.size ? `${songs.size.toLocaleString('pt-BR')} cifras` + (q.length || tag !== 'Todas' ? ` · ${all.length} encontradas` : '')
    : loaded ? (canEdit() ? 'Nenhuma cifra ainda. Toque em Atualizar para trazer as cifras do Drive.' : 'Nenhuma cifra ainda.') : 'Carregando cifras…';
  const items = all.map(s => el('button', { className: 'card', on: { click: () => openSong(s.id) } },
    el('span', { className: 'tom', textContent: tomOf(s, shift[s.id] || 0) }),
    el('span', { className: 'ct' }, el('b', { textContent: s.t }), s.a ? el('small', { textContent: s.a }) : null),
    el('span', { className: 'tag', textContent: (s.tags || []).slice(0, 2).join(' · ') })));
  if (songs.size && !all.length) items.push(el('p', { className: 'note', textContent: 'Nenhuma cifra encontrada. Tente outra palavra.' }));
  $('results').replaceChildren(...items);
}
$('q').addEventListener('input', () => { limit = 80; renderLib(); });

/* ---------- cifra ---------- */
let navPop = false;
const push = (kind, url) => { if (!navPop) try { history.pushState({ dom: kind }, '', url ?? location.href); } catch {} };
function openSong(id, fromRep) {
  const s = songs.get(id); if (!s) return;
  if (!$('song').classList.contains('on')) push('song');
  cur = s; if (!fromRep) { curRep = null; repPos = -1; }
  $('sT').textContent = s.t; $('sA').textContent = s.a || '';
  $('repnav').classList.toggle('on', !!curRep);
  if (curRep) { $('prev').disabled = repPos <= 0; $('next').disabled = repPos >= curRep.items.length - 1; }
  $('addRep').hidden = $('addMissa').hidden = !canEdit() || !!curRep;
  renderSheet(); show('song'); $('sheet').scrollTop = 0;
}
const curShift = () => curRep ? (curRep.items[repPos]?.shift ?? 0) : (shift[cur.id] || 0);
function renderSheet() {
  const s = cur, n = curShift(), fl = useFlat(s, n);
  $('sTom').textContent = tomOf(s, n);
  $('meta').textContent = [s.o ? 'Original: ' + s.o : '', n ? `Tom original: ${s.tom}` : ''].filter(Boolean).join(' · ');
  $('lines').style.fontSize = fs + 'px';
  $('lines').replaceChildren(...(s.lines || []).map(l => {
    const k = l[0], x = l.slice(1);
    if (k === 'b') return el('div', { className: 'bl' });
    if (k === 's') { const [lab, c = ''] = x.split('\t'); return el('div', { className: 's' }, el('b', { textContent: (lab.length < 16 ? '[' + lab + ']' : lab) + (c ? '  ' : '') }), el('span', { className: 'c', textContent: trLine(c, n, fl) })); }
    if (k === 'c') return el('div', { className: 'c', textContent: trLine(x, n, fl) });
    return el('div', { textContent: x });
  }));
  $('stage').setAttribute('aria-pressed', String(stage)); $('spd').textContent = speed + 'x';
}
function setShift(d) {
  if (curRep) { curRep.items[repPos].shift = curShift() + d; if (canEdit()) saveRep(curRep); }
  else { shift[cur.id] = curShift() + d; if (!shift[cur.id]) delete shift[cur.id]; store.set('shift', shift); }
  renderSheet();
}
$('tUp').onclick = () => setShift(1); $('tDown').onclick = () => setShift(-1);
$('fUp').onclick = () => { fs = Math.min(28, fs + 1); store.set('fs', fs); renderSheet(); };
$('fDown').onclick = () => { fs = Math.max(10, fs - 1); store.set('fs', fs); renderSheet(); };
$('stage').onclick = () => { stage = !stage; store.set('stage', stage); document.body.classList.toggle('stage', stage); renderSheet(); };
function stopRoll() { clearInterval(rollTimer); rollTimer = null; $('roll').setAttribute('aria-pressed', 'false'); $('roll').textContent = 'Rolar'; }
function startRoll() {
  if (reduce.matches) { $('meta').textContent = 'A rolagem automática fica desligada porque o aparelho pede menos movimento.'; return; }
  stopRoll(); $('roll').setAttribute('aria-pressed', 'true'); $('roll').textContent = 'Parar';
  let acc = 0; rollTimer = setInterval(() => { acc += speed * 0.6; if (acc >= 1) { $('sheet').scrollTop += Math.floor(acc); acc %= 1; } }, 40);
}
$('roll').onclick = () => rollTimer ? stopRoll() : startRoll();
$('spd').onclick = () => { speed = speed >= 3 ? 0.5 : speed + 0.5; store.set('speed', speed); $('spd').textContent = speed + 'x'; };
reduce.addEventListener('change', () => { if (reduce.matches) stopRoll(); });
$('back').onclick = () => { if (history.state && history.state.dom === 'song') history.back(); else if (curRep && curRep.src) openMissa(curRep.id); else if (curRep) openRep(curRep.id); else { show('lib'); renderLib(); } };
$('prev').onclick = () => { if (repPos > 0) { repPos--; openSong(curRep.items[repPos].id, true); } };
$('next').onclick = () => { if (repPos < curRep.items.length - 1) { repPos++; openSong(curRep.items[repPos].id, true); } };
$('addRep').onclick = () => pickRep(cur);
$('addMissa').onclick = () => pickMissa(cur);
function pickMissa(s) {
  const done = () => { $('addMissa').textContent = 'Incluída'; setTimeout(() => $('addMissa').textContent = '+ Missa', 1500); };
  const put = async (r, i) => { r.items[i].id = s.id; r.items[i].shift = shift[s.id] || 0; await saveMissa(r); done(); };
  const moments = r => {
    const opts = r.items.map((it, i) => { const o = it.id && songs.get(it.id); return [(it.mom || 'Sem nome').toUpperCase() + (o ? ' · trocar "' + o.t + '"' : ' · vazio'), () => put(r, i)]; });
    opts.push(['+ Novo momento', () => setTimeout(() => {
      const inp = el('input', { type: 'text', placeholder: 'Momento (ex.: ENTRADA)', list: 'momlist' });
      $('dlgBody').replaceChildren(el('h3', { textContent: 'Novo momento em ' + r.name }), inp,
        el('button', { className: 'pick', textContent: 'Incluir', on: { click: async () => { $('dlg').close(); r.items.push({ mom: inp.value.trim(), id: '', shift: 0 }); await put(r, r.items.length - 1); } } }),
        el('button', { className: 'pick', textContent: 'Cancelar', on: { click: () => $('dlg').close() } }));
      $('dlg').showModal(); inp.focus();
    }, 50)], ['Cancelar', null]);
    setTimeout(() => dialog('Em qual momento de ' + r.name + '?', opts), 50);
  };
  const list = missaArr().slice(0, 8);
  if (!list.length) { dialog('Nenhuma missa ainda', [['+ Nova missa', () => setTimeout(() => repForm(null, null, 'missa'), 50)], ['Cancelar', null]]); return; }
  dialog('Incluir "' + s.t + '" em qual missa?', [...list.map(r => [r.name + (r.when ? ' · ' + fmtDate(r.when) : ''), () => moments(r)]), ['Cancelar', null]]);
}

/* ---------- repertórios ---------- */
const repArr = () => [...reps.values()].sort((a, b) => (b.when || '').localeCompare(a.when || '') || (a.name || '').localeCompare(b.name || ''));
const fmtHora = h => { if (!h) return ''; const [H, M] = h.split(':'); return Number(H) + 'h' + (M && M !== '00' ? M : ''); };
const fmtDate = (d, full) => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number), dt = new Date(y, m - 1, dd); return full ? dt.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' (' + dt.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '') + ')' : dt.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); };
function renderReps() {
  $('newRep').hidden = !canEdit();
  const list = repArr().map(r => el('div', { className: 'rrow' }, el('button', { className: 'card', on: { click: () => openRep(r.id) } },
    el('span', { className: 'tom', textContent: String(r.items.length) }),
    el('span', { className: 'ct' }, el('b', { textContent: r.name }), el('small', { textContent: fmtDate(r.when) || 'Sem data' }))),
    el('button', { className: 'pdfb', textContent: 'PDF', 'aria-label': 'Compartilhar PDF de ' + r.name, on: { click: () => sharePdf(r) } })));
  if (!list.length) list.push(el('p', { className: 'note', textContent: canEdit() ? 'Nenhum repertório ainda. Toque em "+ Novo" para criar o primeiro.' : 'Nenhum repertório ainda.' }));
  $('repList').replaceChildren(...list);
}
function openRep(id) {
  const r = reps.get(id); if (!r) { show('reps'); renderReps(); return; }
  curRep = r; repPos = -1;
  if (!$('rep').classList.contains('on') && !(history.state && history.state.dom === 'rep')) push('rep', '#r-' + id); else try { history.replaceState(history.state, '', '#r-' + id); } catch {}
  $('rT').textContent = r.name; $('rW').textContent = [r.local, [fmtDate(r.when), fmtHora(r.hora)].filter(Boolean).join(' · '), r.obs].filter(Boolean).join('\n'); $('delRep').hidden = !canEdit(); $('editRep').hidden = !canEdit(); $('shareMsg').textContent = '';
  const items = r.items.map((it, i) => {
    const s = songs.get(it.id);
    const row = el('div', { className: 'ri' }, el('span', { className: 'n', textContent: String(i + 1) }),
      el('button', { className: 'open', on: { click: () => { repPos = i; openSong(it.id, true); } } },
        it.mom ? el('em', { className: 'mom', textContent: it.mom }) : null,
        el('b', { textContent: s ? s.t : 'Cifra removida do Drive' }),
        el('small', {}, 'Tom ', el('i', { textContent: s ? tomOf(s, it.shift || 0) : '?' }), s && s.a ? ' · ' + s.a : '')));
    if (canEdit()) row.append(
      el('button', { className: 'sq momb', textContent: 'Momento', 'aria-label': 'Escolher o momento da missa', on: { click: () => pickMoment(r, i) } }),
      el('button', { className: 'sq', textContent: '↑', 'aria-label': 'Subir na ordem', disabled: i === 0, on: { click: () => { [r.items[i - 1], r.items[i]] = [r.items[i], r.items[i - 1]]; saveRep(r); openRep(r.id); } } }),
      el('button', { className: 'sq', textContent: '✕', 'aria-label': 'Tirar do repertório', on: { click: () => { r.items.splice(i, 1); saveRep(r); openRep(r.id); } } }));
    return row;
  });
  if (!items.length) items.push(el('p', { className: 'note', textContent: 'Repertório vazio. Abra uma cifra na Biblioteca e toque em "+ Repertório".' }));
  $('repItems').replaceChildren(...items);
  show('rep');
}
$('repBack').onclick = () => { if (history.state && history.state.dom === 'rep') { history.back(); return; } curRep = null; try { history.replaceState(null, '', location.pathname + location.search); } catch {} show('reps'); renderReps(); };
$('play').onclick = () => { if (curRep && curRep.items.length) { repPos = 0; openSong(curRep.items[0].id, true); } };
$('share').onclick = async () => {
  const url = location.href.split('#')[0] + '#r-' + curRep.id;
  if (navigator.share) { try { await navigator.share({ title: curRep.name, text: 'Repertório: ' + curRep.name, url }); return; } catch {} }
  try { await navigator.clipboard.writeText(url); $('shareMsg').textContent = 'Link copiado. Quem abrir vê as mesmas músicas, na mesma ordem e no mesmo tom.'; }
  catch { $('shareMsg').textContent = 'Copie este link: ' + url; }
};
$('pdfBtn').onclick = () => sharePdf(curRep);
$('editRep').onclick = () => repForm(null, curRep);
let pdfBusy = false;
async function sharePdf(r) {
  if (pdfBusy || !r) return;
  const items = r.items.map(i => ({ song: songs.get(i.id), shift: i.shift || 0, mom: i.mom || '' })).filter(i => i.song);
  if (!items.length) { dialog('Este repertório ainda não tem cifras.', [['OK', null]]); return; }
  pdfBusy = true; status('Gerando o PDF…', `${items.length} cifras de "${r.name}"`, null);
  try {
    const blob = await buildPdf(r, items, { trLine, tomOf, useFlat, fmtDate, fmtHora, missa: missas.has(r.id) });
    const name = ('Cifras - ' + r.name + (r.when ? ' ' + r.when.split('-').reverse().join('-') : '')).replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
    const file = new File([blob], name, { type: 'application/pdf' });
    status('');
    const canShare = navigator.canShare && navigator.canShare({ files: [file] });
    const save = () => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
    const share = async () => { try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') save(); } };
    dialog('PDF pronto: ' + name, [...(canShare ? [['Compartilhar (WhatsApp, Drive, e-mail…)', share]] : []), ['Salvar no aparelho', save], ['Abrir para ver', () => window.open(URL.createObjectURL(blob), '_blank')], ['Fechar', null]]);
  } catch (e) { status('Não foi possível gerar o PDF', (e.message || String(e)) + ' Toque aqui para fechar.', null); }
  finally { pdfBusy = false; }
}
$('delRep').onclick = () => dialog('Apagar este repertório?', [['Apagar', async () => { const id = curRep.id; curRep = null; show('reps'); try { await deleteDoc(doc(db, 'reps', id)); } catch (e) { status('Não foi possível apagar', e.message); } }], ['Cancelar', null]]);
$('newRep').onclick = () => repForm();
function repForm(then, edit, kind) {
  const name = el('input', { type: 'text', id: 'rn', placeholder: 'Ex.: Missa de domingo', value: edit ? edit.name : '' });
  const d = new Date(), when = el('input', { type: 'date', id: 'rd', value: edit ? (edit.when || '') : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` });
  const local = el('input', { type: 'text', id: 'rl', placeholder: 'Ex.: Santuário São Francisco de Assis', value: edit ? (edit.local || '') : '' });
  const hora = el('input', { type: 'time', id: 'rh', value: edit ? (edit.hora || '') : '' });
  const obs = el('textarea', { id: 'ro', rows: 3, placeholder: 'Ex.: Sagrada Família: Jesus, Maria e José', value: edit ? (edit.obs || '') : '' });
  $('dlgBody').replaceChildren(el('h3', { textContent: edit ? 'Editar dados' : kind === 'missa' ? 'Nova missa' : 'Novo repertório' }), el('label', { htmlFor: 'rn', textContent: 'Título (ex.: Cantos da Missa)' }), name, el('label', { htmlFor: 'rl', textContent: 'Local' }), local,
    el('div', { className: 'two' }, el('div', {}, el('label', { htmlFor: 'rd', textContent: 'Data' }), when), el('div', {}, el('label', { htmlFor: 'rh', textContent: 'Horário' }), hora)),
    el('label', { htmlFor: 'ro', textContent: 'Observações (celebração ou outras informações)' }), obs,
    el('button', { className: 'gold', textContent: edit ? 'Salvar' : 'Criar', on: { click: async () => {
      if (edit) { edit.name = name.value.trim() || edit.name; edit.when = when.value; edit.local = local.value.trim(); edit.hora = hora.value; edit.obs = obs.value.trim(); $('dlg').close(); if (kind === 'missa') { await saveMissa(edit); openMissa(edit.id); } else { await saveRep(edit); openRep(edit.id); } return; }
      const r = { id: Date.now().toString(36), name: name.value.trim() || 'Cantos da Missa', when: when.value, local: local.value.trim(), hora: hora.value, obs: obs.value.trim(), items: [] }; if (kind === 'missa') { r.items = MOMS.filter(m => m !== 'Ação de graças').map(m => ({ mom: m, id: '', shift: 0 })); $('dlg').close(); await saveMissa(r); openMissa(r.id); return; } if (then) then(r); $('dlg').close(); await saveRep(r); if (!then) openRep(r.id); } } }),
    el('button', { className: 'pick', textContent: 'Cancelar', on: { click: () => $('dlg').close() } }));
  $('dlg').showModal(); name.focus();
}
const MOMS = ['Entrada', 'Ato penitencial', 'Hino de louvor', 'Salmo', 'Aclamação', 'Ofertório', 'Santo', 'Cordeiro', 'Comunhão', 'Ação de graças', 'Final'];
function pickMoment(r, i) {
  const other = el('input', { type: 'text', id: 'mo', placeholder: 'Outro momento (ex.: Adoração)', value: MOMS.includes(r.items[i].mom) ? '' : (r.items[i].mom || '') });
  const set = m => { r.items[i].mom = m; $('dlg').close(); saveRep(r); openRep(r.id); };
  $('dlgBody').replaceChildren(el('h3', { textContent: 'Momento da missa' }),
    el('div', { className: 'moms' }, ...MOMS.map(m => el('button', { className: 'pick', textContent: m, 'aria-pressed': String(r.items[i].mom === m), on: { click: () => set(m) } }))),
    el('label', { htmlFor: 'mo', textContent: 'Outro' }), other,
    el('button', { className: 'gold', textContent: 'Usar este', on: { click: () => set(other.value.trim()) } }),
    el('button', { className: 'pick', textContent: 'Sem momento', on: { click: () => set('') } }));
  $('dlg').showModal();
}
function pickRep(s) {
  const add = r => { r.items.push({ id: s.id, shift: shift[s.id] || 0 }); };
  dialog('Incluir "' + s.t + '" em…', [...repArr().slice(0, 8).map(r => [r.name + (r.when ? ' · ' + fmtDate(r.when) : ''), async () => { add(r); await saveRep(r); $('addRep').textContent = 'Incluída'; setTimeout(() => $('addRep').textContent = '+ Repertório', 1500); }]), ['+ Novo repertório', () => setTimeout(() => repForm(add), 50)], ['Cancelar', null]]);
}
function dialog(title, opts) {
  $('dlgBody').replaceChildren(el('h3', { textContent: title }), ...opts.map(([t, f]) => el('button', { className: 'pick', textContent: t, on: { click: async () => { $('dlg').close(); if (f) await f(); } } })));
  $('dlg').showModal();
}
async function saveRep(r) {
  if (r.src) return saveMissa(r.src);
  reps.set(r.id, r);
  try { await setDoc(doc(db, 'reps', r.id), { name: r.name, when: r.when, local: r.local || '', hora: r.hora || '', obs: r.obs || '', items: r.items.map(i => ({ id: i.id, shift: i.shift || 0, mom: i.mom || '' })) }); }
  catch (e) { status('Não foi possível salvar o repertório', e.message); }
}

/* ---------- missas ---------- */
let missas = new Map();
const missaArr = () => [...missas.values()].sort((a, b) => (b.when || '').localeCompare(a.when || '') || (a.name || '').localeCompare(b.name || ''));
function renderMissas() {
  $('newMissa').hidden = !canEdit();
  const list = missaArr().map(r => el('div', { className: 'rrow' }, el('button', { className: 'card', on: { click: () => openMissa(r.id) } },
    el('span', { className: 'tom', textContent: String(r.items.filter(i => i.id).length) }),
    el('span', { className: 'ct' }, el('b', { textContent: r.name }), el('small', { textContent: [fmtDate(r.when), fmtHora(r.hora), r.local].filter(Boolean).join(' · ') || 'Sem data' }))),
    el('button', { className: 'pdfb', textContent: 'PDF', 'aria-label': 'Compartilhar PDF de ' + r.name, on: { click: () => sharePdf(r) } })));
  if (!list.length) list.push(el('p', { className: 'note', textContent: canEdit() ? 'Nenhuma missa ainda. Toque em "+ Nova missa" para montar a primeira.' : 'Nenhuma missa ainda.' }));
  $('missaList').replaceChildren(...list);
}
let missaTimer;
async function saveMissa(r, later) {
  missas.set(r.id, r);
  const go = async () => { try { await setDoc(doc(db, 'missas', r.id), { name: r.name, when: r.when || '', local: r.local || '', hora: r.hora || '', obs: r.obs || '', items: r.items.map(i => ({ mom: i.mom || '', id: i.id || '', shift: i.shift || 0 })) }); } catch (e) { status('Não foi possível salvar a missa', e.message); } };
  clearTimeout(missaTimer); if (later) missaTimer = setTimeout(go, 600); else await go();
}
const playlist = r => ({ id: r.id, name: r.name, src: r, items: r.items.filter(i => i.id && songs.has(i.id)) });
function openMissa(id) {
  const r = missas.get(id); if (!r) { show('missas'); renderMissas(); return; }
  curRep = null; repPos = -1;
  if (!$('missa').classList.contains('on') && !(history.state && history.state.dom === 'rep')) push('rep', '#m-' + id); else try { history.replaceState(history.state, '', '#m-' + id); } catch {}
  const ed = canEdit();
  $('mT').textContent = r.name; $('mW').textContent = [r.local, [fmtDate(r.when), fmtHora(r.hora)].filter(Boolean).join(' · '), r.obs].filter(Boolean).join('\n');
  $('editMissa').hidden = $('delMissa').hidden = $('addMom').hidden = !ed; $('mShareMsg').textContent = '';
  const rows = r.items.map((it, i) => {
    const s = it.id ? songs.get(it.id) : null;
    const momEl = ed ? el('input', { type: 'text', className: 'momin', value: it.mom || '', placeholder: 'Momento (ex.: ENTRADA)', 'aria-label': 'Momento ' + (i + 1), list: 'momlist', on: { input: e => { it.mom = e.target.value; saveMissa(r, true); } } })
      : el('em', { className: 'mom', textContent: it.mom || '' });
    const songBtn = el('button', { className: 'open', on: { click: () => { if (s) { curRep = playlist(r); repPos = curRep.items.indexOf(it); openSong(it.id, true); } else if (ed) pickSong(r, i); } } },
      el('b', { textContent: s ? s.t : (it.id ? 'Cifra removida do Drive' : (ed ? 'Escolher cifra…' : 'Sem cifra')) }),
      s ? el('small', {}, 'Tom ', el('i', { textContent: tomOf(s, it.shift || 0) }), s.a ? ' · ' + s.a : '') : null);
    const row = el('div', { className: 'mrow' }, momEl, el('div', { className: 'ri' }, songBtn));
    if (ed) row.lastChild.append(
      el('button', { className: 'sq momb', textContent: s ? 'Trocar' : 'Cifra', 'aria-label': 'Escolher a cifra deste momento', on: { click: () => pickSong(r, i) } }),
      el('button', { className: 'sq', textContent: '↑', 'aria-label': 'Subir na ordem', disabled: i === 0, on: { click: () => { [r.items[i - 1], r.items[i]] = [r.items[i], r.items[i - 1]]; saveMissa(r); openMissa(r.id); } } }),
      el('button', { className: 'sq', textContent: '−', 'aria-label': 'Retirar este momento', on: { click: () => { r.items.splice(i, 1); saveMissa(r); openMissa(r.id); } } }));
    return row;
  });
  if (!rows.length) rows.push(el('p', { className: 'note', textContent: 'Nenhum momento ainda. Toque em "+ Adicionar momento".' }));
  $('missaItems').replaceChildren(...rows);
  show('missa');
}
function pickSong(r, i) {
  const q = el('input', { type: 'search', id: 'ps', placeholder: 'Buscar cifra pelo nome, artista ou letra', autocomplete: 'off' });
  const box = el('div', { className: 'pickl' });
  const draw = () => {
    const w = plain(q.value).trim().split(/\s+/).filter(Boolean);
    const all = [...songs.values()].filter(s => w.every(x => s._f.includes(x))).sort((a, b) => a._k.localeCompare(b._k)).slice(0, 60);
    box.replaceChildren(...all.map(s => el('button', { className: 'pick', on: { click: () => { r.items[i].id = s.id; r.items[i].shift = shift[s.id] || 0; $('dlg').close(); saveMissa(r); openMissa(r.id); } } }, el('b', { textContent: s.t }), s.a ? el('small', { textContent: ' · ' + s.a }) : null)));
  };
  q.addEventListener('input', draw);
  $('dlgBody').replaceChildren(el('h3', { textContent: 'Cifra para ' + (r.items[i].mom || 'este momento') }), q, box, el('button', { className: 'pick', textContent: 'Cancelar', on: { click: () => $('dlg').close() } }));
  draw(); $('dlg').showModal(); q.focus();
}
$('tabMissas').onclick = () => { curRep = null; show('missas'); renderMissas(); };
$('newMissa').onclick = () => repForm(null, null, 'missa');
$('missaBack').onclick = () => { if (history.state && history.state.dom === 'rep') { history.back(); return; } show('missas'); renderMissas(); };
$('editMissa').onclick = () => { const r = missas.get(location.hash.slice(3)); if (r) repForm(null, r, 'missa'); };
$('addMom').onclick = () => { const r = missas.get(location.hash.slice(3)); if (!r) return; r.items.push({ mom: '', id: '', shift: 0 }); saveMissa(r); openMissa(r.id); const ins = document.querySelectorAll('#missaItems .momin'); ins[ins.length - 1]?.focus(); };
$('mPlay').onclick = () => { const r = missas.get(location.hash.slice(3)); if (!r) return; const p = playlist(r); if (p.items.length) { curRep = p; repPos = 0; openSong(p.items[0].id, true); } };
$('mPdf').onclick = () => { const r = missas.get(location.hash.slice(3)); if (r) sharePdf(r); };
$('mShare').onclick = async () => { const url = location.href.split('#')[0] + location.hash; if (navigator.share) { try { await navigator.share({ title: $('mT').textContent, url }); return; } catch {} } try { await navigator.clipboard.writeText(url); $('mShareMsg').textContent = 'Link copiado.'; } catch { $('mShareMsg').textContent = 'Copie este link: ' + url; } };
$('delMissa').onclick = () => dialog('Apagar esta missa?', [['Apagar', async () => { const id = location.hash.slice(3); show('missas'); try { await deleteDoc(doc(db, 'missas', id)); } catch (e) { status('Não foi possível apagar', e.message); } }], ['Cancelar', null]]);

/* ---------- abas e link ---------- */
$('tabLib').onclick = () => { show('lib'); renderLib(); };
$('tabReps').onclick = () => { curRep = null; show('reps'); renderReps(); };
function route() {
  if (!songs.size || $('song').classList.contains('on')) return;
  const m = location.hash.match(/^#([rm])-([a-z0-9]+)$/);
  if (m && m[1] === 'r' && reps.has(m[2]) && !$('rep').classList.contains('on')) openRep(m[2]);
  if (m && m[1] === 'm' && missas.has(m[2]) && !$('missa').classList.contains('on')) openMissa(m[2]);
}
addEventListener('hashchange', route);
// Botão voltar do celular: fecha a cifra ou o repertório, como o voltar do app.
addEventListener('popstate', () => {
  navPop = true;
  try {
    const st = history.state;
    if (st && st.dom === 'rep' && curRep && curRep.src && missas.has(curRep.id)) openMissa(curRep.id);
    else if (st && st.dom === 'rep' && curRep && reps.has(curRep.id)) openRep(curRep.id);
    else if (st && st.dom === 'song' && cur) openSong(cur.id, !!curRep);
    else if ($('missa').classList.contains('on') || ($('song').classList.contains('on') && curRep && curRep.src)) { curRep = null; show('missas'); renderMissas(); }
    else if ($('rep').classList.contains('on') || ($('song').classList.contains('on') && curRep)) { curRep = null; show('reps'); renderReps(); }
    else { curRep = null; show('lib'); renderLib(); }
  } finally { navPop = false; }
});

function status(t, d, p) { $('status').classList.toggle('on', !!t); $('stT').textContent = t || ''; $('stD').textContent = d || ''; $('stP').style.width = (p == null ? 0 : p * 100) + '%'; $('stP').parentNode.style.display = p == null ? 'none' : ''; }
$('status').addEventListener('click', () => { if (!$('stP').parentNode.style.display) return; status(''); });

/* ---------- login ---------- */
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.readonly');
async function login() {
  provider.setCustomParameters({ prompt: 'consent' });
  const res = await signInWithPopup(auth, provider);
  const cred = GoogleAuthProvider.credentialFromResult(res);
  token = cred && cred.accessToken; tokenAt = Date.now();
}
$('login').onclick = async () => {
  if (user) { dialog('Sair da conta ' + (user.email || '') + '?', [['Sair', () => signOut(auth)], ['Cancelar', null]]); return; }
  try { await login(); } catch (e) { status('Não foi possível entrar', e.message); }
};
onAuthStateChanged(auth, u => {
  user = u;
  $('login').textContent = u ? 'Sair' : 'Entrar';
  $('sync').hidden = !u;
  renderLib(); if ($('reps').classList.contains('on')) renderReps(); if ($('rep').classList.contains('on') && curRep) openRep(curRep.id);
});

/* ---------- Atualizar: lê a pasta Cifras do Drive ---------- */
const LIT = ['Natal', 'Advento', 'Quaresma', 'Páscoa', 'Pentecostes', 'Comunhão', 'Ofertório', 'Entrada', 'Aclamação', 'Aleluia', 'Ato penitencial', 'Glória', 'Santo', 'Cordeiro', 'Mariana', 'Maria', 'Adoração', 'Louvor', 'Espírito Santo', 'Casamento', 'Batismo'];
function tagsFor(name, folder, s) {
  const out = new Set(); if (folder) out.add(folder);
  const f = plain(name + ' ' + s.t);
  for (const t of LIT) if (new RegExp('\\b' + plain(t) + '\\b').test(f)) out.add(t);
  return [...out];
}
async function drive(path, asBuf) {
  const r = await fetch('https://www.googleapis.com/drive/v3/' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 401) { const e = new Error('login expirado'); e.auth = true; throw e; }
  if (!r.ok) {
    let why = ''; try { const j = await r.json(); why = (j.error && (j.error.errors?.[0]?.reason || '') + ' ' + (j.error.message || '')) || ''; } catch {}
    const e = new Error('Drive respondeu ' + r.status + (why ? ': ' + why.trim() : ''));
    if (r.status === 403 && /insufficient|scope|PERMISSION/i.test(why)) e.auth = true;
    throw e;
  }
  return asBuf === 'buf' ? r.arrayBuffer() : asBuf === 'text' ? r.text() : r.json();
}
async function children(id) {
  const out = []; let pt = '';
  do {
    const q = encodeURIComponent(`'${id}' in parents and trashed = false`);
    const j = await drive(`files?q=${q}&pageSize=1000&fields=nextPageToken,files(id,name,mimeType,modifiedTime)${pt ? '&pageToken=' + pt : ''}`);
    out.push(...j.files); pt = j.nextPageToken || '';
  } while (pt);
  return out;
}
const chunkOf = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'c' + String(h % CHUNKS).padStart(2, '0'); };
let syncing = false;
async function sync() {
  if (syncing) return; syncing = true; $('sync').disabled = true;
  try {
    if (!token || Date.now() - tokenAt > 50 * 60 * 1000) await login();
    status('Atualizando…', 'Lendo as pastas do Drive', null);
    const files = [];
    const queue = [[FOLDER, '']];
    while (queue.length) {
      const [id, top] = queue.shift();
      for (const f of await children(id)) {
        if (f.mimeType === 'application/vnd.google-apps.folder') queue.push([f.id, top || f.name]);
        else if (/wordprocessingml|google-apps\.document/.test(f.mimeType)) files.push({ ...f, folder: top });
      }
    }
    const todo = files.filter(f => { const s = songs.get(f.id); return !s || s.mod !== f.modifiedTime; });
    const ids = new Set(files.map(f => f.id));
    const gone = [...songs.keys()].filter(id => !ids.has(id));
    const next = {}; for (const [k, v] of Object.entries(chunks)) next[k] = { ...v };
    const dirty = new Set();
    for (const id of gone) { const k = chunkOf(id); if (next[k]) { delete next[k][id]; dirty.add(k); } }
    let done = 0; const fail = [];
    const work = async f => {
      try {
        const s = f.mimeType.includes('google-apps')
          ? parseText((await drive(`files/${f.id}/export?mimeType=text/plain`, 'text')).split(/\r?\n/), f.name)
          : await parseDocx(await drive(`files/${f.id}?alt=media`, 'buf'), f.name);
        const k = chunkOf(f.id); next[k] = next[k] || {};
        next[k][f.id] = { t: s.t, a: s.a, o: s.o, tom: s.tom, lines: s.lines, name: f.name, mod: f.modifiedTime, folder: f.folder, tags: tagsFor(f.name, f.folder, s) };
        dirty.add(k);
      } catch (e) { if (e.auth) throw e; fail.push(f.name); }
      done++; status('Atualizando…', `Lendo ${done} de ${todo.length} cifras novas ou alteradas`, done / Math.max(1, todo.length));
    };
    const q = todo.slice(); await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await work(q.shift()); }));
    status('Atualizando…', 'Salvando no banco de dados', null);
    for (const k of dirty) await setDoc(doc(db, 'lib', k), { songs: next[k] });
    await setDoc(doc(db, 'meta', 'sync'), { at: new Date().toISOString(), total: files.length });
    status(todo.length || gone.length ? 'Atualização concluída' : 'Tudo em dia',
      `${todo.length - fail.length} cifras novas ou alteradas, ${gone.length} removidas.` + (fail.length ? ` Não consegui ler: ${fail.slice(0, 5).join(', ')}${fail.length > 5 ? ` e mais ${fail.length - 5}` : ''}.` : '') + ' Toque aqui para fechar.', null);
  } catch (e) {
    if (e.auth) token = null;
    status('Não foi possível atualizar', (e.auth ? 'Falta a permissão de ler o Drive. Toque em Atualizar de novo e, na tela do Google, marque a caixa do Google Drive. ' : '') + (e.message || String(e)) + ' Toque aqui para fechar.', null);
  } finally { syncing = false; $('sync').disabled = false; }
}
$('sync').onclick = sync;

/* ---------- dados ---------- */
renderLib(); buildTags();
const t0 = setTimeout(() => { if (!loaded) $('count').textContent = 'As cifras estão demorando para carregar. Confira a internet.'; }, 10000);
let tm;
onSnapshot(collection(db, 'lib'), snap => {
  clearTimeout(t0); loaded = true; chunks = {};
  const m = new Map();
  for (const d of snap.docs) { const ss = d.data().songs || {}; chunks[d.id] = ss; for (const [id, v] of Object.entries(ss)) { const s = { ...v, id }; s._f = plain([s.t, s.a, s.name, (s.tags || []).join(' '), (s.lines || []).filter(l => l[0] === 'l').join(' ')].join(' ')); s._k = plain(s.t); m.set(id, s); } }
  songs = m;
  clearTimeout(tm); tm = setTimeout(() => { buildTags(); if ($('lib').classList.contains('on')) renderLib(); route(); }, 100);
}, e => { clearTimeout(t0); $('count').textContent = 'Não foi possível carregar as cifras: ' + e.message; });
onSnapshot(collection(db, 'missas'), snap => {
  missas = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data(), items: (d.data().items || []).map(i => ({ ...i })) }]));
  if ($('missas').classList.contains('on')) renderMissas();
  const ae = document.activeElement;
  if ($('missa').classList.contains('on') && !(ae && ae.classList && ae.classList.contains('momin'))) { const id = location.hash.slice(3); if (missas.has(id)) openMissa(id); }
  route();
}, () => {});
onSnapshot(collection(db, 'reps'), snap => {
  reps = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data(), items: (d.data().items || []).map(i => ({ ...i })) }]));
  if ($('reps').classList.contains('on')) renderReps();
  if (curRep && $('rep').classList.contains('on') && reps.has(curRep.id)) openRep(curRep.id);
  route();
}, () => {});

if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  // Quando sai uma versão nova do app, recarrega sozinho uma vez.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {}));
}
