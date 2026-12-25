# vladaweb

Osobní rozcestník projektů na GitHub Pages, běží na vlastní doméně `vladacech.cz` (soubor `CNAME`; DNS je u Wedosu – záznamy A na GitHub Pages a `www` jako CNAME na `vladaczech.github.io`). Stará adresa `vladaczech.github.io/vladaweb` na doménu přesměruje. Odkazy v repu drž relativní. `index.html` je hlavní stránka (krátký popis webu + dlaždice sekcí), `aplikace.html` je deck za heslem, `deck-data.json` jeho data, `projects/` jednotlivé stránky.

## Vzhled aplikací

Posilovna, Daily, Teď, Engram a Zpěvník mají jednotný „liquid glass“ vzhled: samostatný blok `<style id="glass">` hned za základními styly (průsvitné panely s rozmazáním, barevné pozadí `body::before`, systémové písmo, kapslová tlačítka, plovoucí spodní lišta). Barvy, světlý/tmavý režim a funkce řídí původní styly – nové komponenty stylovat stejně a sklo doplnit do bloku `glass`.

Posilovna, Daily, Teď a Engram mají nad sklem ještě vrstvu „Klid“ (Fokus ji má rovnou v základních stylech) (`<style id="calm">` hned za `glass`): písmo Inter (jediné načítané), neutrální plochy (tmavá #0e0f0f / světlá #f4f4f1), tlumený akcent každé aplikace, klidnější nadpisy (sekce malým šedým písmem, bez kapitálek) a **jemná záře akcentu** (hlavní tlačítko, aktivní ikona lišty, stavové tečky, průběhy, odškrtnutí) – záři zachovat, ale mírnou. V Posilovně jsou barvy v `THEMES` (výchozí varianta „Klid“, id `neon` kvůli uloženým nastavením a ikonám).

## Hlavní stránka a zámek sekce Aplikace

Dlaždice „Aplikace“ na `index.html` se ptá na heslo; po správném zadání uloží otisk do `localStorage` (nebo `sessionStorage`, když se nemá pamatovat) pod klíčem `vw:apps` a pustí na `aplikace.html`. Ta má hned na začátku `<head>` zámek, který bez otisku vrátí na `./#aplikace` (hlavní stránka pak rovnou otevře okno s heslem).

Odemčené zařízení naopak `index.html` hned na začátku `<head>` přesměruje rovnou na `aplikace.html` (stejný otisk jako v zámku). Úvodní stranu ukáže jen `./?home` (logo v Aplikacích) nebo adresa s `#…`. Tlačítko Zamknout v patičce Dalších otisk smaže a vrátí na `./?home`; při změně hesla je otisk potřeba přepsat i v tomhle přesměrování.

- Heslo v repu není čitelně, jen jeho otisk (PBKDF2-SHA256, sůl `vladacech.cz:aplikace:v1`, 310000 kol) – konstanta `APPS_HASH` v `index.html` a `H` v zámku v `aplikace.html`. Heslo nikdy nepiš do kódu, commitů ani sem. Při změně hesla přepiš obě konstanty:
  `python3 -c "import hashlib,getpass;print(hashlib.pbkdf2_hmac('sha256',getpass.getpass().encode(),b'vladacech.cz:aplikace:v1',310000).hex())"`
- Je to jen zámek proti náhodným návštěvníkům: repo je veřejné a stránky v `projects/` se dají otevřít přímým odkazem. Záměrně – Posilovnu používají i další lidé a aplikace přidané na plochu telefonu mají vlastní úložiště, takže zámek na jednotlivých projektech by je rozbil. Citlivá data chrání přihlášení (Firebase), ne tenhle zámek.
- Další sekce = další `<a class="tile">` v `.tiles` na `index.html`.
- `aplikace.html` ukazuje vybrané aplikace jako dlaždice, ostatní jsou ve sbalené sekci „Další“ (seznam podle témat z decku, hledání). Výběr a pořadí dlaždic (tlačítko Upravit: křížek odebere, plus v Dalších přidá, tažení přesune) je jen v zařízení – `localStorage` `vw:pins` = pole odkazů (`odkaz`), výchozí `DEFAULT_PINS`. Ikona aplikace se bere z `APPICON` podle názvu souboru (nová aplikace = přidat řádek), jinak počáteční písmeno. Správa decku (heslo PIN, GitHub, export/import) je v patičce Dalších. Obě stránky mají vzhled „Klid“ (Inter, neutrální plochy, světlý/tmavý režim podle systému).
- Odkazy „zpět na rozcestník“ v projektech vedou na `../aplikace.html`.
- Celý web je jedna instalovatelná aplikace: `manifest.webmanifest` v kořeni (`scope` a `start_url` = `./`, `display: standalone`), ikony `icons/vladaweb-*.png`, odkazované z `index.html` i `aplikace.html`. Díky rozsahu na celý web se aplikace z `projects/` otevřené z menu na ploše telefonu zobrazí bez lišty prohlížeče. Vlastní manifesty jednotlivých aplikací (`projects/*-icons/`) platí jen pro jejich samostatnou instalaci. Odkazy na vlastní stránky proto otevírat ve stejném okně, ne `target="_blank"`.

## Deck se upravuje ze dvou míst

`deck-data.json` mění jak Claude (commity z tohoto repa), tak web samotný (při úpravě decku v prohlížeči commituje přes GitHub API zprávou „Sync deck (web)“). Proto:

- Před každou úpravou `deck-data.json` nebo přidáním projektu spusť `git pull --rebase`, ať se nepřepíšou úpravy z webu.
- `deck-data.json` upravuj cíleně (načíst JSON, změnit, uložit kompaktně bez odřádkování na konci), nikdy ho nepřepisuj starší kopií.
- Po commitu pushni až po pullu; když push selže kvůli novějšímu commitu z webu, `git pull --rebase` a push znovu.
- Nový projekt = soubor v `projects/` + záznam v příslušném tématu v `deck-data.json` (`nazev`, `popis`, `odkaz: "./projects/…"`, `tagy: []`, `stav: "live"`).

Web při načtení čte deck přímo z GitHub API (Pages mají zpoždění), neodeslané úpravy z prohlížeče slučuje s tím, co mezitím přibylo na GitHubu.

## Posilovna (`projects/posilovna.html`)

Přihlášení (jméno + heslo, obnova hesla e-mailem) a data tréninků běží přes Firebase (Auth + Firestore), ne přes GitHub. Konfigurace webové aplikace (projekt `posilovna-59716`) je v konstantě `FIREBASE_CONFIG` – není tajná, data chrání pravidla Firestore. Pravidla Firestore jsou v konstantě `RULES` – při jejich změně je potřeba je znovu publikovat ve Firebase konzoli.

Správce (přehled uživatelů, ikona vedle nastavení) = účet, který má dokument `admins/{uid}` založený ručně ve Firebase konzoli. Pravidla mu dovolí číst jen `users/{uid}`, `workouts` a `cx` ostatních – fotky, poznámky a tělesnou váhu ne. Cizí data a hlášení projdou při načtení přes `safeWorkout`/`safeCx`/`safeReport` (ochrana proti podstrčenému HTML) – nové pole pro správce přidej i tam.

**Zápis váhy:** `s.w` je vždy celková zátěž (z ní objem, 1RM, doporučení). Zapisuje se tak, jak se nakládá – u dvou jednoruček váha jedné, u strojů/kladek podle `S.set.side[id]` (`'one'` = jedna strana, jinak součet). Převod přes `kf`, `inW`, `kgOf`; nové zobrazení váhy vždy přes `kgOf`, ne `fmt(s.w)`. Série zapsané po této změně mají `e: 1` (oprava starších záznamů jednoruček je bere jako hotové). Zpět na součet se zapisuje `'sum'`, klíč nemazat (nastavení se ukládá s `merge`).

**Doporučení:** `S.set.style` = `'pyr'` (výchozí, pyramida po sériích, `recommend` vrací `sets`) nebo `'straight'` (`recommendStraight`). Rozcvičovací série má `wu: 1` – je v tréninku i historii (`loggedSets`), ale `doneSets` ji vynechává, takže se nepočítá do objemu, rekordů ani doporučení. `s.p` = plánovaná váha; při odškrtnutí se rozdíl proti plánu přenese do dalších sérií.

**Běžecký plán** (`RUN_PLAN`, `runCard`, `runSheet`): půlmaraton od nuly, 21 týdnů × 3 běhy, úroveň na závod (18 km) už v týdnu `RUN_GOAL` = 17, poslední 4 týdny jsou rezerva a zvolnění, zapíná se v Nastavení → Běh (ostatním uživatelům se nic neukáže). `S.set.run = { on, race, off, done }` – plán se zarovná k datu závodu od konce, `off` = posun po „Zopakovat/Přeskočit týden“, `done['týden-běh']` = čas; odškrtnutí se ruší hodnotou 0, ne smazáním klíče (nastavení se ukládá s `merge`, smazaný klíč by se vrátil).

**Šablony** (`S.tpl`, kolekce `users/{uid}/templates`, stávající pravidla to pokrývají): `{ id, n, it: [{ ex, n: počet sérií }] }` bez vah – ty se při spuštění (`startTpl`) doplní podle posledních výkonů; trénink ze šablony nese její id v `tpl`. Na šablony se při startu aplikace nečeká. Rozpracovaná úprava je v `ui.tpl`, výběr cviků sdílí `pickSheet` (`ui.pickFor` = `'tpl'`/`'wo'`).

**Karta cviku:** hned vidět je směr doporučení, minule a série; zdůvodnění se rozbalí klepnutím (`ui.cardOpen[id] = 'why'`), Historie a Poznámky jsou až pod sériemi. Dokončení tréninku má jedno potvrzení. Běžící pauza se pamatuje v zařízení (`posilovna-rest`). Nastavení je rozcestník a jeho části (`ui.setSec`, `part` ve `vSet`).

**Hledání cviků** (`exSearch`, `searchInput`): pole se při psaní nepřekresluje, mění se jen seznam (`#lib-list`, `#pick-list`) – jinak na telefonu přeskakuje klávesnice.

**Vizualizace cviků** (`EX[].a`, `solve`/`solveFront`, `figSvg`, `drawFig`): postava ze dvou krajních poloh `A` a `B` (volitelně `M` = střední poloha, `Mb` = střední poloha při návratu – chůze, skok). Boční pohled, `front` = zepředu; vzdálené končetiny mají příponu 2 (`hand2`, `foot2`, `th2`…), `ul`/`fl` = zkrácená paže směřující do strany, `kn` = koleno na zemi. Stroje: `props` (lavice, polstry `pad`, rám), `stacks` (závaží, které se zvedá), `levers` (ramena stroje z osy k madlu), `bpad` (opěrka jedoucí se zády), `cable`, `land` (T-bar), `eqN` (válec přiložený k holeni). Zepředu navíc `same` (obě ruce na jednom náčiní), `eq1` (náčiní jen v pravé ruce) a `lean` (úklon trupu do strany). Kladka musí vést ze správné strany. Po úpravě vykreslit A i B (a střed) a ověřit, že ruce a nohy dosáhnou na cíl a nic není pod podlahou (y 150). Stejné kosti kreslí i karta ke sdílení.

**Vzhled:** „liquid glass“ vrstva je samostatný `<style id="glass">` za základními styly – barvy dál řídí `THEMES`.

Offline režim: `projects/posilovna-sw.js` (scope `./posilovna`, jiné stránky v `projects/` neovlivní). Stránka jde přes síť s 3,5s limitem a pak z mezipaměti (stahování doběhne na pozadí pro příští spuštění), takže změny v `posilovna.html` se projeví bez zásahu do SW. Při přidání/změně ikon, manifestů nebo knihoven z CDN uprav seznam v SW a zvyš `VERSION`. Manifesty a ikony (180/192/512) pro každou barevnou variantu jsou v `projects/posilovna-icons/`.

Hlášení (jen Nastavení → Nahlásit problém nebo nápad; zatřesení telefonem a motivační sekce byly na přání zrušeny – nevracet) se ukládají do `reports/{id}` (text, náhledy) a `reportPhotos/{id}_{i}` (plné fotky); číst je smí jen správce (Přehled → Hlášení). Hlášení zůstávají jen v aplikaci, nikam se neposílají (žádný e-mail ani jiná služba).

## Daily (`projects/daily.html`)

Osobní deník dne (voda, škály, návyky, priority, poznámka; spánek ani váha tu nejsou – váha se zadává v Posilovně) + auto (tankování, tachometr, výdaje, připomínky). Data jsou místně v `localStorage` (`daily:v1`); synchronizace je volitelná a používá účet z Posilovny (stejný Firebase projekt, `users/{uid}/daily/{koš}`) – stávající pravidla Firestore to pokrývají, správce tahle data nečte.

Koše: `cfg` (metriky `m:…`, auta `car:…`, připomínky `rem:…`), `car` (záznamy aut) a `RRRR-MM` (dny). Dokument má pole `r = { id: záznam }`; každý záznam nese `u` (čas změny, vyhrává novější) a smazání je `{ x: 1 }`. Výchozí metriky jsou v konstantě `DEF`, uživatelské úpravy je jen překrývají.

Offline režim: `projects/daily-sw.js` (scope `./daily`), ikony a manifest v `projects/daily-icons/`. Při změně seznamu souborů nebo knihoven zvyš `VERSION`. Ukázková data (`demoDB`) žijí jen v paměti, nikdy se neukládají ani neodesílají.

## Engram (`projects/engram.html`)

Kartičky s opakováním (FSRS). Karty, balíčky i průběh učení jsou v zařízení (IndexedDB `engram`, záloha do .json); synchronizace je volitelná a používá účet z Posilovny (Nastavení → Synchronizace).

**Synchronizace** (`SY`, `syDiff`, `syApply`, `syPush`): Firestore `users/{uid}/engram/{koš}` – stávající pravidla to pokrývají, správce tahle data nečte. Dokument má pole `r = { klíč: {v, u} | {x: 1, u} }`, vyhrává novější `u`. Klíče: `set` (nastavení), `d:<id>` balíček, `n:<id>` poznámka, `c:<id>` karta, `l:<čas>_<karta>` záznam opakování, `m:<id>` obrázek, `r:<id>` výsledek testu, `f:<id>` složka, `t:<id testu>` složka testu; koše `cfg`, `n0`–`nf`, `c0`–`cf`, `lRRRRMM`, `m-<id>`. Změny se v kódu jednotlivě nehlásí – `flush` po každém uložení zavolá `syDiff`, který porovná otisky záznamů s posledním známým stavem (`SY.h`) a smazané označí `{x: 1}`. Záznam, který synchronizace vidí poprvé, dostane jako `u` svůj vlastní čas (karta `last`, poznámka `modified`), aby nestudovaná kopie nepřepsala kartu s historií z jiného zařízení. `S.meta` (poslední balíček, záloha, extra nové karty) se nesynchronizuje.
- Zapnutí: ručně v Nastavení, nebo samo při spuštění (`syAuto`), když je v prohlížeči přihlášený účet Firebase (zjišťuje se v IndexedDB `firebaseLocalStorageDb` bez stahování SDK) a uživatel synchronizaci v tom zařízení ručně nevypnul (`localStorage` `engram:syncOff`). Banner na hlavní stránce nabízí přihlášení, při chybě synchronizace ukáže hlášku a tlačítko Opravit.
- Id musí být stejná ve všech zařízeních: balíček z knihovny `lib-<id balíčku>`, jeho poznámky `lib-<id karty>`, karty `<id poznámky>_<pořadí>` (`newCard`). `migrateLibIds` při spuštění převádí starší balíčky přidané s náhodnými id.

**Učení po kolech** (hlavní tlačítko balíčku, `Study.start(ids, {rounds: true})`): kola po `ROUND` (10) kartách bez ohledu na plán a denní limity, po každém kole přehled (`renderRound`: hodnocení v kole, naučeno = poslední hodnocení Dobře/Snadné, zvládnutí %, odhad zbývajícího času) a tlačítko Další kolo. `buildRound` bere nejdřív slabé karty (Znovu, Těžké), pak nové, pak naučené od nejdéle neviděných; karty z předchozího kola a sourozence téže poznámky až nakonec. Hodnocení se zapisuje do FSRS a `LOGS` stejně jako při běžném opakování (plán se tím posouvá). Stav karty se počítá z posledního záznamu v `LOGS` (`roundStats`, stejně jako podbarvení karty `lastGrade`). Opakování podle plánu (FSRS) je v nabídce balíčku a na hlavní stránce.

**Testy** (záložka Testy, `vTests`, `openTestSheet`, objekt `Test`): testy leží v knihovně vedle balíčků – `index.json` → `tests: [{id, file, name, group, desc, deck, abcd, open, count, updated}]` a soubor `{…, questions: [...]}`. Otázka ABCD `{id, t: 'abcd', q, o: [možnosti], a: index správné, x: vysvětlení}` – možnosti se při testu míchají, proto žádné „všechny výše uvedené“. Otevřená `{id, t: 'open', q, a: vzorová odpověď, k: [[klíčový bod, [kmeny slov bez diakritiky, malými písmeny]]], x}` – aplikace najde klíčové body v odpovědi a navrhne hodnocení (Správně/Částečně/Špatně), rozhoduje uživatel. `deck` = id balíčku z knihovny, u něj se v nabídce zobrazí „Test k balíčku“. Výsledky jsou v `S.testRuns` (synchronizují se jako `r:<id>`; `ids` = zodpovězené otázky, `wrong` = chybné, nedokončený test se při zavření uloží s `part: 1` a do „naposledy/nejlépe %“ se nepočítá). `testProgress` z nich počítá, kolik různých otázek už bylo zodpovězeno a kolik naposledy správně; u testu jde vybrat jen nezodpovězené (`Test.start` `o.skip`), stažené testy se ukládají i pro offline (`Store` `test:<id>`). Test ke každé nové lekci: zhruba 40–50 ABCD s věrohodnými špatnými možnostmi + 10–15 otevřených, `x` s číslem slidu.

**Složky** (podle předmětů; `S.folders = {id: {id, name, created}}`, `deckFolder`, `testFolder`, `openFolder`, `pickFolder`): společné pro balíčky i testy. Balíček má `d.folder` (id složky, `''` = výslovně bez složky), test `S.testFolders[id]`. Bez výslovného zařazení patří balíček/test do složky se stejným názvem jako jeho `group` v knihovně (`d.group` se doplňuje z knihovny) – proto se při vytváření složky nabízejí názvy předmětů z knihovny. Smazání složky balíčky ani testy nemaže. Na hlavní stránce i v Testech jsou složky sbalitelné (stav jen v zařízení, `localStorage` `engram:foldClosed`); složka se v pohledu ukáže, když v něm má obsah, nebo je úplně prázdná. Nabídka složky: učení po kolech přes všechny její balíčky.

**Knihovna balíčků** (`openLibrary`, tlačítko na hlavní stránce i v Nastavení → Data): obsah karet leží v repu v `projects/engram-decks/` – `index.json` (seznam: `id`, `file`, `name`, `group`, `desc`, `color`, `count`, `updated`) a jeden soubor na balíček (`{id, name, group, desc, color, updated, cards: [{id, t: basic|reverse|cloze, f, b, x, g: [štítky]}]}`, formátování jako v editoru: `**tučně**`, `==zvýraznění==`, řádky `- `, mezery `{{c1::…}}`). Čte se z raw.githubusercontent.com (hned po pushi na `main`), záložně z Pages.
- Přidaný balíček má `d.lib`, jeho poznámky `n.lib` (id karty) a `n.libH` (otisk obsahu). `libApply` při synchronizaci přidá nové karty, přepíše ty změněné v knihovně (stav učení zůstává), smaže odebrané z knihovny; kartu, kterou si uživatel smazal sám, znovu nepřidá.
- Při spuštění se odebírané balíčky doplní samy, ale jen když se změnilo `updated` v `index.json` – **při každé úpravě balíčku ho zvyš** (a přepočítej `count`).
- `id` karet se nesmí měnit (jinak se karta smaže a vznikne nová bez historie). Nová karta = nové unikátní `id` (`<balíček>-<8 hex>`).
- Kartičky z prezentací: jen látka (ne informace o předmětu), česky, jedna věc na kartu, do `x` číslo slidu. Repo je veřejné – žádné osobní údaje ani kontakty z prezentací. Pracovní soubory patří do `karticky/` (v `.gitignore`).

## Zpěvník (`projects/zpevnik.html`)

Kytarový zpěvník: sekce podle autorů, hledání, složky, poznámka k písni, transpozice (české značení, B = hes, H = h) a velikost písma.

Písně jsou dvojího druhu:
- `LIB` – hotové písně s textem a akordy přímo v kódu. **Jen volná díla** (lidové písně, koledy); akordy jsou základní harmonizace.
- `CAT` – katalog jen s názvy a autory. Texty chráněných písní do repa ani do žádné databáze nepřidávej a nestahuj je hromadně z webů (repo je veřejné, weby to zakazují) – uživatel si je doplňuje sám.

Import (pořadí podle přesnosti):
1. **Zkopírovaná stránka** (`htmlToSong`) – ze schránky se čte HTML, ne prostý text. Weby vkládají akordy jako prvky nulové šířky nad řádek (akordy.kytary.cz `.scs-chord`, kytaristka.cz `span.chord`), takže v prostém textu splývají se slovy; z HTML se převezmou přesně. Funguje i na celou zkopírovanou stránku (vybere se blok s akordy).
   Totéž dělá **tlačítko do záložek** (`bmHref`, Nastavení → Import z webu): na stránce s písní otevře zpěvník v novém okně (`#import`), pošle mu kód stránky přes `postMessage` a `importPage` píseň uloží – píseň z katalogu doplní jen při shodě názvu i autora, existující text nepřepisuje. Zprávy se berou jen od okna, které zpěvník otevřelo. Skript v záložce je záměrně hloupý (jen pošle stránku), veškerý převod je v aplikaci, takže se při úpravách nemusí přeinstalovávat.
2. **Z fotky** (`readPhoto`, Tesseract.js z CDN, čte se v prohlížeči) – obraz se rozdělí na vrstvu akordů (barevné písmo) a textu; text čte český model, vyříznuté akordy anglický (křížky, lomítka); akord se vloží před znak, nad kterým začíná. Bez barevného odlišení se hledají řádky složené jen z akordů.
3. Ručně – akordy v hranatých závorkách (`[Ami]`), nebo na řádku nad textem; obojí zvládá `parseSong`.

Když import (kterýkoli z prvních dvou i tlačítko do záložek) najde zmínku o kapodastru – „Capo 2“, „kapodastr na 3. pražci“, „Kapo: III“, i mimo blok písně v liště stránky – `capoOf` vrátí pražec a do poznámky písně se doplní řádek „Kapodastr: N. pražec“ (`withCapo`; poznámka, která kapodastr už zmiňuje, se nemění).

Odkazy „Najít na webu“ (akordy.kytary.cz, pisnicky-akordy.cz, kytaristka.cz) jsou až pod písní; weby nemají veřejné API ani CORS.

**Posun podle poslechu** (ikona mikrofonu u písně, objekt `FOL`): mikrofon → spektrum (Web Audio `AnalyserNode`, vše v zařízení, nic se neodesílá) → síla dvanácti tónů (`chromaOf`) → porovnání s akordem, který je na řadě, a třemi dalšími (`folTick`); když zní další, posune se ukazatel a text. Posun tóniny (kapodastr) a ladění se odhadují samy. `followPlan` staví posloupnost akordů z textu: sloky bez akordů přebírají akordy z předchozí sloky stejného druhu, samotné „R:“ znamená celý refrén, řádky bez akordů jdou naučeným tempem, v tichu se čeká. Klepnutí na řádek ukazatel přesune. `folProcess(db, sr, rms, dt)` jde volat i bez mikrofonu s umělým spektrem (`followStart(id, true)`) – tak se to testuje.

**Ladička** (`#ladicka`, ikona ladičky na hlavní stránce Zpěvníku, u písně v nabídce ⋯ → Naladit kytaru; objekt `TUN`): mikrofon → časový průběh (`AnalyserNode`, vše v zařízení) → výška tónu metodou YIN (`pitchOf`) → medián posledních odhadů → nejbližší struna zvoleného ladění (`TUNINGS`, volba v `UI.tun`), nebo struna zamčená klepnutím → odchylka v centech. Na plátně se kreslí „signál“ odchylky (pod/nad, nejnovější nahoře); když vydrží v ±`TOK` ¢ po dobu `THOLD` ms, struna se potvrdí zelenou ikonou. Mikrofon se vypne při odchodu ze stránky i při skrytí okna. `tunProcess(buf, sr, dt)` jde volat bez mikrofonu (`tunerStart(true)`), nebo `tunerStart(stream)` s oscilátorem – tak se to testuje.

Data jsou v `localStorage` (`zpevnik:v1`), synchronizace je volitelná přes účet z Posilovny (`users/{uid}/zpevnik/{koš}`, stejný vzor jako Daily – pole `r`, `u` = čas změny, smazání `{ x: 1 }`). Koše: `cfg` (složky `f:…`) a `s0`–`sf` (písně podle otisku id). Vestavěné písně (`BASE` = `CAT` + `LIB`) mají id `k:autor--nazev`, vlastní `u:…`; záznam uživatele vestavěnou píseň překrývá a `{ x: 1 }` u ní znamená „skrytá“.

Offline režim: `projects/zpevnik-sw.js` (scope `./zpevnik`), ikony a manifest v `projects/zpevnik-icons/`. Při změně seznamu souborů nebo knihoven zvyš `VERSION`.

## Teď (`projects/ted.html`)

Osobní systém pozornosti – smyčka dne: schránka (vyprázdnit hlavu) → ranní plán (nejvýš 3 priority, WOOP „když–pak“, čas startu) → bloky soustředění na jednu věc → pauza → otázky „Teď?“ → večerní uzavření (nedokončené, vysypat hlavu, tři dobré věci, první krok na zítra). Každá část má v aplikaci zdroj a sílu důkazů (`fSci`); nové funkce přidávej jen s ověřeným zdrojem a poctivým hodnocením, nic nepřisuzuj studiím, co netvrdí.

- Data v `localStorage` (`ted:v1`), synchronizace volitelná přes účet z Posilovny (`users/{uid}/ted/{koš}`, stejný vzor jako Daily – pole `r`, `u`, smazání `{ x: 1 }`; stávající pravidla to pokrývají, správce to nečte). Koše: `cfg` (`set` nastavení, `a:<id>` oblasti, `w:RRRR-Www` záměr týdne), `tRRRR-MM` úkoly podle měsíce vzniku (`c`), `sRRRR-MM` bloky (`k: 'anchor'` = kotva), `pRRRR-MM` odpovědi „Teď?“, `dRRRR-MM` dny (`mit`, `woop`, `start`, `plan`, `close`, `good`).
- Běžící blok (`ted:run`, fáze `f` blok / `r` čeká na hodnocení / `b` pauza) a čas další otázky (`ted:ping`) jsou jen v zařízení.
- Učí se z dat: `calib` (medián skutečný čas z bloků / odhad u hotových úkolů → přepočet zbývajícího času), `curve`/`peak` (chronotyp jako výchozí odhad, přebíjejí ho kvalita bloků a energie podle hodiny), `insights` (jen když je dost dat; korelace popisuj jako korelace).
- Rychlý zápis (`parseQuick`): `50m`, `1h30`, `#oblast` (prefix názvu bez diakritiky), `!` = dnes, `!zítra`.
- Oblast s `learn` → po bloku vybavování zpaměti a odkaz na Engram.
- Offline: `projects/ted-sw.js` (scope `./ted`, i klepnutí na oznámení), ikony a manifest v `projects/ted-icons/`. Při změně seznamu souborů zvyš `VERSION`. `?demo` = ukázková data jen v paměti.

## Fokus (`projects/fokus.html`)

Spojení Daily a Teď do jedné „deep focus“ aplikace (vzhled Klid, téměř černá, akcent #7fe0c8 se září). Záložky: Dnes (kruh deep work dne, nejvýš 3 priority, voda – vedle nápisu 7 dutých koleček za posledních 7 dní, `wdot`, nabíhají od posledního stavu `WPREV`, klepnutí = `waterSheet` s úpravou kteréhokoli z těch dní; pod ní Vitamíny – jedno odkliknutí za den (`v: 1`, bez seznamu jednotlivých vitamínů), stejná kolečka, `vitSheet` = zpětné odklikávání dnů, rychlý zápis), Deep (deep session s odpočtem, odkládání rušivých myšlenek, 7 dní), Cíle (Rok / Čtvrtletí / Týden + týdenní úkoly navázané na cíl), Deník (poznámky, uzavření dne), Auto (stav tachometru jedním polem, tankování = zaplacené Kč + cena za litr → litry se dopočítají, výdaje; průměr km týdně/měsíčně/čtvrtletně z posledního roku zápisů bez odhadu dopředu, palivo celkem/letos/měsíc, spotřeba z plné do plné, Kč/km; každý záznam jde opravit). Daily a Teď zůstávají na webu (v sekci Další), na dlaždicích je nahradil Fokus (`vw:pins-fokus` = jednorázová výměna).

- Data v `localStorage` (`fokus:v1`), synchronizace volitelná přes účet z Posilovny (`users/{uid}/fokus/{koš}`, stejný vzor jako Daily – pole `r`, `u`, smazání `{ x: 1 }`). Koše: `cfg` (`set` nastavení, `g:<id>` cíle `{n, h: y|q|w, m, p %, c barva, done}`), `tRRRR-MM` úkoly `{n, g, w: RRRR-Www, day, s, dt, c}`, `sRRRR-MM` sessions `{s, m, pm, n, t, g}`, `dRRRR-MM` dny `{w, wl: [{t: 'hh:mm', m: ml}], v: 1 vitamíny, close}` (Firestore nesnese pole v poli – proto objekty; `fixWaterLog` převádí starší `[[čas, ml]]`), `nRRRR-MM` poznámky `{at, t, k: n|p odložená|c uzavření, ic: odesláno do Poznámek}`. Auto: auta v `cfg` jako `car:<id>` `{n, fuel: d|b|lpg|ev}`, záznamy v `aRRRR` (rok záznamu) `{t: f tankování|o tachometr|c výdaj, car, d, odo, p Kč, ppl Kč/l, l, full, cat, n}`; vybrané auto `fokus:car` jen v zařízení.
- Běžící session (`fokus:run`) je jen v zařízení; během ní drží obrazovku rozsvícenou (Wake Lock) a na konci pípne a zavibruje.
- **Poznámky do iCloudu:** webová aplikace do Poznámek zapsat nesmí, dělá to zkratka uživatele (Zkratky → „Přidat do poznámky“, vstup Text), spouštěná `shortcuts://run-shortcut?name=…&input=text&text=…` po uložení poznámky. Během session se nic neposílá, odložené myšlenky odejdou najednou po skončení. Návod je v Nastavení aplikace.
- Převzetí dat (`migrate`, při prvním spuštění, znovu v Nastavení): z Teď oblasti → roční cíle (`g:m<oblast>`), otevřené úkoly (dnešní `mit` → priority), bloky → sessions; z Daily voda po dnech, poznámky dne a dnešní priority. Auto z Daily (`car:` a koš `car`) převezme `migrateCar` jednorázově zvlášť (`fokus:migCar`). Id s předponou `m`, takže opakování nic nezdvojí.
- Offline: `projects/fokus-sw.js` (scope `./fokus`), ikony a manifest v `projects/fokus-icons/`. Při změně seznamu souborů zvyš `VERSION`. `?demo` = ukázková data jen v paměti.

## ADAS (`projects/adas.html`)

Pracovní kompas pro vývoj jedné asistenční funkce (od ledna 2027): Euro NCAP, homologace, výpočty, postup, zdroje. Vzhled Klid rovnou v základních stylech, akcent `#a9b8f5`. Na první pohled minimum, hloubka až po rozkliknutí. Bloky `<script id>`: `obsah` (dokumenty `DOC`, studie `STU`, funkce `FN`, postup `POSTUP`, termíny `OSA`, slovník `GL`), `vypocty` (čisté funkce, v konzoli `window.adas`), `ui` (obrazovky podle adresy `#/f/<funkce>/<část>`, `#/n/<výpočet>`, `#/p`, `#/z/<část>`).

- **Repo je veřejné: žádné interní informace z práce, žádné logo Škody.** Protokoly Euro NCAP a normy jsou chráněné – jen vlastní shrnutí a čísla s odkazem, texty ani obrázky nekopírovat.
- Každé číslo musí být ověřené v originálu (ne v souhrnu vyhledávače); co ověřit nešlo, je označené „ověř“. Datum ověření je `VER`. Protokoly vycházejí i během roku: při aktualizaci změnit verzi a odkaz v `DOC`, čísla ve `FN`, mřížky `SC`, prahy `PRAH` a kartičky.
- Kontrola po změně výpočtů: součet plně zelených mřížek `SC` = 60 (40 auta a motorky + 20 chodci a cyklisté); Škoda Epiq 2026: 57/65/92/95 → 4 hvězdy, 71/76/92/95 → 5.
- Data jen v zařízení: `localStorage` `adas:v1` (vybraná funkce, poznámky, odškrtnuté kroky podle pořadí v `POSTUP`, mřížka) – nové kroky přidávat na konec fáze. Bez synchronizace, záloha je v Zdrojích.
- Offline: `projects/adas-sw.js` (scope `./adas`), ikony a manifest v `projects/adas-icons/`. Při změně seznamu souborů zvyš `VERSION`.
- Hlavní je společná stránka `FN.podel` „ACC a Front Assist“ (první ve `FO`, otevře se bez výběru): navíc části `pre`/`post` (`{id, n, d, h, src}`), pořadí studií `st` a vlastní hlavička srovnání `vsn`/`vsh`. Skupina `prax` v `DOC` = šetření NHTSA, servisní bulletiny, TNO. Stav šetření VW Atlas (EA24004) při aktualizaci znovu ověřit.
- `predani` (Předání ACC → AEB): kontrola 130 km/h na stojící cíl, potvrzení 0,8 s, 5 m/s², přidávání 3 m/s³ → potřebný dohled 189 m; volant proti brzdě se láme kolem 40 km/h rozdílu. Výchozí hodnoty jsou příklad, nikdy skutečné nastavení vozu.
- Kartičky a testy: `engram-decks/adas01` (hodnocení, homologace, bezpečnost) a `adas02` (ACC a Front Assist), vždy i `-test` (skupina „Asistenční systémy“).

## Rok v aplikacích (`projects/rok.html`)

Roční shrnutí ve stylu stories (klepnutí vpravo/vlevo, šipky). Jen čte: commity z veřejného GitHub API, deck a `index.json` knihovny Engramu z raw.githubusercontent.com, a místní data aplikací v tomhle zařízení – Engram (IndexedDB `engram`, otevírá se bez verze a neexistující databázi nezakládá), Daily (`daily:v1`), Zpěvník (`zpevnik:v1`). Nic neodesílá. Posilovna v něm není (data jsou šifrovaná / ve Firebase). Slide se ukáže jen, když pro něj jsou data. Do 14. ledna ukazuje uplynulý rok.

Vzkaz do dalšího roku: `localStorage` `rok:vzkazy` = `{ rok: { t, at } }`, jen v zařízení; od 1. ledna toho roku je první slide. `?demo` = ukázková data jen v paměti.


## Soukromé AI v Teď

- Klient: `projects/ted.html` (`TED_AI_URL`, `/steps`). AI návrh váhy v Posilovně byl na přání zrušen – nevracet (Worker má pořád cestu `/weight`, nic ji nevolá). Zobrazení hlídá `projects/ai-access.js`. Ostatní účty nesmí vidět tlačítka ani prázdné místo po nich.
- Server: Cloudflare Worker `ted-ai-kroky` na tarifu Workers Free, model Gemma 4. Firebase Spark zajišťuje přihlášení a synchronizaci; Worker do Firestore nezapisuje. Oprávnění vyhodnocuje na serveru podle Firebase tokenu a neveřejného nastavení `TED_AI_ALLOWED_UID`.
- Před odhalením tlačítek pošli prázdný požadavek na `/steps`; jen autorizovaný účet dostane `400` s `error: input`. Tato kontrola nespotřebuje volání modelu. Neukládej žádné tokeny, klíče ani UID do GitHubu.
- Teď posílá až po potvrzení pouze vybraný název a odhad.
- Zdroj Workeru, testy a postup nasazení jsou také v předaném patchi. Při změnách zachovej Free, model otestuj pod povoleným účtem a ověř, že běžný účet žádnou AI nabídku neuvidí.

## Foto 3D (`projects/foto3d.html`)

Z fotky prostorová scéna pro obrazovku i Meta Quest (WebXR `immersive-vr` a `immersive-ar`). Hloubku odhaduje Depth Anything V2 small přes transformers.js (z CDN, WebGPU `fp16`, jinak WASM `q8`) přímo v prohlížeči – fotka se nikam neodesílá. Síť má vrcholy na paprscích kamery (hloubka = převrácená normovaná disparita mezi `Z_NEAR` a `zFar()`), takže z výchozího místa vypadá jako původní fotka. „Oddělit popředí“ zahodí trojúhelníky s rozdílem hloubky nad `TEAR`, za nimi je rozmazané pozadí (v režimu V pokoji skryté). Textura je `ImageBitmap` → `flipY = false` a UV bez otočení. Galerie (fotka + hloubka jako `Uint16Array`) je jen v zařízení, IndexedDB `foto3d`. `window.foto3d.processBlob/show` slouží k testům.

## Vánoční TV přehled (`projects/vanocni-tv-prehled-2026.html`)

Program pohádek a filmů 20.–31. 12. 2026 (pole `rows` = [den, stanice, začátek, konec, název, druh]; chybějící konec se odhadne podle dalšího pořadu stanice a ukazuje se s „≈“). Obrázky jsou záběry z filmů z TMDB (`PHOTO` název → `/cesta.jpg` = záběr, `P/cesta.jpg` = plakát, jinak cesta na upload.wikimedia.org), načítají se až v prohlížeči z `image.tmdb.org` – **do repa se obrázky ani API klíč TMDB nedávají** (repo je veřejné), cesty se dohledávají jednorázově mimo stránku. Když fotka chybí nebo se nenačte, ukáže se kreslený SVG plakát (`ART` název → paleta + motivy, `M` = motivy, `KIND_ART` záloha podle druhu). V patičce musí zůstat uvedení TMDB. Nový pořad = řádek v `rows`, záznam v `ART` a pokud jde, i v `PHOTO`. Můj výběr a zvolené zobrazení jsou jen v zařízení (`localStorage` `tvprehled:v1`), export do kalendáře je .ics s připomínkou. `?cas=2026-12-24T20:50` simuluje aktuální čas (Právě běží, Dnes večer, proběhlé dny).

## Vánoční hra (`projects/vanoce.html`)

Instalovatelná hra za heslem (stezka se šesti úkoly), v decku v tématu Hry. Veškerý obsah (texty, vzkazy) je v `BOX` zašifrovaný heslem (PBKDF2-SHA256 600 000 kol, sůl `SALT` → AES-GCM, prvních 12 B je iv) – **heslo ani obsah v čitelné podobě nepiš do repa, commitů ani sem**. Úprava obsahu: odemknout stránku v prohlížeči, změnit `vanoce.C`, `await vanoce.enc(vanoce.C)` a výsledek vložit do `BOX` (heslo i sůl zůstávají, odemčená zařízení fungují dál). Odemčené zařízení drží klíč v `localStorage` `vanoce:k`, postup `vanoce:v1`. `?nahled` nic neukládá; tečka vpravo dole = režim úprav (přeskakování kroků).
Tablet: větší prvky od 700 px, na šířku od 950 px dva sloupce. Offline: `projects/vanoce-sw.js` (scope `./vanoce`), ikony a manifest v `projects/vanoce-icons/`; při změně seznamu souborů zvyš `VERSION`.

## Dřevěná sláva (`projects/drevena-slava.html`)

Původní loutkové RPG v duchu prohlížečových her z roku 2016 (v decku v tématu Hry). Vlastní svět, jména, kresby i texty – **nic nepřebírat z existujících her** (postavy, názvy, grafiku, hudbu). Soubor má bloky `<script id>`: `core` (pravidla a vyvážení bez vykreslování), `art` (SVG loutky `puppet`, příšery `MON`, předměty), `scenes` (kulisy `SCENE`, domy `BLD`), `text` (výpravy `QST`, přezdívky, Šuškanda), `ui` (stav `S`, obrazovky `V`, akce `ACT`, souboj `fight`).

- Data jen v zařízení: `localStorage` `slava:v1`. Ostatní hráči jsou vymyšlení a počítají se z čísla (`bots`), nic se neodesílá. `?demo` = rozehraná loutka jen v paměti.
- Tempo `S.fast`: svižné (minuta svíčky = 4 s, svíčka dorůstá o dílek za minutu), jinak „Jako tenkrát“ (skutečné minuty, svíčka jednou denně). Všechny časy přes `unit()`; `ACT.tempo` přepočítá i běžící odpočty.
- Vyvážení: `need`, `gpm`, `statCost`, křivky soupeřů `ref*` a `ease` (soupeři zpočátku slabší). Po změně pustit blok `core` se simulací hraní mimo prohlížeč (Node tu není, jde `jsc` z JavaScriptCore) – cílem je kolem 90 % vyhraných výprav a poslední patro (Ruka, úroveň 42) zhruba po třech až čtyřech týdnech v pomalém tempu.
- Nadpisy jsou písmem Bevan; nové písmo musí mít celou češtinu (Caprasimo nemá ř, ě, č).

## Průser na Žižkově (`projects/pruser-na-zizkove.html`)

Sprostá klikací adventura (18+, v decku v tématu Hry) v duchu českých adventur z konce devadesátek: kapitán Škvára hledá v roce 1997 trpaslíka s disketou. Příběh, jména, kresby i hudba jsou vlastní – **z Poldy ani jiných her nic nepřebírat**, postavy jsou vymyšlené (žádní skuteční lidé). Vulgarity jsou záměr. Bloky `<script id>`: `art` (postavy `CH`, rekvizity `PR`, prostředí `BG`, předměty `IT`), `audio` (zvuky `SFX` a hudba `MUS`, vše syntéza), `engine` (scéna, chůze, řeč, inventář), `story` (místa `SCN`, `KOMBO`, souboj `URAZKY`, konce `KONCE`, nápověda `RADY`), `cheb` a `boleslav` (výlety, viz níže). Hra se spouští až posledním skriptem za všemi bloky.

- Skripty jsou `async`: `say(kdo, text)`, `me`, `rec`, `talk` (rozhovor s volbami), `give`/`take`, `walk`, `go`. Příznaky v `S.f`; předmět odeber a příznak nastav najednou před prvním `await`, jinak by zavření stránky uprostřed scény hru zaseklo.
- Místo má souřadnice 720 na výšku a šířku `W`; širší místo se posouvá za hrdinou. Pravý horní a levý horní roh zakrývají tlačítka – nic klikacího tam nedávat.
- **Nabídka v rozhovoru** (`ask`) zabere nejvýš `DLGMAX` výšky (nebo spodní panel, když je větší), od šířky 540 px má dva sloupce. Otázky v `talk` se samy řadí: nové podmíněné, nové ostatní, probrané; co se nevejde, je pod „Jiný otázky“. Na pořadí v kódu proto nespoléhat. Volba s id `x` = odchod, je vždy vidět. Odsazení od výřezu displeje má `#app`, do `#panel` a `#dlg` ho nepřidávat. Zkoušet i 740×330, 667×300 a 375×560.
- Nový krok hádanky = i řádek v `RADY` (první splněná podmínka vyhrává) a případně v `goal`. Kurvometr počítá slova podle `SPROST`.
- **Zažít Chebství** (blok `cheb`): nepovinný výlet zájezdem ze zastávky vedle herny do Chebu – místa `cna` (náměstí), `cmu` (Valdštejnova ložnice v muzeu), `chr` (hrad), příznaky `c…`, vlastní rady `RADYCH` a řádek `chgoal`. Kdo výlet vynechá, dohraje hru jako dřív. Odměny: diplom (víc nervů v souboji s Bůčkem) a zlatý starovar (čtvrtý konec).
- **Kšeft v Boleslavi** (blok `boleslav`): druhý nepovinný výlet. Škvára si dá šlofíka ve Favoritovi (`fa` na ulici), odtahovka ho i s autem odveze do Mladé Boleslavi a bazarník mu prodává jeho vlastní auto. Místa `mba` (autobazar), `mbv` (vrátnice), `mbh` (hala), příznaky `m…`, rady `RADYM`, řádek `mbgoal`. Tři důkazy (`dodak`, `tachac`, `stitky`) → smlouvání `licit` (`KECY` = [kec bazarníka, správná odpověď], `TRAPKY` = špatné odpovědi) → Favorit zpátky (`mfa`), pátý konec; plný zápisník → `techni` (nerv navíc v souboji). Fabrika je kulisa: **žádné skutečné logo Škody**, zloději a šmelináři jen vymyšlení, pamětní deska náletu 9. 5. 1945 je bez vtipu.
- **Další výlet** = `VYLET[scéna] = { k, cil, rady }` (cíl a rady podle místa) a `SADY[k] = { l: klíče povídaček, f: příznak první návštěvy, n: nadpis, j: čeho jsou procenta, sk: skupiny }` pro zápisník.
- Povídačky `POV` = `[název, kdo ji ví, druh f fakt / p pověst / k kec, poznámka, zdroj]`, sbírají se `povi(id)` do `S.pov`, zápisník je v horní liště. **Poznámka musí odpovídat zdroji**; nová povídačka = i místo, kde ji hráč získá, a „kdo ji ví“ musí obsahovat slovo, podle kterého ji `zapisnik` zařadí do skupiny (`sk` v `SADY`). Historické postavy vystupují jen jako duchové, žijící lidi do hry nedávat; pogrom roku 1350 (Ulička Zavražděných) je záměrně bez vtipu a mimo zápisník.
- **Dabing** (blok `engine`: `vyslov`, `otisk`, `nahravka`, `mluv`, `say`): předtočené repliky v `projects/pruser-hlasy/<kdo>-<otisk>.m4a`; název je otisk čteného textu, takže **po každé změně nebo přidání repliky spusť `natoc.py`** (dotočí chybějící, smaže nepoužité, návod v hlavičce souboru). Jinak tu větu přečte řeč ze zařízení (`DAB`), a když ani ta nejde, postava mumlá (`mumla`). `repliky.py` vytahuje repliky z kódu – větu piš jako obyčejný řetězec v `me`/`say`/`rec`/`talk`, ne skládanou přes `${}` nebo `+` (skládané vypíše). `vyslov` dělá z bubliny text ke čtení (vynechá `*zvuky*`, KŘIK převede na malá, cizí slova ve `VYSL` – jen přímo v tom poli, později přidaná by `repliky.py` neviděl).
  Nová postava = řádek v `HLAS`, `DAB` a v `POST` v `natoc.py` (výška, barva, tempo, efekt); kdo mluví mimo obraz, dostane `h: '<id>'`. Hlasy: Jirka (CC0) a Kasandra (CC BY 4.0, Ondřej Šimek) – **uvedení autora v nabídce hry musí zůstat**. Modely ani Piper do repa nedávat. Vestavěný prohlížeč v aplikaci Claude neumí řeč ze zařízení, tu zkoušet v Safari nebo ve WKWebView.
- Data jen v zařízení: `localStorage` `pruser:v1` (postup), `pruser:set` (zvuk, hudba, hlasy). Test: `window.pruser`, `pruser.HRA.fast = true` přeskočí řeč i chůzi, `HRA.ask` odpovídá za hráče – po změně hádanek projít hru takhle celou.

## Plástev (`projects/plastev.html`)

Kopací a stavební RPG ve 3D (v decku v tématu Hry): těžba, stavění, výroba, noc a jeskyně jako v sandboxových hrách, k tomu povolání, úrovně, talenty, úkoly, vesnice Medov, čtyři podzemí s bossy a kořist. Vlastní svět, jména, postavy, kresby, hudba i texty – **z Minecraftu ani jiných her nic nepřebírat** (jména tvorů, vzhled, textury, zvuky). Poznávací znak je šestiboká mřížka a včelí/voskový svět. Bez knihoven, čisté WebGL2.

Bloky `<script id>`: `svet` (mřížka, generátor, stavby, světlo, povrchy, srážky), `kresba` (malované textury `T_`, shadery, postavy `MODEL`/`human`), `obsah` (předměty `IT`, recepty `REC`, povolání `CLS`, talenty `TAL`, tvorové `MOB`, lidé `NPC`, úkoly `QST`), `zvuk` (`SFX`, `MUZ`, vše syntéza), `hra` (stav `S`, hráč `P`, souboje, podzemí, ukládání), `ui` (ukazatele `HUD`, okna `UI`, mapa, vstupy, nabídka).

- Buňka `[q, y, r]` = osové souřadnice, střed `x = q + r/2`, `z = r·√3/2`; převod `cellAt`, `cx`, `cz`. Bloky mění jen `setBlock` (přepočítá světlo, zapíše do `S.ed`).
- Nový blok = `def(id, …)` + malba v `T_`; **id bloků ani klíče předmětů neměnit**, jsou v uložených hrách. Úprava generátoru změní krajinu i v rozehraných světech (ukládají se jen zásahy hráče).
- Nový tvor = `MOB` + `MODEL` + jméno ve 4. pádě v `GMOB`; nový úkol = řádek v `QST` (cíle kill, mine, craft, have, boss, find, open, harvest).
- Postup jen v zařízení: IndexedDB `plastev`, `hry` → `h0`–`h2`; nastavení `localStorage` `plastev:set`. `?demo` = rozehraná postava jen v paměti, `?dotyk` = dotykové ovládání na počítači.
- Test: `window.plastev`, `plastev.tick(dt)` posouvá hru bez čekání, `plastev.UI.nolock = true` vypne zamykání myši.
