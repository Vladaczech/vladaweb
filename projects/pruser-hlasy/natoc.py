"""Předtočí dabing hry Průser na Žižkově. Natočí jen chybějící repliky a smaže nahrávky, které už hra nepoužívá.

Potřebuje macOS (jsc, afconvert), balíček piper-tts a dva české hlasy z huggingface.co/rhasspy/piper-voices:
cs_CZ-jirka-medium (CC0) a cs_CZ-kasandra-medium (CC BY 4.0, Ondřej Šimek) uložené jako jirka.onnx(.json) a kasandra.onnx(.json).
  python natoc.py SLOZKA_S_HLASY            natočí, co chybí
  python natoc.py SLOZKA_S_HLASY skv kre    natočí znovu všechno od těchhle postav
  DIL=0/3 python natoc.py …                 jen každá třetí replika (tři procesy naráz)"""
import os, re, subprocess, sys, wave, zlib
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig
import repliky
TADY = os.path.dirname(os.path.abspath(__file__)); SR = 22050
# hlas, výška, barva (pod 1 = větší chlap), tempo ve znacích za sekundu, hlasitost, úpravy
POST = {
    'skv': ('jirka', .77, .90, 13.8, 1, 'chrapot'), 'drb': ('jirka', .98, 1.05, 15.2, 1, 'nos'), 'ink': ('jirka', 1.02, 1.05, 12.6, .9, ''), 'kre': ('jirka', .58, .75, 11, 1.05, 'bas'),
    'bed': ('jirka', .69, .86, 13.2, 1, 'bas'), 'ota': ('jirka', 1.2, 1.14, 15, .95, 'nos'), 'cir': ('jirka', .84, .97, 11.6, 1, 'opily'), 'buc': ('jirka', .64, .80, 14, 1.1, 'bas chrapot'),
    'hel': ('jirka', .92, 1.02, 11.6, .95, 'stary'), 'ven': ('jirka', .81, .95, 13.8, 1, 'huba'), 'tra': ('jirka', 1.1, 1.1, 13.6, .95, ''), 'wal': ('jirka', .73, .88, 11.6, 1, 'duch'),
    'str': ('jirka', .88, 1, 13.4, 1, 'prilba duch'), 'hus': ('jirka', .62, .80, 11, 1, 'duch'), 'wan': ('jirka', 1.14, 1.08, 11.8, .95, 'stary duch'), 'jat': ('jirka', 1.24, 1.2, 13, .9, 'sbor'),
    'lad': ('jirka', .96, 1, 16.4, 1, ''), 'duc': ('jirka', 1.06, .98, 10.8, .95, 'stary'), 'kil': ('jirka', .86, .9, 14.6, 1, 'chrapot'), 'boh': ('jirka', .66, .84, 12.6, 1, 'bas huba'),
    'vra': ('jirka', .86, 1.06, 12, 1, 'nos'), 'spa': ('jirka', 1.12, .98, 13.8, 1, ''), 'kle': ('jirka', 1.04, 1.06, 15, 1, 'duch'), 'lau': ('jirka', .66, .9, 10.6, .95, 'duch'), 'odt': ('jirka', .74, 1, 13.4, 1, 'huba'),
    'jol': ('kasandra', .84, .93, 13.2, 1, 'chrapot'), 'ohr': ('kasandra', 1.12, 1.08, 15.4, .95, ''), 'cas': ('kasandra', 1, 1, 12, 1, ''),
}

def prevzorkuj(x, r):
    """zrychlí r-krát (posune výšku i barvu hlasu), přes spektrum"""
    n = len(x); m = max(8, int(round(n / r))); X = np.fft.rfft(x); Y = np.zeros(m // 2 + 1, complex); k = min(len(X), len(Y)); Y[:k] = X[:k]; return np.fft.irfft(Y, m) * m / n

def zrychli(x, q):
    """změní tempo q-krát beze změny výšky (WSOLA)"""
    if abs(q - 1) < .02: return x
    N, H, T = 660, 330, 190; w = np.hanning(N + 1)[:N]; m = int(len(x) / q); y = np.zeros(m + 2 * N); x = np.concatenate([np.zeros(T), x, np.zeros(N * 2 + 2 * T)]); y[:H] += x[T:T + H] * w[H:]; pred = None
    for k in range(m // H + 1):
        i = int(k * H * q) + T
        if pred is not None: i += int(np.correlate(x[i - T:i + T + N], pred, 'valid').argmax()) - T
        if i + N + H > len(x): break
        y[k * H:k * H + N] += x[i:i + N] * w; pred = x[i + H:i + H + N]
        if len(pred) < N: break
    return y[:m]

def barva(x, q):
    """posune barvu hlasu (formanty) q-krát, výška zůstane"""
    if abs(q - 1) < .01: return x
    N, H = 1024, 256; w = np.hanning(N + 1)[:N]; x = np.concatenate([np.zeros(N), x, np.zeros(N)]); y = np.zeros(len(x)); f = np.arange(N // 2 + 1)
    for i in range(0, len(x) - N, H):
        X = np.fft.rfft(x[i:i + N] * w); c = np.fft.irfft(np.log(abs(X) + 1e-4)); c[36:-35] = 0; e = np.fft.rfft(c).real
        y[i:i + N] += np.fft.irfft(X * np.exp(np.clip(np.interp(f / q, f, e) - e, -2.3, 2.3))) * w
    return y[N:-N] / 1.5

def ekv(x, body):
    """křivka zesílení [(Hz, dB), …]"""
    f = np.fft.rfftfreq(len(x), 1 / SR); g = np.interp(np.log2(f + 1), [np.log2(a + 1) for a, _ in body], [b for _, b in body]); return np.fft.irfft(np.fft.rfft(x) * 10 ** (g / 20), len(x))

def kolisej(x, hz, hloubka, rng):
    """pomalé nebo chvějivé rozladění"""
    n = len(x); t = np.arange(n) / SR; ph = rng.uniform(0, 6.28); d = hloubka / (2 * np.pi * hz) * SR * np.sin(2 * np.pi * hz * t + ph); y = np.fft.irfft(np.fft.rfft(x), n)
    v = prevzorkuj(y, .25); return np.interp(np.clip((np.arange(n) + d) * 4, 0, len(v) - 1), np.arange(len(v)), v)

def dozvuk(x, delka, podil, rng):
    n = int(delka * SR); ir = rng.standard_normal(n) * np.exp(-6.2 * np.arange(n) / n); ir = ekv(ir, [(0, -30), (250, 0), (2500, -4), (6000, -18), (11025, -30)]); ir /= np.sqrt((ir ** 2).sum())
    m = len(x) + n; w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m); y = np.concatenate([x, np.zeros(n)]); return y + w * podil

def srovnej(x, cil=.13):
    """hlasitost podle mluvených úseků, špičky zaoblí"""
    o = np.sqrt(np.convolve(x ** 2, np.ones(1102) / 1102, 'same')); h = o > o.max() * .18; x = x * cil / (np.sqrt((x[h] ** 2).mean()) + 1e-9); return np.tanh(x * 1.15) / 1.15

def orez(x, prah=.012):
    o = np.convolve(abs(x), np.ones(220) / 220, 'same') > prah * abs(x).max() * 4; i = np.flatnonzero(o); return x if not len(i) else x[max(0, i[0] - 500):i[-1] + 1500]

def natoc(hlasy, kdo, t, v):
    zak, tel = kdo[:3], kdo.endswith('-tel'); jm, r, b, tempo, hlas, ef = POST[zak]; rng = np.random.default_rng(zlib.crc32((kdo + v).encode())); krik = bool(re.search(r'[A-ZÁ-Ž]{3,}', t))
    if krik: r *= 1.1; b *= 1.02; tempo *= 1.05; hlas *= 1.15
    p = hlasy[jm]; vety = [x for x in re.split(r'(?<=[.!?]) +', v) if re.search(r'\w', x)]; kusy = []
    for w in vety:
        cil = max(.3, (len(w) + 1.5) / tempo); L = {'jirka': .84, 'kasandra': 1.02}[jm]
        for _ in range(2):
            a = orez(np.concatenate([c.audio_float_array for c in p.synthesize(w, SynthesisConfig(length_scale=L, noise_scale=.55, noise_w_scale=.6))]).astype(float)); q = len(a) / SR / r / cil
            if .75 < q < 1.6: break
            L = float(np.clip(L / q * (1.3 if q > 1 else .9), .55, 1.5))
        a = prevzorkuj(zrychli(a, float(np.clip(q, .72, 1.75))), r); kusy += [barva(a, b / r), np.zeros(int(SR * (.2 if zak not in ('kre', 'hus', 'wal') else .32)))]
    x = np.concatenate(kusy[:-1])
    if 'chrapot' in ef: x = srovnej(x); x = .72 * x + .28 * ekv(np.tanh(x * 7) * .13, [(0, -20), (300, 0), (3000, 0), (7000, -14), (11025, -30)])
    if 'bas' in ef: x = ekv(x, [(0, 0), (90, 5), (220, 4), (700, 0), (3000, 0), (11025, -2)])
    if 'nos' in ef: x = ekv(x, [(0, -8), (200, -4), (900, 2), (1300, 5), (2200, 1), (11025, 0)])
    if 'huba' in ef: x = ekv(x, [(0, 0), (200, 2), (600, 3), (1800, 0), (4000, -5), (11025, -10)])
    if 'opily' in ef: x = kolisej(x, .8, .045, rng)
    if 'stary' in ef: x = kolisej(x, 5.6, .014, rng); x = ekv(x, [(0, -6), (150, -3), (500, 0), (2500, 3), (11025, 0)])
    if 'sbor' in ef:
        y = np.zeros(int(len(x) * 1.02) + 900); [y.__setitem__(slice(z, z + len(q)), y[z:z + len(q)] + q * g) for q, z, g in ((x, 0, .75), (kolisej(x, 2.1, .02, rng), 420, .55), (kolisej(prevzorkuj(x, .985), 1.3, .03, rng), 780, .5))]; x = ekv(y, [(0, 0), (300, 3), (1500, 0), (5000, -9), (11025, -20)])
    if 'prilba' in ef: x = ekv(x, [(0, -10), (250, -5), (700, 4), (1100, 0), (1900, 5), (3000, -2), (11025, -6)]); y = np.concatenate([x, np.zeros(900)]); y[150:150 + len(x)] += .42 * x; y[331:331 + len(x)] -= .25 * x; x = y
    if 'duch' in ef: x = dozvuk(x, 1.1 if 'prilba' not in ef else .7, .5 if 'prilba' not in ef else .3, rng)
    if tel: x = srovnej(x); x = ekv(np.tanh(x * 3) * .3, [(0, -60), (260, -30), (420, 0), (2900, 0), (3600, -26), (11025, -60)])
    x = srovnej(x) * hlas; k = np.flatnonzero(np.convolve(abs(x), np.ones(440) / 440, 'same') > .007); x = x[:k[-1] + 700]; n = 300; x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n); return np.clip(x, -.98, .98)

def uloz(x, jm):
    w = os.path.join(os.environ.get('TMPDIR', '/tmp'), jm + '.wav')
    with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((x * 32767).astype('<i2').tobytes())
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '24000', '-q', '127', w, os.path.join(TADY, jm + '.m4a')], check=True, capture_output=True); os.unlink(w)

if __name__ == '__main__':
    h, R, div = repliky.nacti(); r = repliky.dopln(h, R); jmena = {}
    for kdo, t, v, o in r:
        if o in jmena and jmena[o] != (kdo, v): raise SystemExit(f'Dvě repliky mají stejný otisk: {o}')
        jmena[o] = (kdo, v)
    znovu, jen = sys.argv[2:], os.environ.get('JEN'); i, n = map(int, os.environ.get('DIL', '0/1').split('/'))
    dela = [x for x in r if (x[0][:3] in znovu or not os.path.exists(os.path.join(TADY, x[3] + '.m4a')))]
    if jen: c = {}; dela = [x for x in dela if c.setdefault(x[0], []).append(1) or len(c[x[0]]) <= int(jen)]
    dela = dela[i::n]; hlasy = {k: PiperVoice.load(os.path.join(sys.argv[1], k + '.onnx')) for k in ('jirka', 'kasandra')} if dela else {}
    for kdo, t, v, o in dela: uloz(natoc(hlasy, kdo, t, v), o)
    if i == 0:
        for s in os.listdir(TADY):
            if s.endswith('.m4a') and s[:-4] not in jmena: os.unlink(os.path.join(TADY, s)); print('smazáno', s)
    print('natočeno', len(dela), 'z', len(jmena))
