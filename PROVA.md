# Versione normale e versione di prova

| | Indirizzo | Dati |
|---|---|---|
| **Normale** (quella del negozio) | https://manfredinigio01-bit.github.io/cucina-magiostra/ | quelli veri, sincronizzati con l'archivio online |
| **Prova** | https://manfredinigio01-bit.github.io/cucina-magiostra/prova/ | separati (banca dati `prova_cucina-magiostra` nel browser); GitHub si **legge** ma non si **scrive** mai (né il ricettario né le etichette), niente file nella cartella Drive |

La prova si riconosce dalla fascia gialla "VERSIONE DI PROVA" e dal titolo "PROVA –". Non si installa come app.

## Come si fa una modifica

1. `node strumenti/versioni.mjs nuova-prova` — solo se `prova/` non esiste o va riallineata alla versione normale.
2. Modificare i file **in `prova/`**, mai nella cartella principale.
3. `node strumenti/versioni.mjs alza 0.8.0 "cosa cambia"` — alza la versione nei 3 punti (app.js, version.json, sw.js).
4. `APP_DIR=prova npm test` e pubblicare (commit + push): la prova è online in un paio di minuti.
5. Provare all'indirizzo di prova, anche con le ricette vere (in prova password e chiave GitHub vanno inserite una volta: la banca dati è separata).
6. Salvare la versione in uso nella cartella Drive `software` (regola delle versioni, `00-LEGGIMI-PRIMA.pdf`).
7. `node strumenti/versioni.mjs promuovi`, poi `npm test`, commit e push: arriva a tutte le postazioni ("Aggiorna ora").

Se GitHub mostra una **X rossa** sul controllo "Test cucina", non promuovere.

**Dal 15/12/2026 (Cucina 1.6.0, Preventivi 0.3.0):** la prova si apre con l'accesso della versione vera dello stesso computer (letto in sola lettura: chiave cifrata ed eventuale "Ricorda questo computer"). Niente chiave GitHub da reinserire: se la versione vera è ricordata la prova si apre da sola, altrimenti chiede la stessa password. In prova GitHub resta in sola lettura. Richiesta di Giovanni: prima doveva reinserire chiave e password a ogni prova.
