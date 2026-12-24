"""Vytáhne z pruser-na-zizkove.html všechny repliky: kdo, text v bublině, text ke čtení a název nahrávky.
Text ke čtení i název počítá přímo kód hry (vyslov, otisk) přes jsc, aby se nemohly rozejít."""
import json, os, re, subprocess, tempfile
TADY = os.path.dirname(os.path.abspath(__file__)); HRA = os.path.join(TADY, '..', 'pruser-na-zizkove.html')
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'

def retezec(s, i):
    """konec řetězce, který začíná na i"""
    q = s[i]; j = i + 1
    while s[j] != q: j += 2 if s[j] == '\\' else 1
    return j + 1

def zavorka(s, i):
    """konec závorky otevřené na i, řetězce přeskakuje"""
    h = 0
    while True:
        c = s[i]
        if c in '\'"`': i = retezec(s, i); continue
        if c in '([{': h += 1
        elif c in ')]}':
            h -= 1
            if not h: return i + 1
        i += 1

def casti(s):
    """rozdělí obsah závorky podle čárek na nejvyšší úrovni"""
    o, h, z, i = [], 0, 0, 0
    while i < len(s):
        c = s[i]
        if c in '\'"`': i = retezec(s, i); continue
        if c in '([{': h += 1
        elif c in ')]}': h -= 1
        elif c == ',' and not h: o.append(s[z:i]); z = i + 1
        i += 1
    return [x.strip() for x in o + [s[z:]] if x.strip()]

def hodnota(l): return json.loads('"' + re.sub(r"\\'", "'", l[1:-1]).replace('"', '\\"') + '"')

def texty(v):
    """všechny věty ve výrazu, bez názvů příznaků a předmětů"""
    o, i = [], 0
    while i < len(v):
        if v[i] in '\'"`':
            j = retezec(v, i); pred = v[:i].rstrip()
            if not re.search(r'(\bf|has|sfx|hs|inv\.includes)\($|===?$|!==?$', pred): o.append((v[i:j], pred[-1:] == '+' or v[j:].lstrip()[:1] == '+'))
            i = j
        else: i += 1
    return o

def nacti():
    h = open(HRA, encoding='utf-8').read(); js = '\n'.join(re.findall(r'<script id="(?:engine|story|cheb|boleslav)">(.*?)</script>', h, re.S))
    dab = set(re.findall(r'\b([a-z]{3}): \[[01], [\d.]+, [\d.]+, [\d.]+\]', js)); R, div = {}, []
    def pridej(kdo, lit, volby='', slep=False):
        if slep or '${' in lit: div.append((kdo, lit)); return
        t = hodnota(lit)
        if not re.search(r'[A-Za-zÁ-ž]', t): return
        m = re.search(r"\bh: '(\w+)'", volby); kdo = 'jat' if 'jat: 1' in volby else m[1] if m else kdo
        R[(kdo + ('-tel' if 'tel: 1' in volby else ''), t)] = 1
    def vyraz(kdo, v, volby=''):
        for lit, slep in texty(v): pridej(kdo, lit, volby, slep)
    for m in re.finditer(r"\b(me|say)\(", js):
        if js[:m.start()].endswith(('const ', 'function ')): continue
        a = casti(js[m.end():zavorka(js, m.end() - 1) - 1])
        if m[1] == 'me': vyraz('skv', a[0], a[1] if len(a) > 1 else '')
        elif a[0][0] == "'": vyraz(a[0][1:-1], a[1], a[2] if len(a) > 2 else '')
    # rozhovory: ['kdo', 'věta', volby] a volby [id, 'otázka', () => …]; výrazy v závorkách vezmi celé
    for m in re.finditer(r"\[('(\w+)'),", js):
        a = casti(js[m.start() + 1:zavorka(js, m.start()) - 1])
        if len(a) < 2 or not re.search(r"['`]", a[1]): continue
        if m[2] in dab and (len(a) == 2 or a[2][0] == '{'): vyraz(m[2], a[1], a[2] if len(a) > 2 else '')
        elif len(a) > 2 and re.match(r'(async )?\(\) =>|\w+$', a[2]): vyraz('skv', a[1])
        elif len(a) == 2 and re.fullmatch('[a-z]{1,3}', m[2]) and re.search(r"[.!?“]'$", a[1]): vyraz('skv', a[1])
    # zkratky d(…) = Drbal v telefonu, k(…) = Kredenc za dveřmi
    for z, kdo, vo in (('d', 'drb', 'tel: 1'), ('k', 'kre', '')):
        for m in re.finditer(r"await %s\(('(?:[^'\\]|\\.)*')\)" % z, js): pridej(kdo, m[1], vo)
    def pole(jm):
        i = re.search(r'const %s = (?:\(\) => )?\[' % jm, js).end() - 1; return casti(js[i + 1:zavorka(js, i) - 1])
    for jm, kdo in (('URAZKY', 'buc'), ('KECY', 'lad')):
        for p in pole(jm): a = casti(p[1:-1]); pridej(kdo, a[0]); pridej('skv', a[1])
    for jm in ('TRAPNY', 'NEJDE', 'TRAPKY'):
        for p in pole(jm): pridej('skv', p)
    for jm in ('RADY', 'RADYCH', 'RADYM'):
        for p in pole(jm):
            for x in casti(p[1:-1])[1:3]: R[('jat', 'Tady játra. ' + hodnota(x))] = 1
    pridej('skv', "'Nic, já jen tak votravuju.'")
    for m in re.finditer(r"klic\('(\w+)', ('(?:[^'\\]|\\.)*')\)", js): pridej(m[1], m[2])
    return h, list(R), div

def dopln(h, R):
    """přes jsc dopočítá text ke čtení a název souboru"""
    a = h.index('const VYSL ='); b = h.index('const REC =', a)
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
        f.write(h[a:b] + '\nprint(JSON.stringify(' + json.dumps([list(r) for r in R], ensure_ascii=False) + '.map(([k, t]) => { const v = vyslov(t); return [k, t, v, v && otisk(k, v)]; })));')
    o = subprocess.run([JSC, f.name], capture_output=True, text=True); os.unlink(f.name)
    if o.returncode: raise SystemExit(o.stdout + o.stderr)
    return [r for r in json.loads(o.stdout) if r[2]]

if __name__ == '__main__':
    h, R, div = nacti(); r = dopln(h, R); print(len(R), 'replik,', len(r), 'ke čtení,', len({x[3] for x in r}), 'nahrávek'); print('skládané:', *div, sep='\n  ')
    from collections import Counter; print(Counter(x[0] for x in r))
