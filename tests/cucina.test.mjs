// Test automatici dell'app Cucina. Si lanciano con:  npm test
// Food cost verificato con conti fatti a mano, fatture elettroniche, Excel, sicurezza e dati.
// Usano SOLO un ricettario inventato (tests/fixtures): mai prezzi o ricette vere in questo repository pubblico.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { avviaServer, avviaBrowser, apriApp, leggiJSON, RADICE } from './aiuto.mjs';

let server, browser, app, dati;
const vicino = (a, b, msg) => assert.ok(a != null && Math.abs(a - b) < 1e-9, `${msg}: ${a} invece di ${b}`);

before(async () => {
  server = await avviaServer();
  browser = await avviaBrowser();
  dati = await leggiJSON('tests/fixtures/ricettario-prova.json');
  app = await apriApp(browser, server.url);
  await app.pagina.evaluate((d) => { S = sanitize(d); reindex(); }, dati);
});
after(async () => { await browser?.close(); await server?.chiudi(); });

const calcola = (id, opt) => app.pagina.evaluate(([id, opt]) => {
  const c = calc(getR(id), opt || {});
  return { stato: c.stato, ckg: c.ckg, tot: c.tot, fin: c.fin, cIng: c.cIng, man: c.man, en: c.en, aff: c.aff,
    pkg: c.pkg, conf: c.conf, pconf: c.pconf, banco: c.banco };
}, [id, opt]);

test('l\'app si apre e chiede la password al primo avvio', async () => {
  assert.match(await app.pagina.innerText('body'), /Primo avvio su questo computer/);
});

test('food cost ricetta base: valori calcolati a mano', async () => {
  // 0,5 kg farina a 1,20 €/kg + 0,1 kg olio a 8 €/kg = 1,40 € per dose; lotto 10 dosi, calo 10%
  // lavoro 60 min a 18 €/h = 18 €; energia 30 min a 5 €/h = 2,50 €
  // affitto e fissi: (400+230) € / (4×5×6 h) = 5,25 €/h × 1,5 h × 50% = 3,9375 €
  // totale 14 + 18 + 2,5 + 3,9375 = 38,4375 € su 5,4 kg finali = 7,1180555… €/kg
  const c = await calcola('r-base');
  assert.equal(c.stato, 'OK');
  vicino(c.cIng, 14, 'ingredienti');
  vicino(c.man, 18, 'lavoro');
  vicino(c.en, 2.5, 'energia');
  vicino(c.aff, 3.9375, 'affitto e fissi');
  vicino(c.tot, 38.4375, 'costo totale');
  vicino(c.fin, 5.4, 'kg finali');
  vicino(c.ckg, 38.4375 / 5.4, 'costo pieno €/kg');
  vicino(c.pkg, (38.4375 / 5.4) * 1.7 * 1.1, 'prezzo al kg con ricarico 70% e IVA 10%');
});

test('margine reale al banco (prezzo in €/etto)', async () => {
  const c = await calcola('r-base');
  const ckg = 38.4375 / 5.4, netto = 18 / 1.1;
  assert.equal(c.banco.u, 'kg');
  vicino(c.banco.netto, netto, 'prezzo al kg senza IVA');
  vicino(c.banco.marg, netto - ckg, 'margine al kg');
  vicino(c.banco.margPct, (netto - ckg) / netto, 'margine %');
  vicino(c.banco.ipo, ckg * 1.7 * 1.1, 'prezzo ipotetico');
});

test('vendita a pezzo: confezione 300 g + vaschetta', async () => {
  const c = await calcola('r-pezzo');
  const ckg = 38.4375 / 5.4, conf = ckg * 0.3 + 10 / 100;
  vicino(c.conf, conf, 'costo del pezzo');
  vicino(c.pconf, conf * 1.7 * 1.1, 'prezzo del pezzo');
  assert.equal(c.banco.u, 'pz');
  vicino(c.banco.marg, 3.5 / 1.1 - conf, 'margine a pezzo');
});

test('ricetta che usa una base + ingrediente a pezzi (uova)', async () => {
  // base 0,2 kg × 7,118… €/kg + 2 uova × 0,50 € = 2,4236… per dose; peso 0,2 + 2×0,06 = 0,32 kg
  // 5 dosi → 1,6 kg; lavoro 30 min = 9 €; affitto 0,5 h × 5,25 × 50% = 1,3125 €
  const c = await calcola('r-composta');
  const costoDose = 0.2 * (38.4375 / 5.4) + 1;
  vicino(c.tot, costoDose * 5 + 9 + 1.3125, 'costo totale');
  vicino(c.ckg, (costoDose * 5 + 9 + 1.3125) / 1.6, 'costo pieno €/kg');
  assert.equal(c.stato, 'OK');
});

test('simulazione: dosi e kg voluti cambiano il food cost senza salvare', async () => {
  const doppio = await calcola('r-base', { dosi: 20 });
  vicino(doppio.cIng, 28, 'ingredienti per 20 dosi');
  const kg = await calcola('r-base', { kgVoluti: 10.8 });
  vicino(kg.fin, 10.8, 'kg finali voluti');
  const ancora = await calcola('r-base');
  vicino(ancora.fin, 5.4, 'la ricetta salvata non deve cambiare');
});

test('stati della ricetta: vuota, prezzi mancanti, tempi mancanti', async () => {
  assert.equal((await calcola('r-vuota')).stato, 'Ricetta da inserire');
  assert.equal((await calcola('r-mancaprezzo')).stato, 'Prezzi mancanti');
  assert.equal((await calcola('r-senzatempi')).stato, 'Tempi mancanti');
});

test('una base con prezzi mancanti NON rende "OK" la ricetta che la usa', async () => {
  const r = await app.pagina.evaluate(() => {
    const x = JSON.parse(JSON.stringify(getR('r-composta')));
    x.id = 'r-prova-base-incompleta'; x.righe[0] = { ric: 'r-mancaprezzo', nome: 'Base: Con prezzo mancante', dose: 0.2 };
    S.ricette.push(x);
    const c = calc(x); S.ricette.pop();
    return c.stato;
  });
  assert.equal(r, 'Prezzi mancanti');
});

test('ricette che si contengono a vicenda: nessun blocco e nessun "OK"', async () => {
  assert.equal((await calcola('r-cicloA')).stato, 'Prezzi mancanti');
  assert.equal((await calcola('r-cicloB')).stato, 'Prezzi mancanti');
});

test('fattura elettronica: prezzo netto = totale / quantità, note di credito ignorate', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<p:FatturaElettronica xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2" versione="FPR12">
<FatturaElettronicaHeader><CedentePrestatore><DatiAnagrafici><Anagrafica><Denominazione>Fornitore di Prova srl</Denominazione></Anagrafica></DatiAnagrafici></CedentePrestatore></FatturaElettronicaHeader>
<FatturaElettronicaBody><DatiGenerali><DatiGeneraliDocumento><TipoDocumento>TD01</TipoDocumento><Data>2026-11-20</Data><Numero>12</Numero></DatiGeneraliDocumento></DatiGenerali>
<DatiBeniServizi>
<DettaglioLinee><Descrizione>FARINA TIPO 1 KG 25</Descrizione><Quantita>2.00</Quantita><UnitaMisura>PZ</UnitaMisura><PrezzoUnitario>20.00</PrezzoUnitario><PrezzoTotale>36.00</PrezzoTotale><AliquotaIVA>4.00</AliquotaIVA></DettaglioLinee>
<DettaglioLinee><Descrizione>Trasporto</Descrizione><Quantita>1</Quantita><PrezzoUnitario>0</PrezzoUnitario><PrezzoTotale>0.00</PrezzoTotale><AliquotaIVA>22.00</AliquotaIVA></DettaglioLinee>
</DatiBeniServizi></FatturaElettronicaBody>
<FatturaElettronicaBody><DatiGenerali><DatiGeneraliDocumento><TipoDocumento>TD04</TipoDocumento><Data>2026-11-21</Data><Numero>13</Numero></DatiGeneraliDocumento></DatiGenerali>
<DatiBeniServizi><DettaglioLinee><Descrizione>RESO FARINA</Descrizione><Quantita>1</Quantita><PrezzoUnitario>5</PrezzoUnitario><PrezzoTotale>5.00</PrezzoTotale><AliquotaIVA>4.00</AliquotaIVA></DettaglioLinee></DatiBeniServizi></FatturaElettronicaBody>
</p:FatturaElettronica>`;
  const r = await app.pagina.evaluate((xml) => {
    IMP = { righe: [], proposte: [], note: [] };
    parseInvoice(new TextEncoder().encode(xml), 'prova.xml');
    const out = { righe: IMP.righe.map((x) => ({ voce: x.voce, netto: x.netto, fornitore: x.fornitore, iva: x.iva })), note: IMP.note.length };
    IMP = null; return out;
  }, xml);
  assert.equal(r.righe.length, 1, 'solo la riga della farina (trasporto a 0 € e nota di credito esclusi)');
  assert.equal(r.righe[0].netto, 18, 'prezzo netto con lo sconto: 36 / 2');
  assert.equal(r.righe[0].fornitore, 'Fornitore di Prova srl');
  assert.equal(r.note, 1, 'la nota di credito va segnalata');
});

test('file che non è una fattura: errore chiaro, nessun dato inserito', async () => {
  const r = await app.pagina.evaluate(() => {
    IMP = { righe: [], proposte: [], note: [] }; let msg = '';
    try { parseInvoice(new TextEncoder().encode('<?xml version="1.0"?><altro/>'), 'x.xml'); } catch (e) { msg = e.message; }
    const n = IMP.righe.length; IMP = null; return { msg, n };
  });
  assert.match(r.msg, /non è una fattura/);
  assert.equal(r.n, 0);
});

test('Excel: si genera con formule e tutti i fogli', async () => {
  const r = await app.pagina.evaluate(async () => {
    const buf = await buildXlsx();
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    let formule = 0; const fogli = [];
    wb.eachSheet((ws) => { fogli.push(ws.name); ws.eachRow((row) => row.eachCell((c) => { if (c.formula || c.sharedFormula) formule++; })); });
    return { fogli, formule, byte: buf.byteLength };
  });
  for (const f of ['Prodotti', 'Ingredienti', 'Packaging', 'Parametri', 'Archivio piatti', 'Stagionalità'])
    assert.ok(r.fogli.includes(f), `manca il foglio ${f}`);
  assert.ok(r.formule > 50, `poche formule: ${r.formule}`);
});

test('cifratura: i dati si aprono solo con la password giusta', async () => {
  const r = await app.pagina.evaluate(async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const k = await deriveKey('password-di-prova', salt, 1000);
    const scatola = await seal(k, { segreto: 'ricetta segreta', token: 'github_pat_prova' });
    const testo = JSON.stringify(scatola);
    const giusta = await unseal(await deriveKey('password-di-prova', salt, 1000), scatola);
    let sbagliata = 'aperta';
    try { await unseal(await deriveKey('altra', salt, 1000), scatola); } catch { sbagliata = 'rifiutata'; }
    return { inChiaro: testo.includes('ricetta segreta') || testo.includes('github_pat'), giusta: giusta.segreto, sbagliata, iter: PBKDF2_ITER };
  });
  assert.equal(r.inChiaro, false);
  assert.equal(r.giusta, 'ricetta segreta');
  assert.equal(r.sbagliata, 'rifiutata');
  assert.ok(r.iter >= 600000);
});

test('dati manomessi: id pericolosi e campi strani vengono ripuliti', async () => {
  const r = await app.pagina.evaluate(() => {
    const s = sanitize({ ingredienti: [{ id: '"><script>', nome: '<b>x</b>', prezzo: 'tanto', formato: -5, unita: 'litri' }],
      ricette: [{ id: 'ok-1', nome: 'R', righe: [{ ing: '../x', nome: 'y', dose: 1e9 }] }], parametri: { iva: 'abc', costoOrario: 999999999 } });
    return { idI: s.ingredienti[0].id, prezzo: s.ingredienti[0].prezzo, formato: s.ingredienti[0].formato, unita: s.ingredienti[0].unita,
      ing: s.ricette[0].righe[0].ing, dose: s.ricette[0].righe[0].dose, iva: s.parametri.iva, orario: s.parametri.costoOrario };
  });
  assert.doesNotMatch(r.idI, /[<>"]/);
  assert.equal(r.prezzo, null);
  assert.equal(r.formato, 0);
  assert.equal(r.unita, 'kg');
  assert.equal(r.ing, null);
  assert.equal(r.dose, 10000);
  assert.equal(r.iva, 0.1);
  assert.equal(r.orario, 100000);
});

test('unione: vince la modifica più recente; a parità vince l\'archivio online', async () => {
  const r = await app.pagina.evaluate(() => {
    const a = sanitize(JSON.parse(JSON.stringify(S))), b = sanitize(JSON.parse(JSON.stringify(S)));
    a.ingredienti[0].prezzo = 1; a.ingredienti[0].updatedAt = 5000;
    b.ingredienti[0].prezzo = 2; b.ingredienti[0].updatedAt = 4000;
    a.ingredienti[1].prezzo = 3; a.ingredienti[1].updatedAt = 6000;
    b.ingredienti[1].prezzo = 4; b.ingredienti[1].updatedAt = 6000;
    const m = merge(a, b);
    return [m.ingredienti.find((i) => i.id === a.ingredienti[0].id).prezzo, m.ingredienti.find((i) => i.id === a.ingredienti[1].id).prezzo];
  });
  assert.deepEqual(r, [1, 4]);
});

// GitHub finto per la Cucina: ricettario + etichette in memoria, con ETag come quello vero
async function cucinaCollegata(ric, eti) {
  const a = await apriApp(browser, server.url); const pg = a.pagina;
  const st = { ric: JSON.stringify(ric), eti: JSON.stringify(eti || { settings: {}, prodotti: [] }), n: 1, put: [], corpi: 0, non304: 0 };
  await pg.unroute('https://api.github.com/**');
  await pg.route('https://api.github.com/**', async (r) => {
    const q = r.request(), k = /ricettario/.test(q.url()) ? 'ric' : 'eti';
    if (q.method() === 'PUT') { st[k] = Buffer.from(JSON.parse(q.postData()).content, 'base64').toString(); st.n++; st.put.push(k); return r.fulfill({ json: { content: { sha: 's' + st.n } }, headers: { 'Access-Control-Allow-Origin': '*' } }); }
    const etag = '"' + k + st.n + '"', h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'ETag', ETag: etag };
    if (q.headers()['if-none-match'] === etag) { st.non304++; return r.fulfill({ status: 304, headers: h }); }
    st.corpi++; return r.fulfill({ json: { sha: 's' + st.n, content: Buffer.from(st[k]).toString('base64') }, headers: h });
  });
  await pg.evaluate(async () => { CFG = { repo: 'utente/archivio', token: 'x', nome: 'test' }; KEY = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); S = emptyData(); reindex(); document.getElementById('main')?.classList.remove('hidden'); await sync(); });
  return { a, pg, st };
}
const daVersione = async (t, v) => { const x = await app.pagina.evaluate(() => APP_VERSION); if (x.localeCompare(v, undefined, { numeric: true }) < 0) { t.skip('versione ' + x); return false; } return true; };

test('dalla 1.7.4: le date vere delle modifiche restano, vince la più recente e non si riscrive senza motivo', async (t) => {
  if (!(await daVersione(t, '1.7.4'))) return;
  const ora = 1798000000000, d = JSON.parse(JSON.stringify(dati)); d.ingredienti[0].updatedAt = ora; d.ingredienti[0].prezzo = 5;
  const { a, pg, st } = await cucinaCollegata(d); const id = d.ingredienti[0].id;
  assert.equal(await pg.evaluate((id) => getI(id).updatedAt, id), ora, 'data schiacciata');
  // modifica dall'app, poi una più recente fatta altrove: deve vincere quella
  if (process.env.APP_DIR !== 'prova') {
    await pg.evaluate(async (id) => { getI(id).prezzo = 6; touch(getI(id)); await sync(); }, id);
    assert.equal(st.put.length, 1); await pg.evaluate(() => sync()); await pg.evaluate(() => sync()); assert.equal(st.put.length, 1, 'riscrive l\'archivio uguale');
  } else await pg.evaluate((id) => { getI(id).prezzo = 6; touch(getI(id)); }, id);
  const x = JSON.parse(st.ric), i = x.ingredienti.find((y) => y.id === id); i.prezzo = 7; i.updatedAt = Date.now() + 5000; st.ric = JSON.stringify(x); st.n++;
  await pg.evaluate(() => sync()); assert.equal(await pg.evaluate((id) => getI(id).prezzo, id), 7, 'la modifica più recente fatta altrove è andata persa');
  // modifica senza rete, app chiusa e riaperta: la modifica resta
  const r = await pg.evaluate(async (id) => { getI(id).prezzo = 8; getI(id).updatedAt = Date.now() + 9000; await saveLocal(); S = sanitize(await unseal(KEY, await kvGet('cache'))); reindex(); await sync(); return getI(id).prezzo; }, id);
  assert.equal(r, 8, 'modifica fatta senza rete persa alla riapertura');
  await a.ctx.close();
});

test('dalla 1.7.4: se online non è cambiato niente il ricettario non si riscarica', async (t) => {
  if (!(await daVersione(t, '1.7.4'))) return;
  const { a, pg, st } = await cucinaCollegata(dati);
  await pg.evaluate(() => sync()); const prima = st.corpi; // il primo giro può sistemare l'archivio di prova
  await pg.evaluate(async () => { await sync(); await sync(); });
  assert.equal(st.corpi, prima, 'riscaricato senza motivo'); assert.ok(st.non304 >= 2, 'niente risposta 304');
  assert.ok(await pg.evaluate(() => S.ricette.length) > 0); await a.ctx.close();
});

test('dalla 1.7.4: salvare una ricetta aperta da tempo non cancella le modifiche fatte altrove', async (t) => {
  if (!(await daVersione(t, '1.7.4'))) return;
  const { a, pg, st } = await cucinaCollegata(dati);
  await pg.evaluate(() => { TAB = 'ricette'; SEL = 'r-base'; EDIT = JSON.parse(JSON.stringify(getR(SEL))); EDIT_BASE = JSON.parse(JSON.stringify(EDIT)); render(); });
  const x = JSON.parse(st.ric), r = x.ricette.find((y) => y.id === 'r-base'); r.allergeniK = ['glutine']; r.allergeniOk = 5; r.note = 'nota di Claude'; r.updatedAt = Date.now() + 1000; st.ric = JSON.stringify(x); st.n++;
  const f = await pg.evaluate(async () => { await sync(); document.querySelector('[data-n=prezzoBanco]').value = '2,5'; saveRecipe(); const r = getR('r-base'); return [r.prezzoBanco, r.note, r.allergeniK, r.righe.length, r.updatedAt]; });
  assert.deepEqual(f.slice(0, 4), [2.5, 'nota di Claude', ['glutine'], dati.ricette.find((y) => y.id === 'r-base').righe.length]);
  assert.ok(f[4] > r.updatedAt); await a.ctx.close();
});

test('dalla 1.7.4: allergene non spuntato alla conferma = già valutato; uno nuovo fa scattare l\'avviso', async (t) => {
  if (!(await daVersione(t, '1.7.4'))) return;
  const r = await app.pagina.evaluate(() => { const r = JSON.parse(JSON.stringify(getR('r-base'))); r.id = 'r-tmp';
    r.righe.push({ ing: null, ric: null, nome: 'Aceto di vino', dose: 1, doseTesto: '', flag: '' }); r.allergeniK = ['glutine']; r.allergeniOk = 1; const a = allerNuovi(r);
    r.allergeniNo = ['solfiti']; const b = allerNuovi(r); r.righe.push({ ing: null, ric: null, nome: 'Sedano', dose: 1, doseTesto: '', flag: '' }); return [a, b, allerNuovi(r), sanitize({ ricette: [r] }).ricette[0].allergeniNo]; });
  assert.deepEqual(r, [['solfiti'], [], ['sedano'], ['solfiti']]);
});

test('dalla 1.7.4: un\'etichetta creata dalla Cucina parte con le tracce del laboratorio', async (t) => {
  if (!(await daVersione(t, '1.7.4'))) return;
  const { a, pg } = await cucinaCollegata(dati, { settings: { tracceLab: ['soia', 'sesamo'] }, prodotti: [] });
  const tr = await pg.evaluate(async () => { await loadEti(); const r = getR('r-base'); SEL = r.id; r.etichetta = ''; await etiWrite(r); await etiSave(r); return ETI.prodotti[0].tracce; });
  assert.deepEqual(tr, ['soia', 'sesamo']); await a.ctx.close();
});

test('impronta del food cost invariata (protegge dalle modifiche involontarie)', async () => {
  const impronta = await app.pagina.evaluate(() => Object.fromEntries(S.ricette.map((r) => {
    const c = calc(r); return [r.id, JSON.stringify({ stato: c.stato, ckg: c.ckg, tot: c.tot, pkg: c.pkg, conf: c.conf, pconf: c.pconf, banco: c.banco })];
  })));
  const file = join(RADICE, 'tests/fixtures/impronta-foodcost.json');
  if (process.env.AGGIORNA_IMPRONTA) { await writeFile(file, JSON.stringify(impronta, null, 1) + '\n'); return; }
  assert.deepEqual(impronta, JSON.parse(await readFile(file, 'utf8')));
});

test('allergeni: proposta dagli ingredienti, dalle basi e conferma', async (t) => {
  // dalla 1.6.0: finché la versione normale non è promossa questo test vale solo per la prova
  if (!(await app.pagina.evaluate(() => typeof allerScan === 'function'))) return t.skip('versione senza allergeni');
  const r = await app.pagina.evaluate(() => {
    const salva = JSON.stringify(S);
    // parole e frasi escluse: "latte di soia" = soia ma non latte; "noce moscata" non è frutta a guscio
    const t1 = [...allerScan('Latte di soia, farina 0, noce moscata, vino bianco, pangrattato')].sort();
    getI('i-olio').composizione = 'olio di girasole, senape'; // composto con senape
    const base = allerAuto(getR('r-base'));
    const comp = allerAuto(getR('r-composta')); // usa la base (non confermata) + uova
    const dubbiBase = comp.dubbi.some((d) => d.includes('Impasto base'));
    // confermata la base, la ricetta che la usa prende i suoi allergeni confermati
    getR('r-base').allergeniK = ['senape', 'sesamo']; getR('r-base').allergeniOk = 1;
    const comp2 = [...allerAuto(getR('r-composta')).k].sort();
    const testo = allerTesto(getR('r-base')), testoNo = allerTesto(getR('r-vuota'));
    // pulizia: chiavi sconosciute e doppioni tolti
    const pul = sanitize({ ricette: [{ id: 'r-x', nome: 'X', allergeniK: ['soia', 'soia', 'veleno'], allergeniOk: 5 }], parametri: { allergeniLab: ['glutine', 'boh'] } });
    S = sanitize(JSON.parse(salva)); reindex();
    return { t1, base: [...base.k], comp: [...comp.k].sort(), dubbiBase, comp2, testo, testoNo, pulK: pul.ricette[0].allergeniK, pulOk: pul.ricette[0].allergeniOk, lab: pul.parametri.allergeniLab };
  });
  assert.deepEqual(r.t1, ['glutine', 'soia', 'solfiti']);
  assert.deepEqual(r.base, ['senape']);
  assert.deepEqual(r.comp, ['senape', 'uova']);
  assert.ok(r.dubbiBase, 'segnala la base con allergeni non confermati');
  assert.deepEqual(r.comp2, ['senape', 'sesamo', 'uova']);
  assert.equal(r.testo, 'Senape, Sesamo');
  assert.equal(r.testoNo, 'da confermare');
  assert.deepEqual(r.pulK, ['soia']); assert.equal(r.pulOk, 5); assert.deepEqual(r.lab, ['glutine']);
});

test('dosi scritte a mano: "2 spicchi" non diventa 2 kg, "200 g" diventa 0,2', async (t) => {
  if (!await app.pagina.evaluate(() => typeof leggiDose === 'function')) return t.skip('arriva con la 1.7.3');
  const r = await app.pagina.evaluate(() => [['2 spicchi', 'kg'], ['1 cucchiaio', 'kg'], ['1-2 cucchiai', 'l'], ['100-200 g', 'kg'], ['q.b.', 'kg'], ['', 'kg'],
    ['0,25', 'kg'], ['1.5', 'kg'], ['3', 'pz'], ['200 g', 'kg'], ['50ml', 'l'], ['2 kg', 'kg'], ['200 g', 'l'], ['200 g', 'pz']].map(([v, u]) => leggiDose(v, u)));
  assert.deepEqual(r, [null, null, null, null, null, null, 0.25, 1.5, 3, 0.2, 0.05, 2, null, null]);
});

test('salvare una ricetta conserva le dosi scritte a parole e avvisa sulle dosi fuori misura', async (t) => {
  if (!await app.pagina.evaluate(() => typeof leggiDose === 'function')) return t.skip('arriva con la 1.7.3');
  const r = await app.pagina.evaluate(() => {
    const prima = JSON.stringify(S.ricette);
    const ing = S.ingredienti.find((i) => !i.deleted && i.unita === 'kg');
    const riga = (nome, dose, doseTesto = '', id = null) => ({ ing: id, ric: null, nome, dose, doseTesto, flag: '' });
    const x = Object.assign(newRecipe(), { nome: 'Crema inventata', righe: [riga(ing.nome, 0.3, '', ing.id), riga(ing.nome, null, '2 spicchi', ing.id)] });
    EDIT = x; const box = document.createElement('div'); box.innerHTML = ricEdit(); document.body.append(box); readEdit(); box.remove(); EDIT = null;
    const righe = x.righe.map((y) => [y.dose, y.doseTesto]);
    const strane = (d) => dosiStrane({ righe: [riga('Base', 0.3), riga('Aglio', d)] }).length;
    S.ricette = JSON.parse(prima);
    return { righe, alto: strane(2), peperoni: dosiStrane({ righe: [riga('Base', 0.3), riga('Peperoni', 1)] }).length, giusto: strane(0.01) };
  });
  assert.deepEqual(r, { righe: [[0.3, ''], [null, '2 spicchi']], alto: 1, peperoni: 0, giusto: 0 });
});

test('nessun errore JavaScript o di sicurezza (CSP) durante i test', () => {
  assert.deepEqual(app.errori, []);
});
