# App Cucina La Magiostra – note per le modifiche

PWA (HTML/CSS/JS vanilla) per ricettario, food cost, prezzi d'acquisto, archivio piatti e allergeni. Utente: Giovanni. Interfaccia in italiano. GitHub Pages da `main`, root: https://manfredinigio01-bit.github.io/cucina-magiostra/
Storico completo di versioni, verifiche e dettagli: `STORIA.md` (aprirlo solo se serve capire perché una cosa è fatta così; cercarci dentro con `grep -n`).

## File da NON aprire
- `lib/exceljs.min.js` e `prova/lib/exceljs.min.js` (948 KB ciascuno, circa 250.000 token): mai leggerli né farci passare una ricerca.
- `icons/`, `prova/icons/` (immagini), `package-lock.json`.
- `prova/` è una copia dell'app: si modifica e si cerca SOLO lì. Ricerche sempre così: `grep -rn --exclude-dir={lib,icons,node_modules,.git} PAROLA prova/`
- Di un file grande leggere solo il tratto che serve (prima `grep -n`, poi quelle righe).

## Struttura
- Script classici con variabili globali condivise, ognuno con `'use strict'`. Ordine di caricamento in `index.html` (**l'ordine conta**: una funzione è disponibile al caricamento solo per i file successivi): `base` (PROVA, costanti, utilità, cifratura, IndexedDB), `dati` (stato, sanitize, merge, accesso, `AL_KEYS`), `foodcost` (calc, baseCost), `github`, `blocco-e-primo-avvio`, `schermata-quadro`, `schermata-ricette`, `schermata-ingredienti-archivio-impostazioni`, `cartella-drive`, `excel`, `fatture`, `etichette`, `allergeni`, `stampa`, `azioni-e-avvio`. File nuovi: in `index.html` e nella lista `FILES` di `sw.js`.
- CSP `script-src 'self'`: niente script inline, niente onclick, solo `data-act` con delega eventi. `connect-src 'self' https://api.github.com`. Nessun CDN. Tutto il testo nell'HTML passa da `esc()`.
- L'app Preventivi tiene una COPIA di `orarioFissi`, `baseCost`, `calc` di `js/foodcost.js`: se il calcolo cambia, va ricopiata lì.

## Pubblicare (sempre passando dalla PROVA, vedi `PROVA.md`)
1. Modificare SOLO i file in `prova/` (https://manfredinigio01-bit.github.io/cucina-magiostra/prova/). Se non è allineata: `node strumenti/versioni.mjs nuova-prova`.
2. `node strumenti/versioni.mjs alza X.Y.Z "nota"` (alza `APP_VERSION`, `version.json`, `CACHE` in `sw.js`).
3. `APP_DIR=prova npm test`, commit e push; Giovanni prova.
4. Approvato: salvare la versione in uso nel Drive `software` (1-IN-USO → 2-PRECEDENTE → storico), `node strumenti/versioni.mjs promuovi`, `npm test`, commit e push.
- In prova: IndexedDB `prova_cucina-magiostra`, chiavi `prova_cuc_*` (`PFX`), `gh()` blocca ogni richiesta non GET (finta risposta + avviso), niente cartella Drive, fascia `#provabar`, niente manifest. `sw.js` unico: con scope `/prova/` cache `prova-cucina-vN`.

## Test
- `npm test` (Node 22 + Playwright; in locale `CHROME_PATH=/percorso/chrome npm test`). Gira su GitHub a ogni push: X rossa = non pubblicare.
- Solo dati INVENTATI in `tests/fixtures/ricettario-prova.json`: repository pubblico, mai ricette o prezzi veri.
- `tests/fixtures/impronta-foodcost.json` = risultato di `calc()` per le ricette di prova. Modifica VOLUTA al food cost: `AGGIORNA_IMPRONTA=1 npm test` e spiegarlo nel commit.
- Modifica importante, dati veri prima e dopo: `node tests/confronto-dati-veri.mjs <ricettario.json> tests/locale/prima.json` e `node tests/confronto-schermate.mjs <ricettario.json> tests/locale/schermate.json` (cartella fuori da git; `APP_DIR=prova` per la prova).

## Dati
- Repo PRIVATO `manfredinigio01-bit/magiostra-cucina-dati`, file `ricettario.json` (parametri, ingredienti con storico, packaging, ricette, archivio piatti, stagionalità, mappaFatture, fornitori, importati). Lo legge anche l'app Preventivi (solo lettura).
- Le date (`updatedAt`) passano da `dataMod()`, MAI da `nn(x,0)`: il suo limite di 1e9 le schiacciava tutte (corretto nella 1.7.4). `ghReadJSON` usa l'ETag (304 = non cambiato). Ricetta aperta: `EDIT_BASE` + `unisciModifica()`.
- `sanitize()` su tutto ciò che si carica: ogni campo nuovo va aggiunto lì. Unione per `updatedAt` (monotono, `touch()`); a parità vince l'archivio online. Eliminazioni = `deleted:true`.
- Claude può modificare `ricettario.json` direttamente (es. prezzi da fatture PDF): alzare `updatedAt` degli elementi toccati.
- Sicurezza: password all'apertura, token e copia locale cifrati AES-GCM 256 (PBKDF2-SHA256 600.000), blocco dopo 30 minuti, ritardo crescente dopo 3 password sbagliate. Rifiuta archivi pubblici. "Ricorda questo computer per 30 giorni": da NON attivare sui PC del negozio.

## Food cost
- `calc()` replica le formule dell'Excel v10 (Gastronomia_ricettario_foodcost_v10), differenze 0. L'export (`buildXlsx`, ExcelJS in `lib/`) riscrive la stessa struttura con formule. Per verificare con LibreOffice togliere prima i risultati salvati (openpyxl), altrimenti mostra i valori in cache.
- `ricetta.vendita` 'kg' | 'pezzo': con 'kg' solo €/kg ed €/etto, niente prezzo a confezione. Righe base: `ric` (id di un'altra ricetta) al posto di `ing`, protezione dai cicli; `baseCost()` dà costo nullo se la base ha prezzi mancanti o cicli.
- Margine al banco (`calc(r).banco`): margine = prezzo al banco senza IVA − costo pieno. Prezzo ipotetico = costo pieno × (1 + `ricaricoDef` 70%) × (1 + IVA), solo come confronto: il prezzo al banco lo decide Giovanni. Pezzatura predefinita 300 g da controllare per i prodotti a €/pz.

## Fatture
- File letti in locale: FatturaPA .xml/.p7m/.zip (netto = PrezzoTotale/Quantita; TD04/TD05 ignorate; farine solo Mulino Sobrino), PROPOSTE della GASTRONOMIA .docx, .xlsx descrizione/prezzo. PDF e foto li elabora Claude in chat.
- `S.fornitori` con regola 'cucina' | 'negozio' | 'misto' (Granchef/Woerndle e Mulino Sobrino = cucina). Riga `dest` '?' = da decidere: l'app non applica finché Giovanni non sceglie. Negozio → `mappaFatture` con `negozio:true`.
- Per ingrediente vale una sola riga (la più recente, poi formato più grande), mai una fattura più vecchia dell'ultimo prezzo; `fornitoreFisso` blocca i prezzi degli altri fornitori.
- Unità a peso/volume (KG, KGM, CHILOGRAMM, LT) con ingrediente in kg/l: formato sempre 1 (errore corretto nella 1.7.2). `voceKey()` toglie il numero di lotto dalla descrizione.

## Etichette e allergeni
- Regola concordata: ogni informazione ha un solo padrone. L'app Etichette comanda su nome, prezzo, peso, conservazione, diciture; la Cucina su dosi, costi e (solo etichette automatiche) testo ingredienti. Le Etichette NON accedono al ricettario: il collegamento etichetta↔ricetta si fa solo dalla Cucina.
- `ricetta.etichetta` = id prodotto in `etichette-magiostra-dati/archivio.json`, scrittura con merge su sha. `etiTesto(r)`: ingredienti in ordine di peso; base → "nome (suoi ingredienti)"; composto → "nome (composizione)"; surgelato → "nome*".
- Etichette automatiche (`fonte:'cucina'` + `ricetta`): `etiAuto()` riscrive i testi cambiati in un solo commit, solo per scelta esplicita di Giovanni ("Rendi automatica…"). Un prodotto collegato a più ricette non può essere automatico. Scrive `ingAt` e `updatedBy` 'App Cucina (automatico)': le modifiche con quel nome sono escluse dalla card "Modifiche nelle Etichette", non cambiarlo. In prova non scrive.
- Allergeni: `allergeniK` (14 chiavi, le stesse dell'app Etichette) + `allergeniOk` (conferma) + `allergeniNo` (proposti e non spuntati: non si avvisa più). `allerAuto(r)` PROPONE, non decide. `parametri.allergeniLab` = allergeni presenti in laboratorio (nota tracce). Li legge anche l'app Preventivi.

## Stampa e grafica
- Schede ricetta in `stampa.js` (`schedaRicetta`), stile del foglio "Amaretti secchi vegani" scelto da Giovanni; stili in `@media print` sotto `.scheda`.
- Grafica (16/12): solo CSS in fondo a `stile.css` (blocco "NUOVA GRAFICA"), tutto dentro `@media screen`: stampa e PDF non cambiano. Colore Cucina terracotta #9a4a2a.
