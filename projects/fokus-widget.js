// Fokus – voda · widget pro Scriptable (iPhone)
// Zdroj: https://vladacech.cz/projects/fokus-widget.js – návod je ve Fokusu v Nastavení.
//
// Čte a zapisuje vodu přes synchronizaci Fokusu (účet z Posilovny, Firestore users/{uid}/fokus/dRRRR-MM),
// takže ve Fokusu musí být zapnutá synchronizace. Heslo se nikam neukládá – v Klíčence Scriptable
// zůstane jen přihlašovací token. Konfigurace Firebase není tajná, data chrání pravidla Firestore.
//
// Malý widget: kruh s litry, klepnutí otevře nabídku (+ ml / vrátit) – iOS u malých widgetů dovolí jen jedno místo na klepnutí.
// Střední a velký: tlačítka − / +ml fungují přímo. Spuštění ve Scriptable: nabídka (přidat, vrátit, odhlásit).

const API_KEY = 'AIzaSyAsd042qIzIAXKIXHO3VY6JXIuvdyKLRtU';
const PROJECT = 'posilovna-59716';
const KEY = 'fokus.widget.auth';
const DB = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const C = {
  bg: new Color('#0a0b0b'), card: new Color('#1b1c1c'), ink: new Color('#ededea'), mute: new Color('#8e8f8c'),
  dim: new Color('#5f605d'), line: new Color('#242525'), water: new Color('#8ab4f8'), acc: new Color('#7fe0c8'),
};
const pad = n => String(n).padStart(2, '0');
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const NOW = new Date();
const T = `${NOW.getFullYear()}-${pad(NOW.getMonth() + 1)}-${pad(NOW.getDate())}`;
const DOC = 'd' + T.slice(0, 7);

/* ─── Firestore hodnoty ↔ JS ─── */
function fromV(v) {
  if (!v) return null;
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = fromV(x); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromV);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  return null;
}
function toV(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(toV) } };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'object') { const f = {}; for (const [k, v] of Object.entries(x)) if (v !== undefined) f[k] = toV(v); return { mapValue: { fields: f } }; }
  return { stringValue: String(x) };
}

/* ─── síť ─── */
async function req(url, { method = 'GET', body, token, form } = {}) {
  const r = new Request(url);
  r.method = method; r.timeoutInterval = 15;
  // hlavičky jako celek: Scriptable si je převezme při přiřazení, dodatečná změna r.headers.X se neprojeví
  const h = { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', Referer: 'https://vladacech.cz/' };
  if (token) h.Authorization = 'Bearer ' + token;
  r.headers = h;
  if (body !== undefined) r.body = form ? body : JSON.stringify(body);
  let j = null;
  try { j = await r.loadJSON(); } catch (e) { if (!r.response) throw new Error('Nejsi online.'); }
  return { st: r.response ? r.response.statusCode : 0, j };
}

/* ─── přihlášení (jen token v Klíčence) ─── */
const saved = () => { try { return Keychain.contains(KEY) ? JSON.parse(Keychain.get(KEY)) : null; } catch (e) { return null; } };
async function token() {
  const a = saved(); if (!a) return null;
  const { st, j } = await req(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, { method: 'POST', form: true, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt) });
  if (st === 200 && j && j.id_token) { Keychain.set(KEY, JSON.stringify({ rt: j.refresh_token, uid: j.user_id })); return { tok: j.id_token, uid: j.user_id }; }
  if (st === 400) { Keychain.remove(KEY); return null; } // token zneplatněný (změna hesla, odhlášení)
  throw new Error('Nepodařilo se přihlásit (' + st + ').');
}
async function login() {
  const al = new Alert();
  al.title = 'Fokus – přihlášení';
  al.message = 'Stejný účet jako v Posilovně. Heslo se neukládá, zůstane jen přihlášení.';
  al.addTextField('Jméno nebo e-mail');
  al.addSecureTextField('Heslo');
  al.addAction('Přihlásit'); al.addCancelAction('Zrušit');
  if (await al.present() === -1) return null;
  let email = al.textFieldValue(0).trim();
  const pw = al.textFieldValue(1);
  if (!email.includes('@')) {
    const { st, j } = await req(`${DB}/usernames/${encodeURIComponent(email.toLowerCase())}`);
    if (st !== 200 || !j || !j.fields) throw new Error('Uživatel s tímto jménem neexistuje.');
    email = fromV({ mapValue: { fields: j.fields } }).email;
  }
  const { st, j } = await req(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, { method: 'POST', body: { email, password: pw, returnSecureToken: true } });
  if (st !== 200) {
    const m = (j && j.error && j.error.message) || '';
    throw new Error(/INVALID|PASSWORD|NOT_FOUND/.test(m) ? 'Špatné jméno nebo heslo.' : /TOO_MANY/.test(m) ? 'Moc pokusů – chvíli počkej.' : 'Přihlášení se nepovedlo. ' + m);
  }
  Keychain.set(KEY, JSON.stringify({ rt: j.refreshToken, uid: j.localId }));
  return { tok: j.idToken, uid: j.localId };
}

/* ─── data Fokusu ─── */
async function bucket(a, id) {
  const { st, j } = await req(`${DB}/users/${a.uid}/fokus/${id}`, { token: a.tok });
  if (st === 404) return {};
  if (st !== 200) throw new Error((st === 403 ? 'Databáze odmítla přístup' : 'Načtení se nepovedlo') + ' (' + st + (j && j.error && j.error.status ? ', ' + j.error.status : '') + ').');
  return (fromV({ mapValue: { fields: j.fields || {} } }).r) || {};
}
const live = r => (r && !r.x ? r : null);
async function load(a) {
  const [cfg, days] = await Promise.all([bucket(a, 'cfg'), bucket(a, DOC)]);
  const set = live(cfg.set) || {};
  return {
    goal: set.water || 2500,
    steps: Array.isArray(set.steps) && set.steps.length ? set.steps.slice(0, 3) : [250, 500],
    day: live(days[T]) || {},
  };
}
// ml > 0 přidá, ml < 0 vrátí poslední zápis; zapíše jen dnešní záznam (stejně jako Fokus: u = čas změny)
async function water(a, ml) {
  const day = live((await bucket(a, DOC))[T]) || {};
  const wl = (day.wl || []).filter(x => x && !Array.isArray(x));
  let d = ml;
  if (ml > 0) wl.push({ t: `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`, m: ml });
  else { const l = wl.pop(); if (!l) return day; d = -(l.m || 0); }
  const rec = Object.assign({}, day, { w: Math.max(0, (day.w || 0) + d), wl, u: Date.now() });
  const mask = encodeURIComponent('r.`' + T + '`');
  const { st } = await req(`${DB}/users/${a.uid}/fokus/${DOC}?updateMask.fieldPaths=${mask}`, { method: 'PATCH', token: a.tok, body: { fields: { r: toV({ [T]: rec }) } } });
  if (st !== 200) throw new Error('Zápis se nepovedl (' + st + ').');
  return rec;
}

/* ─── widget ─── */
// vzhled: modrý přechod, kruh s litry uprostřed, dole − / cíl / +
const W = {
  top: new Color('#2b4467'), bottom: new Color('#3a6cc2'), title: new Color('#9fcbf5'), sub: new Color('#a8cdf2'),
  track: new Color('#1d3560', 0.55), arc: new Color('#3d8cff'), btn: new Color('#ffffff', 0.16), white: Color.white(),
};
const litres = ml => (Math.round(ml / 100) / 10).toFixed(1).replace('.', ',');
const goalL = ml => String(Math.round(ml / 100) / 10).replace('.', ',') + ' l';
function ring(p, size, ml, small) {
  const dc = new DrawContext(), lw = Math.round(size * 0.115), r = (size - lw) / 2, c = size / 2;
  dc.size = new Size(size, size); dc.opaque = false; dc.respectScreenScale = true;
  dc.setStrokeColor(W.track); dc.setLineWidth(lw);
  dc.strokeEllipse(new Rect(lw / 2, lw / 2, size - lw, size - lw));
  // oblouk z teček – kulaté konce jako v předloze (Path v Scriptable neumí oblouk)
  const a = Math.min(1, Math.max(0, p)) * Math.PI * 2;
  if (a > 0) {
    dc.setFillColor(W.arc);
    const n = Math.max(2, Math.ceil(a / 0.02));
    for (let i = 0; i <= n; i++) {
      const t = -Math.PI / 2 + a * i / n, x = c + r * Math.cos(t), y = c + r * Math.sin(t);
      dc.fillEllipse(new Rect(x - lw / 2, y - lw / 2, lw, lw));
    }
  }
  dc.setTextAlignedCenter();
  dc.setFont(Font.boldRoundedSystemFont(size * (small ? 0.27 : 0.25))); dc.setTextColor(W.white);
  const nh = size * 0.32;
  dc.drawTextInRect(litres(ml), new Rect(0, c - nh * 0.72, size, nh));
  dc.setFont(Font.mediumRoundedSystemFont(size * 0.105)); dc.setTextColor(W.sub);
  dc.drawTextInRect('litru', new Rect(0, c + nh * 0.36, size, size * 0.16));
  return dc.getImage();
}
const run = q => `scriptable:///run/${encodeURIComponent(Script.name())}${q ? '?' + q : ''}`;
function circleBtn(parent, sym, url, size = 30) {
  const b = parent.addStack();
  b.size = new Size(size, size); b.cornerRadius = size / 2; b.backgroundColor = W.btn; b.centerAlignContent();
  if (url) b.url = url;
  const s = SFSymbol.named(sym); s.applySemiboldWeight();
  const im = b.addImage(s.image); im.imageSize = new Size(size * 0.42, size * 0.42); im.tintColor = W.white;
  return b;
}
function pillBtn(parent, text, url) {
  const b = parent.addStack();
  b.size = new Size(0, 30); b.cornerRadius = 15; b.backgroundColor = W.btn; b.setPadding(0, 12, 0, 12); b.centerAlignContent(); b.url = url;
  const t = b.addText(text); t.font = Font.semiboldRoundedSystemFont(14); t.textColor = W.white;
  return b;
}
function title(parent, txt) { const t = parent.addText(txt); t.font = Font.semiboldRoundedSystemFont(15); t.textColor = W.title; t.lineLimit = 1; return t; }
function widget(d, err) {
  const fam = config.widgetFamily || 'small', small = fam === 'small';
  const w = new ListWidget();
  const g = new LinearGradient(); g.colors = [W.top, W.bottom]; g.locations = [0, 1]; g.startPoint = new Point(0, 0); g.endPoint = new Point(0.3, 1);
  w.backgroundGradient = g;
  w.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  if (!d) {
    w.setPadding(14, 14, 14, 14);
    const h = w.addStack(); h.addSpacer(); title(h, 'Pitný režim'); h.addSpacer();
    w.addSpacer();
    const e = w.addText(err || 'Klepni a přihlas se'); e.font = Font.mediumRoundedSystemFont(13); e.textColor = W.sub; e.centerAlignText();
    w.addSpacer(); w.url = run(''); return w;
  }
  const ml = d.day.w || 0, p = d.goal ? ml / d.goal : 0, has = (d.day.wl || []).length > 0;
  if (small) {
    // malý widget má v iOS jen jedno místo na klepnutí – otevře nabídku (+ / −), tlačítka jsou orientační
    w.setPadding(10, 12, 12, 12);
    const h = w.addStack(); h.centerAlignContent();
    h.addSpacer(26); h.addSpacer(); title(h, 'Pitný režim'); h.addSpacer();
    circleBtn(h, 'arrow.counterclockwise', null, 26);
    w.addSpacer(2);
    const mid = w.addStack(); mid.addSpacer();
    const im = mid.addImage(ring(p, 94, ml, true)); im.imageSize = new Size(94, 94);
    mid.addSpacer();
    w.addSpacer(4);
    const f = w.addStack(); f.centerAlignContent();
    circleBtn(f, 'minus', null, 30); f.addSpacer();
    const t = f.addText('z ' + goalL(d.goal)); t.font = Font.mediumRoundedSystemFont(14); t.textColor = W.sub;
    f.addSpacer(); circleBtn(f, 'plus', null, 30);
    w.url = run('');
    return w;
  }
  // střední / velký: tlačítka fungují samostatně
  w.setPadding(14, 16, 14, 16);
  const row = w.addStack(); row.centerAlignContent();
  const im = row.addImage(ring(p, 118, ml, false)); im.imageSize = new Size(118, 118);
  row.addSpacer(16);
  const col = row.addStack(); col.layoutVertically();
  title(col, 'Pitný režim');
  col.addSpacer(4);
  const s = col.addText(`${Math.round(p * 100)} % · z ${goalL(d.goal)}`); s.font = Font.mediumRoundedSystemFont(13); s.textColor = W.sub;
  col.addSpacer();
  const b = col.addStack(); b.centerAlignContent();
  circleBtn(b, 'minus', has ? run('undo=1') : null, 30);
  d.steps.slice(0, 2).forEach(st => { b.addSpacer(8); pillBtn(b, '+' + fmt(st), run('add=' + st)); });
  w.url = run('');
  return w;
}

/* ─── ve Scriptable ─── */
async function say(title, msg) { const al = new Alert(); al.title = title; al.message = msg || ''; al.addAction('OK'); await al.present(); }
async function menu(a, first) {
  let d = await load(a), msg = first || '';
  for (;;) {
    const al = new Alert();
    al.title = msg || 'Pitný režim';
    al.message = `Dnes ${litres(d.day.w || 0)} z ${goalL(d.goal)}`;
    d.steps.forEach(s => al.addAction('+' + fmt(s) + ' ml'));
    if ((d.day.wl || []).length) al.addDestructiveAction('Vrátit poslední');
    al.addAction('Odhlásit widget');
    al.addCancelAction('Hotovo');
    const i = await al.present();
    if (i === -1) return;
    if (i < d.steps.length) { d.day = await water(a, d.steps[i]); msg = '+' + fmt(d.steps[i]) + ' ml'; continue; }
    if ((d.day.wl || []).length && i === d.steps.length) { d.day = await water(a, -1); msg = 'Vráceno'; continue; }
    Keychain.remove(KEY); await say('Odhlášeno', 'Widget už nemá přístup k účtu. Přihlásíš se dalším spuštěním skriptu.'); return;
  }
}

const q = args.queryParameters || {};
if (config.runsInWidget) {
  let d = null, err = null;
  try { const a = await token(); if (a) d = await load(a); else err = 'Otevři skript ve Scriptable a přihlas se'; }
  catch (e) { err = e.message; }
  Script.setWidget(widget(d, err));
} else {
  try {
    let a = await token();
    if (!a) a = await login();
    if (a) {
      if (q.add) { const ml = Number(q.add); await water(a, ml); await menu(a, '+' + fmt(ml) + ' ml'); }
      else if (q.undo) { await water(a, -1); await menu(a, 'Vráceno'); }
      else await menu(a);
    }
  } catch (e) { await say('Fokus', e.message); }
}
Script.complete();
