'use strict';
/* ===================== STAMPA ===================== */
function printHTML(html){ $('#print').innerHTML=html; window.print(); }
const pHead=t=>`<div class="head"><b>La Magiostra · Cucina</b><span>${esc(t)} · ${new Date().toLocaleDateString('it-IT')}</span></div>`;
function stampa(tipo){
  if(tipo==='cucina'||tipo==='fc'){
    const r=getR(SEL); if(!r) return; const c=calc(r,{dosi:MOLT.d,kgVoluti:MOLT.kg,tProd:MOLT.tp,tCott:MOLT.tc});
    return printHTML(schedaRicetta(r,c,tipo));
  }
  if(tipo==='listino'){
    const I=ings(); return printHTML(pHead('Ingredienti e prezzi d\'acquisto')+`<h1>Ingredienti e prezzi d'acquisto</h1><table><tr><th>Ingrediente</th><th>Fornitore</th><th class="n">Prezzo</th><th class="n">Formato</th><th class="n">€/unità</th><th>Ultimo prezzo</th></tr>${I.map(i=>`<tr><td>${esc(i.nome)}</td><td>${esc(i.fornitore)}</td><td class="n">${eur(i.prezzo)}</td><td class="n">${fmt(i.formato)} ${esc(i.unita)}</td><td class="n">${unitCost(i)!=null?eur3(unitCost(i)):'–'}</td><td>${esc(dIT(lastPriceDate(i)))}</td></tr>`).join('')}</table>`);
  }
  if(tipo==='archivio'){
    const A=S.archivio.filter(a=>!a.deleted).sort((a,b)=>a.nome.localeCompare(b.nome,'it'));
    return printHTML(pHead('Archivio piatti')+`<h1>Archivio piatti</h1><table><tr><th>Piatto</th><th>Tipo</th><th>Stagioni</th><th class="n">Prezzo</th><th class="n">Volte</th><th>Ultima</th></tr>${A.map(a=>`<tr><td>${esc(a.nome)}</td><td>${a.tipo}</td><td>${a.stagioni.join(', ')}</td><td class="n">${a.ultimoPrezzo!=null?eur(a.ultimoPrezzo)+' '+esc(a.unita):''}</td><td class="n">${a.volte||''}</td><td>${esc(dIT(a.ultima))}</td></tr>`).join('')}</table>`);
  }
  if(tipo==='quadro'){
    const C=ricette().map(r=>[r,calc(r)]);
    return printHTML(pHead('Quadro food cost')+`<h1>Quadro food cost</h1><table><tr><th>Prodotto</th><th>Stato</th><th class="n">Costo €/kg</th><th class="n">Prezzo teorico €/kg</th><th class="n">Banco</th><th class="n">Margine al banco</th><th class="n">% sul prezzo</th></tr>${C.map(([r,c])=>`<tr><td>${esc(r.nome)}</td><td>${esc(c.stato)}</td><td class="n">${eur(c.ckg)}</td><td class="n">${eur(c.pkg)}</td><td class="n">${r.prezzoBanco!=null?esc(banco(r)):''}</td><td class="n">${c.banco?eur(c.banco.marg)+(c.banco.u==='kg'?'/kg':'/pz'):''}</td><td class="n">${c.banco?pct(c.banco.margPct):''}</td></tr>`).join('')}</table>`);
  }
}


/* Scheda ricetta (dalla 1.5.7): stesso impianto del foglio "Amaretti secchi vegani" che piace a Giovanni.
   Titolo al centro, sottotitolo con categoria e resa, ingredienti in tabella a righe leggere (nome · quantità in grassetto · nota),
   procedimento a passi numerati con l'inizio del passo in grassetto, note in fondo e una riga per scrivere a mano. */
function passiProcedimento(txt){
  return String(txt||'').split(/\n+/).map(t=>t.trim().replace(/^(\d{1,2})\s*[.)\-:]\s+/,'')).filter(Boolean);
}
function passoHTML(t){
  let tit='', resto=t;
  const dp=t.indexOf(':'); const pt=t.search(/\.\s/);
  if(dp>0&&dp<=45&&(pt<0||dp<pt)){ tit=t.slice(0,dp); resto=t.slice(dp+1).trim(); }
  else if(pt>0&&pt<=45&&t.length>pt+2){ tit=t.slice(0,pt+1); resto=t.slice(pt+1).trim(); }
  // temperature e tempi in grassetto: "150 °C", "25-28 minuti", "12 min", "2 ore"
  const forte=x=>esc(x).replace(/(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:°\s?C|gradi|minuti|min\b|ore\b|ora\b|secondi))/g,'<b>$1</b>');
  if(tit) resto=resto.charAt(0).toUpperCase()+resto.slice(1);
  return (tit?`<b>${esc(tit.replace(/[:.]$/,''))}.</b> `:'')+forte(resto);
}
function schedaRicetta(r,c,tipo){
  const fc=tipo==='fc';
  const sub=[r.categoria, fmt(c.dosi,2)+(Math.abs(c.dosi-1)<1e-9?' dose':' dosi'), c.fin?'resa circa '+qty(c.fin,'kg'):'',
    c.aPezzo&&r.confezione&&c.fin?'circa '+fmt(c.fin*1000/r.confezione,0)+' pezzi da '+fmt(r.confezione,0)+' g':''].filter(Boolean).join(' · ');
  const righe=c.righe.filter(z=>z.x.nome).map(({x,i,u,base,costo})=>{
    const un=base?'kg':i?i.unita:''; const q=x.dose!=null?x.dose*c.dosi:null;
    const nota=base?'semilavorato (vedi la sua scheda)':(q!=null&&x.doseTesto?x.doseTesto:'');
    return `<tr><td>${esc(x.nome)}</td><td class="q">${q!=null?qty(q,un):esc(x.doseTesto||'q.b.')}</td>${fc?`<td class="n">${u!=null?eur3(u):'manca'}</td><td class="n">${costo!=null?eur(costo*c.dosi):''}</td>`:`<td class="nt">${esc(nota)}</td>`}</tr>`;
  }).join('');
  let h=`<div class="scheda"><div class="sh-top"><span>La Magiostra · Cucina</span><span>${fc?'Food cost':'Scheda di produzione'} · ${new Date().toLocaleDateString('it-IT')}</span></div>
  <h1>${esc(r.nome)}</h1><p class="sub">${esc(sub)}</p>
  <h2>Ingredienti</h2><table class="ing">${fc?'<tr><th></th><th class="q">Quantità</th><th class="n">€/unità</th><th class="n">Costo</th></tr>':''}${righe}
  <tr class="tot"><td>Totale impasto crudo</td><td class="q">${qty(c.crudo,'kg')}</td>${fc?`<td></td><td class="n">${eur(c.cIng)}</td>`:'<td></td>'}</tr></table>`;
  const passi=passiProcedimento(r.procedimento);
  if(passi.length) h+=`<h2>Procedimento</h2><table class="passi">${passi.map((p,k)=>`<tr><td class="nr">${k+1}</td><td>${passoHTML(p)}</td></tr>`).join('')}</table>`;
  if(fc) h+=`<h2>Food cost — ${fmt(c.dosi,2)} dosi</h2><table class="ing">
      <tr><td>Peso finale del lotto</td><td class="q">${fmt(c.fin)} kg</td></tr><tr><td>Ingredienti</td><td class="q">${eur(c.cIng)}</td></tr><tr><td>Manodopera (${fmt(c.tP,0)} min)</td><td class="q">${eur(c.man)}</td></tr>
      <tr><td>Energia (${fmt(c.tC,0)} min)</td><td class="q">${eur(c.en)}</td></tr><tr><td>Affitto e costi fissi</td><td class="q">${eur(c.aff)}</td></tr><tr class="tot"><td>Costo totale lotto</td><td class="q">${eur(c.tot)}</td></tr>
      <tr class="tot"><td>Costo di produzione</td><td class="q">${eur(c.ckg)}/kg</td></tr><tr><td>Prezzo al kg (ricarico ${pct(c.ric)} + IVA)</td><td class="q">${eur(c.pkg)}/kg · ${eur(perEtto(c.pkg))}/etto</td></tr>
      ${c.aPezzo?`<tr><td>Pezzo da ${fmt(r.confezione,0)||'–'} g: prezzo / margine</td><td class="q">${eur(c.pconf)} / ${eur(c.marg)}</td></tr>`:''}<tr><td>Prezzo ipotetico con ricarico ${pct(S.parametri.ricaricoDef)}</td><td class="q">${c.banco?eur(c.banco.ipo)+(c.banco.u==='kg'?'/kg':' al pezzo'):eur(c.ckg!=null?c.ckg*(1+S.parametri.ricaricoDef)*(1+S.parametri.iva):null)+'/kg'}</td></tr><tr><td>Prezzo al banco</td><td class="q">${esc(banco(r))}</td></tr>${c.banco?`<tr><td>Margine reale al banco (senza IVA)</td><td class="q">${eur(c.banco.marg)}${c.banco.u==='kg'?'/kg':' al pezzo'} · ${pct(c.banco.margPct)} del prezzo · ricarico reale ${pct(c.banco.ric)}</td></tr>`:''}</table>`;
  const note=String(r.note||'').split(/\n+/).map(t=>t.trim()).filter(Boolean);
  if(r.allergeni||note.length) h+=`<h2>Note</h2><ul class="note">${r.allergeni?`<li><b>Allergeni:</b> ${esc(r.allergeni)}</li>`:''}${note.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`;
  h+=`<p class="mano">Note di produzione: <span></span></p></div>`;
  return h;
}
