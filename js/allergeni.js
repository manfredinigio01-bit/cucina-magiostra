'use strict';
/* ===================== ALLERGENI (1.6.0, 15/12/2026) =====================
   Ogni ricetta ha gli allergeni CONFERMATI da Giovanni: r.allergeniK (chiavi dei 14 allergeni) + r.allergeniOk (quando li ha confermati, 0 = mai).
   L'app propone quelli che trova da sola (ingredienti con la loro composizione, ricette base, testo dell'etichetta collegata),
   ma valgono solo quelli confermati: l'app Preventivi legge questi per la scheda allergeni del catering.
   r.allergeni (testo) = nota libera (es. "glutine dal pangrattato").
   S.parametri.allergeniLab = allergeni presenti in laboratorio (nota "può contenere tracce" nelle schede).
   Elenco e parole come nell'app Etichette (allergeni-e-dati-base.js), più qualche parola da ricettario (pangrattato, farina integrale). */
const ALLERGENI=[
 {k:'glutine',n:'Glutine',w:['grano duro','grano tenero','grano','farina tipo 00','farina tipo 0','farina tipo 1','farina tipo 2','farina 00','farina 0','farina 1','farina 2','farina integrale','frumento','segale','orzo','avena','farro','kamut','khorasan','spelta','glutine','seitan','semola','semolato','semolino','triticale','bulgur','couscous','cous cous','cuscus','pangrattato','pan grattato','pane grattugiato']},
 {k:'crostacei',n:'Crostacei',w:['crostacei','gambero','gamberi','gamberetti','scampi','scampo','aragosta','astice','granchio','granchi','mazzancolle']},
 {k:'uova',n:'Uova',w:['uovo','uova','albume','albumi','tuorlo','tuorli','ovoprodotti']},
 {k:'pesce',n:'Pesce',w:['pesce','acciuga','acciughe','alici','tonno','salmone','merluzzo','baccalà','sgombro','sardine','colatura di alici']},
 {k:'arachidi',n:'Arachidi',w:['arachide','arachidi','noccioline']},
 {k:'soia',n:'Soia',w:['soia','soya','soja','tofu','tempeh','edamame','tamari','shoyu','miso']},
 {k:'latte',n:'Latte',w:['latte','lattosio','burro','panna','formaggio','formaggi','ricotta','mozzarella','parmigiano','grana padano','caseina','caseinato','siero di latte','yogurt','mascarpone','stracchino','crescenza','gorgonzola','pecorino','provola','scamorza']},
 {k:'guscio',n:'Frutta a guscio',w:['frutta a guscio','mandorla','mandorle','nocciola','nocciole','noce','noci','anacardo','anacardi','pistacchio','pistacchi','noci pecan','pecan','macadamia','noci del brasile']},
 {k:'sedano',n:'Sedano',w:['sedano rapa','sedano']},
 {k:'senape',n:'Senape',w:['senape']},
 {k:'sesamo',n:'Sesamo',w:['sesamo','tahina','tahin','gomasio']},
 {k:'solfiti',n:'Solfiti',w:['anidride solforosa','solfiti','solfito','metabisolfito','vino','vino rosso','vino bianco','aceto di vino','aceto balsamico','marsala']},
 {k:'lupini',n:'Lupini',w:['lupini','lupino']},
 {k:'molluschi',n:'Molluschi',w:['molluschi','cozze','vongole','calamari','calamaro','polpo','seppia','seppie','ostriche']}
];
const AL_K=ALLERGENI.map(a=>a.k), AL_N=Object.fromEntries(ALLERGENI.map(a=>[a.k,a.n]));
const AL_ESCL=['latte di cocco','latte di riso','latte di soia','latte di mandorla','latte di mandorle','latte di avena','latte di nocciola','latte di nocciole','latte di anacardi','latte vegetale','latte di canapa','latte di miglio','latte di farro','burro di cacao','burro di karité','burro di arachidi','burro di mandorle','burro vegetale','burro di cocco','burro di nocciole','panna vegetale','panna di soia','panna di cocco','panna di riso','panna di avena','panna di mandorle','formaggio vegetale','formaggio vegano','formaggi vegetali','yogurt di soia','yogurt vegetale','yogurt di cocco','noce moscata','noce di cocco','noci di cocco','semola di riso','semola di mais','grano saraceno','farina di grano saraceno','burro di anacardi','burro di karitè','burro di karite','yogurt di anacardi','yogurt di soya','latte di soya','crema di soia','crema di soya'];
const AL_W2K={}; ALLERGENI.forEach(a=>a.w.forEach(w=>AL_W2K[w]=a.k));
const reEscA=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const AL_RE=new RegExp('(?<!\\p{L})('+Object.keys(AL_W2K).sort((a,b)=>b.length-a.length).map(reEscA).join('|')+')(?!\\p{L})','giu');
const AL_RE_ESC=new RegExp('(?<!\\p{L})('+AL_ESCL.map(reEscA).join('|')+')(?!\\p{L})','giu');
// chiavi degli allergeni trovati in un testo (le frasi escluse proteggono solo la loro prima parola: "latte di soia" → soia sì, latte no)
// le tracce dichiarate dai fornitori ("può contenere…", "tracce di…") non sono ingredienti: vanno nella nota tracce
const AL_RE_TRACCE=/(?:^|[\s,;.(\-–])(?:pu[oò]'?|potrebbe)\s+contenere\b[^.;)]*|(?:^|[\s,;.(\-–])(?:eventuali\s+|possibili\s+)?tracce\s+di\b[^.;)]*/giu;
function allerScan(t){
  const s=String(t||'').replace(/\*/g,'').replace(AL_RE_TRACCE,' '), out=new Set(), prot=[]; let m;
  AL_RE_ESC.lastIndex=0; while((m=AL_RE_ESC.exec(s))){ const ph=m[1].toLowerCase(); const fw=ph.startsWith('farina di grano saraceno')?'farina di grano':ph.startsWith('grano saraceno')?'grano':ph.split(' ')[0]; prot.push([m.index,m.index+fw.length]); }
  AL_RE.lastIndex=0; while((m=AL_RE.exec(s))){ const a=m.index,b=a+m[1].length; if(prot.some(([x,y])=>a<y&&b>x)) continue; out.add(AL_W2K[m[1].toLowerCase()]); }
  return out;
}
// proposta automatica: {k:Set, da:{k:[da dove]}, dubbi:[cose da controllare]}
function allerAuto(r,stack){
  stack=stack||new Set([r.id]);
  const k=new Set(), da={}, dubbi=new Set();
  const add=(keys,fonte)=>keys.forEach(x=>{ k.add(x); (da[x]=da[x]||new Set()).add(fonte); });
  for(const x of r.righe){
    if(!x.nome) continue;
    if(x.ric){ const b=getR(x.ric); if(!b||b.deleted||stack.has(b.id)) continue;
      if(b.allergeniOk){ add(b.allergeniK||[],b.nome); continue; }
      const st=new Set(stack); st.add(b.id); const sub=allerAuto(b,st);
      for(const kk of sub.k) add([kk],b.nome); sub.dubbi.forEach(d=>dubbi.add(d)); dubbi.add('base "'+b.nome+'" con allergeni non confermati'); continue; }
    const i=x.ing?getI(x.ing):null;
    const nome=(i&&i.nomeEtichetta)||x.nome;
    add(allerScan(nome+' '+((i&&i.composizione)||'')),x.nome);
    if(!i) dubbi.add('"'+x.nome+'" non è nell\'elenco ingredienti');
    else if(!i.composizione&&COMPOSTI_PROB.test(nome.toLowerCase()+' ')) dubbi.add('"'+i.nome+'" senza gli ingredienti della confezione');
  }
  const et=stack.size===1&&typeof ETI!=='undefined'&&ETI&&r.etichetta?ETI.prodotti.find(p=>p.id===r.etichetta&&!p.deleted):null;
  if(et) add(allerScan(et.ingredienti),'etichetta "'+et.nome+'"');
  return {k,da,dubbi:[...dubbi]};
}
// ricetta confermata: allergeni che ora risultano dagli ingredienti ma non c'erano alla conferma.
// r.allergeniNo = proposti dall'app e NON spuntati da Giovanni quando ha confermato: già valutati, non si ripete l'avviso.
const allerNuovi=(r,a)=>[...(a||allerAuto(r)).k].filter(k=>!(r.allergeniK||[]).includes(k)&&!(r.allergeniNo||[]).includes(k));
const allerOrd=ks=>AL_K.filter(k=>ks.includes(k));
const allerNomi=ks=>allerOrd(ks||[]).map(k=>AL_N[k]).join(', ');
// testo per stampe ed Excel: confermati (o "da confermare") + nota
function allerTesto(r){
  const base=r.allergeniOk?((r.allergeniK||[]).length?allerNomi(r.allergeniK):'nessuno dei 14'):'da confermare';
  return base+(r.allergeni?' ('+r.allergeni+')':'');
}
function allerBox(r){
  const a=allerAuto(r), conf=!!r.allergeniOk, K=r.allergeniK||[];
  const chips=ks=>ks.length?allerOrd(ks).map(k=>`<span class="chip al">${esc(AL_N[k])}</span>`).join(' '):'<span class="mut small">nessuno</span>';
  const nuovi=conf?allerNuovi(r,a):[];
  const fonti=[...a.k].length?`<p class="small mut">Trovati dall'app: ${allerOrd([...a.k]).map(k=>`<b>${esc(AL_N[k])}</b> (${[...a.da[k]].map(esc).join(', ')})`).join(' · ')}</p>`:'';
  return `<div class="alerbox ${conf?'':'da'}">
   ${conf?`<p style="margin:0 0 4px">${chips(K)} <span class="small ok">✓ confermati il ${esc(dIT(r.allergeniOk))}</span></p>`
         :`<p style="margin:0 0 4px"><span class="chip w">Da confermare</span> <span class="small">L'app propone: ${chips([...a.k])}</span></p>`}
   ${r.allergeni?`<p class="small" style="margin:2px 0">Nota: ${esc(r.allergeni)}</p>`:''}
   ${nuovi.length?`<div class="warn small">Dagli ingredienti risultano anche: <b>${esc(allerNomi(nuovi))}</b>. Controlla e conferma di nuovo.</div>`:''}
   ${fonti}
   ${a.dubbi.length?`<p class="small" style="color:var(--w)">Da controllare: ${a.dubbi.slice(0,8).map(esc).join('; ')}${a.dubbi.length>8?'…':''}</p>`:''}
   <div class="row"><button class="b sm ${conf?'':'p'}" data-act="allerdlg">${conf?'Modifica allergeni…':'Controlla e conferma…'}</button></div></div>`;
}
function allerDlg(){
  const r=getR(SEL); if(!r) return; const a=allerAuto(r);
  const sel=r.allergeniOk?(r.allergeniK||[]):[...a.k];
  dialog('Allergeni: '+r.nome,`<p class="small">Spunta gli allergeni <b>contenuti</b> nella ricetta (anche dentro basi e prodotti composti). ${r.allergeniOk?'':'Sono già spuntati quelli che ha trovato l\'app: controllali.'} Le tracce del laboratorio non vanno qui: sono in Impostazioni e finiscono da sole nelle schede del catering.</p>
   <div class="algrid">${ALLERGENI.map(x=>`<label class="chk"><input type="checkbox" data-alk="${x.k}" ${sel.includes(x.k)?'checked':''}> ${esc(x.n)}${a.k.has(x.k)?' <span class="small mut">(trovato)</span>':''}</label>`).join('')}</div>
   <label class="f" style="margin-top:8px">Nota (facoltativa, es. "glutine dal pangrattato")<input class="i" id="alnota" value="${esc(r.allergeni)}"></label>
   ${a.dubbi.length?`<p class="small" style="color:var(--w)">Prima di confermare controlla: ${a.dubbi.map(esc).join('; ')}</p>`:''}`,
   [['Confermo questi allergeni','allerok','p'],['Annulla','dlgclose','']]);
}
function allerOk(){
  const r=getR(SEL); if(!r) return closeDlg();
  r.allergeniK=AL_K.filter(k=>document.querySelector(`[data-alk="${k}"]`)?.checked);
  r.allergeniNo=[...allerAuto(r).k].filter(k=>!r.allergeniK.includes(k));
  r.allergeni=str(($('#alnota')||{}).value||'',300).trim(); r.allergeniOk=now(); touch(r); commit(); closeDlg(); render();
  toast('Allergeni confermati: '+(r.allergeniK.length?allerNomi(r.allergeniK):'nessuno'));
}
// Quadro: ricette senza allergeni confermati, e confermate ma con ingredienti cambiati
function allerQuadroCard(){
  const R=ricette().filter(r=>r.inProdotti!==false&&!/^(basi|composte)/i.test(r.categoria||'')||ricette().some(x=>x.righe.some(y=>y.ric===r.id)));
  const ok=R.filter(r=>r.allergeniOk), no=R.filter(r=>!r.allergeniOk);
  const cam=ok.filter(r=>allerNuovi(r).length);
  const lab=S.parametri.allergeniLab||[];
  const li=l=>l.slice(0,60).map(r=>`<span class="chip g" data-ric="${r.id}" style="cursor:pointer">${esc(r.nome)}</span>`).join(' ')+(l.length>60?' …':'');
  return `<div class="card"><h2>Allergeni</h2>
   <p class="small"><span class="chip ok">${ok.length} ricette confermate</span> <span class="chip w">${no.length} da confermare</span>${cam.length?` <span class="chip r">${cam.length} da ricontrollare</span>`:''} · servono all'app Preventivi per la scheda allergeni dei catering.</p>
   ${cam.length?`<p class="small"><b>Da ricontrollare</b> (dagli ingredienti risulta un allergene in più): ${li(cam)}</p>`:''}
   ${no.length?`<details><summary class="small">Da confermare (apri la ricetta → Allergeni → Controlla e conferma)</summary><p class="small">${li(no)}</p></details>`:''}
   <p class="small mut">Allergeni presenti in laboratorio (per la nota sulle tracce): ${lab.length?esc(allerNomi(lab)):'<b>non ancora indicati</b>'} · <button class="b sm" data-tab="impostazioni">Cambia in Impostazioni</button></p></div>`;
}
// Quadro: controllo dei dati che non tornano tra ricette ed etichette (da tenere a zero)
function datiQuadroCard(){
  const R=ricette().filter(r=>r.inProdotti!==false||ricette().some(x=>x.righe.some(y=>y.ric===r.id)));
  const meno=[];
  if(typeof ETI!=='undefined'&&ETI) R.filter(r=>r.etichetta&&r.allergeniOk).forEach(r=>{ const p=ETI.prodotti.find(x=>x.id===r.etichetta&&!x.deleted); if(!p) return;
    const f=allerScan(p.ingredienti), m=(r.allergeniK||[]).filter(k=>!f.has(k)); if(m.length) meno.push([r,p,m]); });
  const mano=R.filter(r=>r.righe.some(x=>x.nome&&!x.ing&&!x.ric));
  const usati=new Set(); R.forEach(r=>r.righe.forEach(x=>{ if(x.ing) usati.add(x.ing); }));
  const comp=ings().filter(i=>usati.has(i.id)&&!i.composizione&&COMPOSTI_PROB.test(((i.nomeEtichetta||i.nome)||'').toLowerCase()+' '));
  const chipR=r=>`<span class="chip g" data-ric="${r.id}" style="cursor:pointer">${esc(r.nome)}</span>`;
  const n=meno.length+mano.length+comp.length;
  return `<div class="card"><h2>Controllo dei dati ${n?`<span class="chip r">${n} da sistemare</span>`:'<span class="chip ok">tutto a posto</span>'}</h2>
   ${meno.length?`<p class="small"><b>Etichette che dicono meno della ricetta</b> (allergene confermato nella ricetta ma non nel testo dell'etichetta): ${meno.map(([r,p,m])=>`${chipR(r)} <span class="small">manca ${esc(allerNomi(m))} in "${esc(p.nome)}"</span>`).join(' · ')}</p>`:''}
   ${mano.length?`<p class="small"><b>Righe scritte a mano</b> (non portano costi né allergeni): ${mano.map(r=>chipR(r)+' <span class="small mut">'+esc(r.righe.filter(x=>x.nome&&!x.ing&&!x.ric).map(x=>x.nome).join(', '))+'</span>').join(' · ')}</p>`:''}
   ${comp.length?`<p class="small"><b>Prodotti comprati senza ingredienti della confezione</b>: ${comp.map(i=>`<span class="chip g" data-ing="${i.id}" style="cursor:pointer">${esc(i.nome)}</span>`).join(' ')}</p>`:''}
   <p class="small mut">Le righe scritte a mano lasciate così per scelta (es. erbe e semi in piccole quantità) restano in elenco come promemoria.</p></div>`;
}
function allerLabCard(){
  const lab=S.parametri.allergeniLab||[];
  return `<div class="card"><h2>Allergeni presenti in laboratorio</h2>
   <p class="small mut">Quelli che si lavorano in cucina, anche se non sono in tutte le ricette. Nelle schede allergeni dei catering (app Preventivi) diventano la nota "può contenere tracce di…".</p>
   <div class="algrid">${ALLERGENI.map(x=>`<label class="chk"><input type="checkbox" data-allab="${x.k}" ${lab.includes(x.k)?'checked':''}> ${esc(x.n)}</label>`).join('')}</div>
   <button class="b p" data-act="salvalab" style="margin-top:8px">Salva</button></div>`;
}
function allerLabSalva(){ const P=S.parametri; P.allergeniLab=AL_K.filter(k=>document.querySelector(`[data-allab="${k}"]`)?.checked); touch(P); commit(); render(); toast('Allergeni del laboratorio salvati'); }
