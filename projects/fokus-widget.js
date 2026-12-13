// Fokus – voda · widget pro Scriptable (iPhone)
// Zdroj: https://vladacech.cz/projects/fokus-widget.js – návod je ve Fokusu v Nastavení.
//
// Čte a zapisuje vodu přes synchronizaci Fokusu (účet z Posilovny, Firestore users/{uid}/fokus/dRRRR-MM),
// takže ve Fokusu musí být zapnutá synchronizace. Heslo se nikam neukládá – v Klíčence Scriptable
// zůstane jen přihlašovací token. Konfigurace Firebase není tajná, data chrání pravidla Firestore.
//
// Malý widget: klepnutí přidá vodu (množství = parametr widgetu, jinak první tlačítko z Fokusu).
// Střední a velký: tlačítka podle nastavení Fokusu. Spuštění ve Scriptable: nabídka (přidat, vrátit, odhlásit).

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
  r.headers = { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', Referer: 'https://vladacech.cz/' };
  if (token) r.headers.Authorization = 'Bearer ' + token;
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
  if (st !== 200) throw new Error(st === 403 ? 'Databáze odmítla přístup.' : 'Načtení se nepovedlo (' + st + ').');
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
function bar(p, w) {
  const h = 6, dc = new DrawContext();
  dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true;
  const pth = (x) => { const b = new Path(); b.addRoundedRect(new Rect(0, 0, x, h), h / 2, h / 2); return b; };
  dc.addPath(pth(w)); dc.setFillColor(C.line); dc.fillPath();
  if (p > 0) { dc.addPath(pth(Math.max(h, w * Math.min(1, p)))); dc.setFillColor(C.water); dc.fillPath(); }
  return dc.getImage();
}
const run = q => `scriptable:///run/${encodeURIComponent(Script.name())}${q ? '?' + q : ''}`;
function widget(d, err) {
  const fam = config.widgetFamily || 'medium', small = fam === 'small';
  const w = new ListWidget();
  w.backgroundColor = C.bg; w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  const head = w.addStack(); head.centerAlignContent();
  const dot = head.addText('●'); dot.font = Font.systemFont(7); dot.textColor = C.acc; dot.shadowColor = C.acc; dot.shadowRadius = 4;
  head.addSpacer(6);
  const tt = head.addText('Voda'); tt.font = Font.mediumSystemFont(12); tt.textColor = C.mute;
  head.addSpacer();
  if (!d) {
    w.addSpacer();
    const e = w.addText(err || 'Klepni a přihlas se'); e.font = Font.systemFont(12); e.textColor = C.mute;
    w.addSpacer(); w.url = run(''); return w;
  }
  const ml = d.day.w || 0, p = d.goal ? ml / d.goal : 0;
  if (!small) { const pc = head.addText(Math.round(p * 100) + ' %'); pc.font = Font.mediumSystemFont(12); pc.textColor = p >= 1 ? C.acc : C.dim; }
  w.addSpacer(small ? 8 : 6);
  const v = w.addStack(); v.bottomAlignContent();
  const big = v.addText(fmt(ml)); big.font = Font.semiboldSystemFont(small ? 26 : 30); big.textColor = C.ink; big.minimumScaleFactor = .7; big.lineLimit = 1;
  v.addSpacer(4);
  const of = v.addText('/ ' + fmt(d.goal) + ' ml'); of.font = Font.systemFont(small ? 11 : 12); of.textColor = C.mute; of.lineLimit = 1;
  w.addSpacer(8);
  const img = w.addImage(bar(p, small ? 126 : 300)); img.imageSize = new Size(small ? 126 : 300, 6);
  w.addSpacer();
  if (small) {
    const step = Number(args.widgetParameter) || d.steps[0];
    const b = w.addStack(); b.backgroundColor = C.card; b.cornerRadius = 12; b.setPadding(7, 10, 7, 10); b.centerAlignContent();
    b.addSpacer(); const bt = b.addText('+' + fmt(step) + ' ml'); bt.font = Font.semiboldSystemFont(13); bt.textColor = C.water; b.addSpacer();
    w.url = run('add=' + step);
  } else {
    const row = w.addStack();
    d.steps.forEach((s, i) => {
      if (i) row.addSpacer(8);
      const b = row.addStack(); b.backgroundColor = C.card; b.cornerRadius = 12; b.setPadding(8, 10, 8, 10); b.centerAlignContent(); b.url = run('add=' + s);
      b.addSpacer(); const bt = b.addText('+' + fmt(s)); bt.font = Font.semiboldSystemFont(14); bt.textColor = C.water; b.addSpacer();
    });
    if ((d.day.wl || []).length) {
      row.addSpacer(8);
      const u = row.addStack(); u.backgroundColor = C.card; u.cornerRadius = 12; u.setPadding(8, 12, 8, 12); u.url = run('undo=1');
      const ut = u.addText('↶'); ut.font = Font.semiboldSystemFont(14); ut.textColor = C.mute;
    }
    w.url = run('');
  }
  return w;
}

/* ─── ve Scriptable ─── */
async function say(title, msg) { const al = new Alert(); al.title = title; al.message = msg || ''; al.addAction('OK'); await al.present(); }
async function menu(a, first) {
  let d = await load(a), msg = first || '';
  for (;;) {
    const al = new Alert();
    al.title = msg || 'Voda';
    al.message = `Dnes ${fmt(d.day.w || 0)} / ${fmt(d.goal)} ml`;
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
