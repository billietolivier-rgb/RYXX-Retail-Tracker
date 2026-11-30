/* =====================================================================
   Whitespots per retailer (v2, nov. 2026)
   Gedeelde module voor de Expansietracker (artifact) en de RYXX-app (PWA).
   Gebruikt de ingebouwde data: D.vest (winkels), cellen (inwoners per km²,
   adressenregister), G (gemeenten: inwoners, oppervlakte, inkomen) en de
   eigen routeplanner over het wegennet (routeInit / rtDijkstra / rtSnap).
   ===================================================================== */
(function(){
"use strict";
const W2={res:null,sel:null,sort:'score',dir:-1,lay:null,layCells:null,laySel:null};
const PROVN=D.prov||{};
const TYPE_LBL={perifeer:'Perifeer',binnen:'Binnenstedelijk',onbekend:'Onbekend'};
const TYPE_CLS={perifeer:'p',binnen:'b',onbekend:'o'};
const TYPE_COL={perifeer:'#2e6047',binnen:'#2b6cb0',onbekend:'#8d8a80'};
const nf1=x=>x==null||!isFinite(x)?'–':x.toLocaleString('nl-BE',{maximumFractionDigits:1,minimumFractionDigits:1});
const nf2=x=>x==null||!isFinite(x)?'–':x.toLocaleString('nl-BE',{maximumFractionDigits:2,minimumFractionDigits:2});
const q=(a,p)=>{ if(!a.length) return null; const s=[...a].sort((x,y)=>x-y), i=(s.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return s[lo]+(s[hi]-s[lo])*(i-lo); };
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/* ---------- ruimtelijke index op de bevolkingscellen ---------- */
let CX=null;
function cellIdx(){ if(CX) return CX; const C=cellsInit(); if(!C) return null;
  const grid=new Map(), K=60;   // ± 1,85 km × 1,2 km per vak
  for(let i=0;i<C.n;i++){ const k=Math.floor(C.lat[i]*K)*100000+Math.floor(C.lon[i]*K); let a=grid.get(k); if(!a) grid.set(k,a=[]); a.push(i); }
  // celoppervlakte: mediane afstand tot de dichtste buur in de breedte
  const lats=new Set(); for(let i=0;i<Math.min(C.n,4000);i++) lats.add(C.lat[i]); const L=[...lats].sort((a,b)=>a-b); const st=[]; for(let i=1;i<L.length;i++) st.push(L[i]-L[i-1]);
  const dlat=q(st.filter(x=>x>0.001),0.5)||0.009, cellKm2=Math.pow(dlat*111.2,2);
  CX={grid,K,cellKm2}; return CX; }
function cellsNear(lat,lon,km,fn){ const X=cellIdx(), C=cellsInit(); const dla=km/111.2, dlo=km/(111.32*Math.cos(lat*Math.PI/180));
  const a0=Math.floor((lat-dla)*X.K), a1=Math.floor((lat+dla)*X.K), o0=Math.floor((lon-dlo)*X.K), o1=Math.floor((lon+dlo)*X.K);
  for(let a=a0;a<=a1;a++) for(let o=o0;o<=o1;o++){ const L=X.grid.get(a*100000+o); if(!L) continue;
    for(const i of L){ const dy=(C.lat[i]-lat)*111.2, dx=(C.lon[i]-lon)*111.32*Math.cos(lat*Math.PI/180), d=Math.hypot(dx,dy); if(d<=km) fn(i,d); } } }
function densAt(lat,lon){ let p=0,n=0; cellsNear(lat,lon,1.2,(i)=>{ p+=cellsInit().pop[i]; n++; }); const X=cellIdx(); return n? p/(Math.PI*1.2*1.2) : 0; }
function gemAt(lat,lon){ const C=cellsInit(); let best=-1,bd=9; cellsNear(lat,lon,2.5,(i,d)=>{ if(d<bd){bd=d;best=i;} }); if(best>=0) return G[C.gem[best]];
  let g0=null,d0=1e9; for(const g of G){ const d=hav(lat,lon,g.lat,g.lon); if(d<d0){d0=d;g0=g;} } return g0; }

function nearPlace(lat,lon,g){ let best=null,bd=4; for(const [n,v] of Object.entries(D.plaatsen||{})){ const d=hav(lat,lon,v[0],v[1]); if(d<bd&&n!==g?.n){bd=d;best=n;} } return best; }
/* ---------- regionaal gemiddeld inkomen (index 1,00 = gewestgemiddelde) ---------- */
let RINC=null;
function incIdx(g){ if(!RINC){ const s={},w={}; for(const x of G){ const r=REGIO[x.p]||'VL'; s[r]=(s[r]||0)+x.inc*x.pop; w[r]=(w[r]||0)+x.pop; } RINC={}; for(const r in s) RINC[r]=s[r]/w[r]; }
  return g? g.inc/RINC[REGIO[g.p]||'VL'] : null; }

/* ---------- winkeltype: binnenstedelijk / perifeer / onbekend ---------- */
const RX_PERI=/steenweg|stwg|baan\b|chauss[ée]e|\broute\b|zoning|industrie|ind\.?\s*zone|retail\s*park|shopping\s*park|winkelpark|handelspark|parc commercial|zone commerciale|\bz\.?i\.?\b|nijverheid|ambachts|bedrijvenpark|expressweg|heirbaan|\bn\d{1,3}\b|seweg\b|ring\s*(?:oost|west|noord|zuid)?\b|bypass|\bavenue des? (?:artisans|industries)/i;
const RX_MALL=/shopping(?!\s*park)|\bcenter\b|\bcentre\b|galerij|galerie|m[ée]diacit|\bdocks\b|city ?2|westland|woluwe|wijnegem|basilix|ville ?2|cora\b|carrefour|\bk in kortrijk|\bk\.?\s*kortrijk|grand bazar|les grands pr[ée]s|rive gauche|belle[- ]?[iî]le|l'esplanade|sea shopping/i;
function storeType(s){
  const a=(s.addr||'')+' '+(s.city||''), prec=s.prec||'';
  if(!s.addr || /gemeente|plaats|centrum$/.test(prec)) return ['onbekend','positie enkel op gemeente'];
  if(/gepland|opening|in aanbouw/i.test(a)) { /* geplande winkel: type wel bepalen */ }
  if(RX_MALL.test(a)) return ['onbekend','shoppingcentrum (binnen of buiten de stad)'];
  const d=s.dens;
  if(RX_PERI.test(a)) return d>=7000? ['binnen','steenweg in dichtbebouwde stad ('+fmt(d)+' inw./km²)'] : ['perifeer','aan een steenweg, baan of zone ('+fmt(d)+' inw./km²)'];
  if(d>=3500) return ['binnen','stedelijke woonkern ('+fmt(d)+' inw./km²)'];
  if(d<550) return ['perifeer','buiten de woonkern ('+fmt(d)+' inw./km²)'];
  return ['onbekend','gewone straat in een kleinere kern of stadsrand ('+fmt(d)+' inw./km²)'];
}
function storesOf(rid,opt){
  const EN=window.RYXX_EN, useEN=opt?opt.en:(document.getElementById('w2Ann')?.checked??true);
  const shut=EN&&useEN? EN.closedFor(rid) : new Set();
  const L=(D.vest?.[rid]||[]).map((v,i)=>[v,i]).filter(([v,i])=>!v[6]&&!shut.has(i));
  const S=L.map(([v,i])=>({i,lat:v[0],lon:v[1],addr:v[2]||'',city:v[3]||'',prec:v[4]||'',planned:/gepland|opening 20|in aanbouw/i.test(v[2]||'')}));
  // aangekondigde winkels (Expertise News) die nog niet in de vestigingslijst staan: tellen mee als toekomstige dekking
  if(EN&&useEN) for(const x of EN.storesFor(rid)) S.push({i:'en'+S.length,lat:x.lat,lon:x.lon,addr:x.addr,city:x.city,prec:x.prec,planned:true,en:x.en});
  return S.map(s=>{ s.dens=densAt(s.lat,s.lon); s.g=gemAt(s.lat,s.lon); const [t,why]=storeType(s); s.type=t; s.why=why; return s; });
}

/* ---------- rijtijdveld + rijtijd tot de dichtste ándere winkel (grensranden van het Voronoi-veld) ---------- */
function field(stores){ const R=routeInit(); if(!R||!stores.length) return null;
  const F=rtDijkstra(stores.map((s,k)=>{ const [v,a]=rtSnap(s.lat,s.lon); return [v,a,k]; }));
  const nn=new Float64Array(stores.length).fill(Infinity);
  for(let u=0;u<R.n;u++){ const lu=F.lab[u]; if(lu<0||!isFinite(F.dist[u])) continue;
    for(let k=R.off[u];k<R.off[u+1];k++){ const v=R.to[k], lv=F.lab[v]; if(lv<0||lv===lu) continue; const d=F.dist[u]+R.w[k]+F.dist[v]; if(d<nn[lu]) nn[lu]=d; if(d<nn[lv]) nn[lv]=d; } }
  return {F,nn}; }

/* ---------- de analyse (gedeeld door tracker en app) ---------- */
function params(){ const v=id=>+document.getElementById(id).value;
  return {wP:v('w2wP'),wG:v('w2wG'),wD:v('w2wD'),wI:v('w2wI'),gapF:v('w2gF')/100,Ts:v('w2Ts'),minPop:v('w2Pop')}; }
function analyse(rid,mode,P){
  const t0=performance.now(), C=cellsInit(), R=RET_BY()[rid]||{id:rid,naam:rid}, vi=D.vestinfo?.[rid]||{};
  if(!C||!routeInit()) return {err:'Bevolkingsraster of wegennet niet beschikbaar in deze versie.'};
  const all=storesOf(rid); const notes=[], relMinus=[];
  if(!all.length) return {err:'Voor '+R.naam+' zit nog geen vestigingslijst in de tool.'};
  const exact = mode==='alle'? all : all.filter(s=>s.type===(mode==='binnen'?'binnen':'perifeer'));
  const cover = mode==='alle'? all : all.filter(s=>s.type!==(mode==='binnen'?'perifeer':'binnen'));   // onbekende winkels tellen mee als dekking (voorzichtig)
  const other = mode==='alle'? [] : all.filter(s=>s.type===(mode==='binnen'?'perifeer':'binnen'));
  const nUnk=all.filter(s=>s.type==='onbekend').length;
  // spreiding: rijtijd tot de dichtste winkel van hetzelfde type (val terug op alle winkels als dat type te weinig winkels heeft)
  let spBase=exact, spLbl=TYPE_LBL[mode==='binnen'?'binnen':'perifeer']||'alle';
  if(exact.length<5){ spBase=all; spLbl='alle winkels (te weinig '+(mode==='binnen'?'binnenstedelijke':'perifere')+' winkels)'; }
  const spF=field(spBase); const nnAll=[...spF.nn].filter(isFinite);
  const covF= cover===spBase? spF : field(cover);
  const med=q(nnAll,0.5), p25=q(nnAll,0.25), p75=q(nnAll,0.75);
  if(!cover.length) return {err:'Geen '+(mode==='binnen'?'binnenstedelijke':'perifere')+' of onbekende winkels gevonden voor '+R.naam+'. Kies “Alle winkels samen”.'};
  const Ts = P.Ts>0? P.Ts : clamp((med||16)/2,4,25);   // verzorgingsgebied in minuten
  const Tg = Ts*P.gapF;                                   // drempel ‘onvoldoende bediend’
  const rKm = Math.max(2.5, invEst(Ts));                   // straal van een zone (km), uit het rijtijdmodel
  // rijtijd per cel tot de dichtste winkel (dekking)
  const tc=new Float32Array(C.n), lab=new Int32Array(C.n);
  // rijtijd over het wegennet, begrensd door een schatting uit de afstand in vogelvlucht (× 1,25): vangt hiaten in het vereenvoudigde wegennet op
  const sg=new Map(), SK=20; cover.forEach((s,k)=>{ const key=Math.floor(s.lat*SK)*1000+Math.floor(s.lon*SK); let a=sg.get(key); if(!a) sg.set(key,a=[]); a.push(k); });
  let nCap=0;
  for(let i=0;i<C.n;i++){ const v=C.node[i]; let t=covF.F.dist[v]+C.acc[i], l=covF.F.lab[v];
    const la=C.lat[i], lo=C.lon[i], ky=Math.floor(la*SK), kx=Math.floor(lo*SK); let bd=1e9, bk=-1;
    for(let r=0;r<=6;r++){ for(let y=ky-r;y<=ky+r;y++) for(let x=kx-r;x<=kx+r;x++){ if(Math.max(Math.abs(y-ky),Math.abs(x-kx))!==r) continue; const A=sg.get(y*1000+x); if(!A) continue; for(const k of A){ const d=hav(la,lo,cover[k].lat,cover[k].lon); if(d<bd){bd=d;bk=k;} } }
      if(bk>=0&&bd<r*3.5) break; }
    if(bk>=0){ const te=estT(bd)*1.25; if(te<t){ t=te; l=bk; nCap++; } }
    tc[i]=t; lab[i]=l; }
  // bediende inwoners per winkel (≤ Ts) en netwerkprofiel
  const served=new Float64Array(cover.length); for(let i=0;i<C.n;i++) if(tc[i]<=Ts&&lab[i]>=0) served[lab[i]]+=C.pop[i];
  const popPerStore=q([...served].filter(x=>x>0),0.5)||10000;
  const prof={dens:q(spBase.map(s=>Math.max(30,s.dens)),0.5), inc:q(spBase.map(s=>incIdx(s.g)).filter(x=>x),0.5)};
  const incDev=Math.abs((prof.inc||1)-1); const wIauto=Math.round(clamp(8+incDev*160,8,35));
  const minPop = P.minPop>0? P.minPop : Math.round(popPerStore*0.35/500)*500;
  // kandidaten: cellen die onvoldoende bediend zijn
  const under=new Uint8Array(C.n); for(let i=0;i<C.n;i++) if(tc[i]>Tg && C.pop[i]>0) under[i]=1;
  const pot=new Float64Array(C.n); const cand=[];
  for(let i=0;i<C.n;i++){ if(!under[i]||C.pop[i]<20) continue; let s=0; cellsNear(C.lat[i],C.lon[i],rKm,(j)=>{ if(tc[j]>Ts) s+=C.pop[j]; }); pot[i]=s; if(s>=minPop*0.6) cand.push(i); }
  cand.sort((a,b)=>pot[b]-pot[a]);
  const zones=[], sep=rKm*1.8;
  for(const i of cand){ if(zones.length>=120) break; if(pot[i]<minPop) break;
    if(zones.some(z=>hav(z.lat,z.lon,C.lat[i],C.lon[i])<sep)) continue;
    zones.push({c:i,lat:C.lat[i],lon:C.lon[i]}); }
  // zonekenmerken
  const X=cellIdx(); const incW=P.wI<0? wIauto : P.wI;
  for(const z of zones){
    let tot=0, und=0, n=0, incS=0; const gp=new Map();
    cellsNear(z.lat,z.lon,rKm,(j)=>{ n++; tot+=C.pop[j]; if(tc[j]>Ts) und+=C.pop[j]; const g=G[C.gem[j]]; incS+=g.inc*C.pop[j]; gp.set(g,(gp.get(g)||0)+C.pop[j]); });
    const covFrac=(n*X.cellKm2)/(Math.PI*rKm*rKm);
    z.pop=tot; z.und=und; z.area=n*X.cellKm2; z.dens=n? tot/(n*X.cellKm2) : 0; z.inc=tot? incS/tot : null;
    const gs=[...gp.entries()].sort((a,b)=>b[1]-a[1]); z.g=G[C.gem[z.c]]||gs[0]?.[0]; z.bij=nearPlace(z.lat,z.lon,z.g); z.gems=gs.slice(0,4).map(([g,p])=>({n:g.n,p:Math.round(p)}));
    z.prov=z.g?.p; z.incI = (z.g&&z.inc)? incIdx({...z.g,inc:z.inc}) : null;  // inkomen gedeeld door gewestgemiddelde
    z.t=tc[z.c]; const li=lab[z.c]; z.near=li>=0? cover[li] : null;
    z.nearest=cover.map(s=>({s,d:hav(z.lat,z.lon,s.lat,s.lon)})).sort((a,b)=>a.d-b.d).slice(0,3).map(x=>({...x,te:estT(x.d)*1.25}));
    if(z.near) z.nearest[0]={s:z.near,d:hav(z.lat,z.lon,z.near.lat,z.near.lon),te:z.t,route:true}, z.nearest=[z.nearest[0],...cover.filter(s=>s!==z.near).map(s=>({s,d:hav(z.lat,z.lon,s.lat,s.lon)})).sort((a,b)=>a.d-b.d).slice(0,2).map(x=>({...x,te:estT(x.d)*1.25}))];
    z.other=other.map(s=>({s,d:hav(z.lat,z.lon,s.lat,s.lon)})).filter(x=>x.d<=Math.max(10,rKm*2)).sort((a,b)=>a.d-b.d).slice(0,4).map(x=>({...x,te:estT(x.d)*1.25}));
    // deelscores 0..1
    const fP=clamp(und/(popPerStore*2),0,1);
    const fG=clamp((z.t-Tg)/(Tg),0,1);
    const fD=prof.dens? Math.exp(-Math.abs(Math.log(Math.max(30,z.dens)/prof.dens))/Math.log(4)) : 0.5;
    const fI=(prof.inc&&z.incI)? clamp(1-Math.abs(z.incI-prof.inc)/0.25,0,1) : 0.5;
    const W=P.wP+P.wG+P.wD+incW || 1;
    z.f={P:fP,G:fG,D:fD,I:fI}; z.w={P:P.wP/W,G:P.wG/W,D:P.wD/W,I:incW/W};
    z.score=Math.round(100*(fP*z.w.P+fG*z.w.G+fD*z.w.D+fI*z.w.I));
    // betrouwbaarheid (los van de score)
    const rel=[]; let r=100;
    if(all.length<5){ r-=55; rel.push('netwerk heel klein ('+all.length+' winkels)'); } else if(all.length<12){ r-=30; rel.push('klein netwerk ('+all.length+' winkels)'); } else if(all.length<25){ r-=10; rel.push(all.length+' winkels'); }
    if(vi.volledig===false||(vi.verwacht&&all.length<0.85*vi.verwacht)){ r-=30; rel.push('vestigingslijst onvolledig ('+all.length+' van ±'+(vi.verwacht||'?')+')'); }
    else if(!vi.verwacht){ r-=10; rel.push('totaal aantal winkels van de keten niet bevestigd'); }
    if(nUnk/all.length>0.3){ r-=10; rel.push(Math.round(100*nUnk/all.length)+'% winkels met onbekend type'); }
    if(covFrac<0.8){ r-=15; rel.push('grens of kust: winkels in het buitenland niet meegeteld'); }
    if(D.popsrc?.[z.prov]==='schatting'){ r-=10; rel.push('inwoners in deze provincie geschat'); }
    if(z.near&&z.nearest[0].d<3&&z.t>Tg){ r-=10; rel.push('winkel vlakbij maar lange rijtijd: controleer de wegverbinding'); }
    r-=5; rel.push('rijtijden uit eigen routeplanner, begrensd door vogelvlucht × 1,25 (niet online gecontroleerd)');
    z.rel=clamp(r,5,100); z.relWhy=rel; z.relLbl=z.rel>=70?'hoog':z.rel>=45?'middel':'laag';
    // motivatie
    const mot=[]; mot.push(fmt(und)+' inwoners binnen ± '+Math.round(Ts)+' min wonen nu verder dan '+Math.round(Ts)+' min van een '+(mode==='alle'?'':(mode==='binnen'?'binnenstedelijke ':'perifere '))+R.naam);
    mot.push('dichtste winkel op '+Math.round(z.t)+' min (drempel '+Math.round(Tg)+' min)');
    mot.push(fD>0.7?'dichtheid past bij het netwerk':(z.dens<prof.dens?'dunner bevolkt dan het netwerk':'dichter bevolkt dan het netwerk'));
    if(z.incI&&prof.inc) mot.push(fI>0.7?'inkomen past bij het profiel':(z.incI<prof.inc?'lager inkomen dan het profiel':'hoger inkomen dan het profiel'));
    if(z.other.length) mot.push(z.other.length+' '+(mode==='binnen'?'perifere':'binnenstedelijke')+' winkel(s) binnen '+nf1(z.other[0].d)+' km');
    z.mot=mot.join(' · ');
  }
  zones.sort((a,b)=>b.score-a.score);
  if(all.length<5) notes.push('Het netwerk van '+R.naam+' telt maar '+all.length+' winkel(s): de gebruikelijke afstand tussen winkels is nauwelijks te bepalen. Gebruik de zones als ruwe indicatie.');
  if(vi.volledig===false) notes.push('De vestigingslijst is onvolledig ('+all.length+' van ±'+(vi.verwacht||'?')+'): een “whitespot” kan in werkelijkheid een winkel hebben die nog niet in de lijst staat.');
  const nEN=all.filter(s=>s.en).length; if(nEN) notes.push(nEN+' aangekondigde of nieuw verhuurde winkel(s) uit Expertise News tellen mee als toekomstige dekking ('+all.filter(s=>s.en).map(s=>s.city+(s.en.status?' – '+s.en.status:'')).join(', ')+'). Zet het vinkje uit om enkel bestaande winkels te gebruiken.');
  if(nUnk) notes.push(nUnk+' winkel(s) met onbekend type tellen mee als dekking, zodat zones niet onterecht als onbediend verschijnen.');
  return {nCap,R,rid,mode,all,exact,cover,other,spLbl,med,p25,p75,Ts,Tg,rKm,popPerStore,prof,wIauto,incW,minPop,zones,notes,tc,lab,under,ms:Math.round(performance.now()-t0),P};
}

/* ---------- weergave ---------- */
const colScore=s=>s>=75?'#d2461a':s>=60?'#e9531d':s>=45?'#e59a52':'#b6aa8a';
function relTag(z){ return `<span class="w2rel ${z.relLbl[0]}">${z.relLbl} (${z.rel})</span>`; }
function zoneName(z){ return z.g? z.g.n+(z.bij?' ('+z.bij+')':'') : '–'; }
function filtered(){ const r=W2.res; if(!r||!r.zones) return []; const pv=$('#w2Prov').value, mn=+$('#w2Min').value;
  return r.zones.filter(z=>(!pv||z.prov===pv)&&z.score>=mn); }
function renderSum(){ const r=W2.res, el=$('#w2Sum'); if(!r){ el.innerHTML=''; return; }
  if(r.err){ el.innerHTML=`<div class="card hint" style="color:var(--hot)">${esc(r.err)}</div>`; return; }
  const cnt={perifeer:0,binnen:0,onbekend:0}; r.all.forEach(s=>cnt[s.type]++);
  const vi=D.vestinfo?.[r.rid]||{};
  el.innerHTML=`<div class="card">
    <b>${esc(r.R.naam)}</b> · ${r.all.length} winkels: <span class="w2tp p">${cnt.perifeer} perifeer</span> <span class="w2tp b">${cnt.binnen} binnenstedelijk</span> <span class="w2tp o">${cnt.onbekend} onbekend</span>
    <div class="w2kv" style="margin-top:8px">
      <span>Rijtijd tot dichtste eigen winkel</span><b>${nf1(r.p25)} – ${nf1(r.med)} – ${nf1(r.p75)} min <span class="hint">(25% · mediaan · 75%, ${esc(r.spLbl)})</span></b>
      <span>Verzorgingsgebied per winkel</span><b>± ${Math.round(r.Ts)} min rijden (± ${nf1(r.rKm)} km) · mediaan ${fmt(r.popPerStore)} inwoners</b>
      <span>Onvoldoende bediend vanaf</span><b>${Math.round(r.Tg)} min tot de dichtste winkel</b>
      <span>Profiel van het netwerk</span><b>${fmt(r.prof.dens)} inw./km² · inkomensindex ${nf2(r.prof.inc)} <span class="hint">(1,00 = gewestgemiddelde)</span></b>
      <span>Gewicht inkomen</span><b>${r.incW}% ${r.P.wI<0?'(automatisch)':''}</b>
      <span>Zones</span><b>${r.zones.length} gevonden · ${filtered().length} na filters · berekend in ${r.ms} ms</b>
    </div>
    ${r.notes.map(n=>`<p class="hint" style="color:var(--hot);margin:8px 0 0">${esc(n)}</p>`).join('')}
    <details style="margin-top:8px"><summary>Databronnen en aannames</summary><div class="hint" style="color:var(--ink)">
      <p><b>Winkels</b>: ${esc(vi.opm||vi.bron||'vestigingsdatabase van de tool')} (${r.all.length}${vi.verwacht?' van ±'+vi.verwacht:''}; lijst ${vi.volledig?'volledig':'onvolledig'}; tool gebouwd ${esc(D.gebouwd||'')}). Winkeltype automatisch bepaald uit het adres (steenweg, baan, zone, shoppingcentrum) en de bevolkingsdichtheid rond de winkel; twijfelgevallen = ‘onbekend’.</p>
      <p><b>Rijtijden</b>: eigen routeplanner over het OSM-hoofdwegennet met snelheden per wegtype en dichtheid; laatste stuk tot de weg in vogelvlucht × 1,3 aan 30 km/u. Rijtijden naar de 2e en 3e winkel en naar winkels van het andere type zijn een schatting uit de afstand in vogelvlucht. In de details kan je de rijtijd online laten controleren (OSRM).</p>
      <p><b>Inwoners</b>: inwoners per km² volgens het adressenregister, gekalibreerd op de Statbel-bevolking per gemeente (1/1/2025; Brussel, Henegouwen en Luik geschat). Cijfers per statistische sector waren niet automatisch op te halen (Statbel blokkeert geautomatiseerde downloads); het raster van ± 1 km² is het fijnste beschikbare niveau.</p>
      <p><b>Inkomen</b>: gemiddeld netto belastbaar inkomen per inwoner per gemeente (Statbel 2023, per gewest gekalibreerd; verdeling over gemeenten indicatief). Een zone krijgt het bevolkingsgewogen gemiddelde van de gemeenten erin.</p>
      <p><b>Score</b> (0–100) = onbediende inwoners ${Math.round(100*r.zones[0]?.w.P||0)}% + afstand tot de eigen winkel ${Math.round(100*r.zones[0]?.w.G||0)}% + dichtheid zoals het netwerk ${Math.round(100*r.zones[0]?.w.D||0)}% + inkomen zoals het netwerk ${Math.round(100*r.zones[0]?.w.I||0)}%. <b>Betrouwbaarheid</b> staat los van de score: netwerkgrootte, volledigheid van de lijst, onbekende winkeltypes, grens/kust, geschatte inwoners.</p>
    </div></details></div>`;
}
function renderList(){ const el=$('#w2List'), r=W2.res; if(!r||r.err){ el.innerHTML=''; return; }
  const Z=filtered(); const k=W2.sort, d=W2.dir;
  const key={gem:z=>zoneName(z),prov:z=>PROVN[z.prov]||'',score:z=>z.score,rel:z=>z.rel,t:z=>z.t,und:z=>z.und,pop:z=>z.pop,dens:z=>z.dens,inc:z=>z.inc||0}[k]||(z=>z.score);
  Z.sort((a,b)=>{ const x=key(a), y=key(b); return (typeof x==='string'? x.localeCompare(y) : x-y)*d; });
  const th=(id,t)=>`<th data-k="${id}" class="${k===id?'on':''}">${t}${k===id?(d<0?' ↓':' ↑'):''}</th>`;
  el.innerHTML = Z.length? `<div class="w2tbl"><table><thead><tr>${th('gem','Zone')}${th('prov','Provincie')}${th('score','Score')}${th('rel','Betrouwb.')}${th('t','Rijtijd')}${th('und','Onbediend')}${th('pop','Inwoners')}${th('dens','Inw./km²')}${th('inc','Inkomen')}<th>Motivatie</th></tr></thead><tbody>`+
    Z.map(z=>`<tr data-z="${r.zones.indexOf(z)}" class="${W2.sel===z?'sel':''}" style="cursor:pointer"><td><b>${esc(zoneName(z))}</b><div class="hint">${esc(r.R.naam)}</div></td><td>${esc(PROVN[z.prov]||'')}</td><td><span class="w2sc" style="background:${colScore(z.score)}">${z.score}</span></td><td>${relTag(z)}</td><td>${Math.round(z.t)} min</td><td>${fmt(z.und)}</td><td>${fmt(z.pop)}</td><td>${fmt(z.dens)}</td><td>${eur(z.inc)}</td><td class="mot">${esc(z.mot)}</td></tr>`).join('')+'</tbody></table></div>'
    : '<p class="hint">Geen zones die aan de filters voldoen. Verlaag de minimumscore of de drempels.</p>';
  el.querySelectorAll('th[data-k]').forEach(h=>h.onclick=()=>{ const kk=h.dataset.k; if(W2.sort===kk) W2.dir*=-1; else { W2.sort=kk; W2.dir=(kk==='gem'||kk==='prov'||kk==='t')?1:-1; } renderList(); });
  el.querySelectorAll('tr[data-z]').forEach(tr=>tr.onclick=()=>select(r.zones[+tr.dataset.z],true));
}
function factorRow(lbl,f,w,txt){ return `<span>${lbl} <span class="hint">· gewicht ${Math.round(w*100)}%</span><div class="w2bar"><i style="width:${Math.round(f*100)}%"></i></div><span class="hint">${txt}</span></span><b>${Math.round(f*w*100)}</b>`; }
function renderDet(){ const el=$('#w2Det'), r=W2.res, z=W2.sel; if(!r||r.err||!z){ el.innerHTML=r&&!r.err?'<p class="hint">Kies een zone in de lijst of op de kaart voor de details.</p>':''; return; }
  const near=z.nearest.map(x=>`<li><b>${esc(x.s.addr||'')}</b>, ${esc(x.s.city)} <span class="w2tp ${TYPE_CLS[x.s.type]}">${TYPE_LBL[x.s.type]}</span> — ${nf1(x.d)} km, ${x.route?'± '+Math.round(x.te)+' min over de weg':'± '+Math.round(x.te)+' min (schatting: vogelvlucht × 1,25)'} <span class="osrm" data-i="${x.s.i}"></span></li>`).join('');
  const oth=z.other.length? `<p style="margin:10px 0 4px"><b>${r.mode==='binnen'?'Perifere':'Binnenstedelijke'} winkels in de buurt</b> <span class="hint">(om overlap in te schatten)</span></p><ul style="margin:0;padding-left:18px">`+z.other.map(x=>`<li>${esc(x.s.addr)}, ${esc(x.s.city)} — ${nf1(x.d)} km (± ${Math.round(x.te)} min, schatting)</li>`).join('')+'</ul>' : (r.mode==='perifeer'?'<p class="hint">Geen binnenstedelijke winkels binnen 10 km.</p>':'');
  el.innerHTML=`<div class="card" id="w2DetCard">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="hint">${esc(r.R.naam)} · ${esc(TYPE_LBL[r.mode==='binnen'?'binnen':'perifeer']||'')} whitespot</div><b style="font:700 18px var(--f-title)">${esc(zoneName(z))}</b> <span class="hint">${esc(PROVN[z.prov]||'')}</span></div>
      <div style="text-align:right"><span class="w2sc" style="background:${colScore(z.score)};font-size:15px;padding:5px 10px">${z.score}</span><div style="margin-top:4px">${relTag(z)}</div></div></div>
    <p style="margin:10px 0">${esc(z.mot)}</p>
    <div class="w2kv">
      <span>Onbediende inwoners</span><b>${fmt(z.und)} <span class="hint">binnen ± ${Math.round(r.Ts)} min (${nf1(r.rKm)} km) die nu > ${Math.round(r.Ts)} min van een winkel wonen</span></b>
      <span>Alle inwoners in de zone</span><b>${fmt(z.pop)} op ${fmt(z.area)} km² · ${fmt(z.dens)} inw./km² <span class="hint">(netwerk: ${fmt(r.prof.dens)})</span></b>
      <span>Gemiddeld inkomen</span><b>${eur(z.inc)} per inwoner · index ${nf2(z.incI)} <span class="hint">(netwerk: ${nf2(r.prof.inc)}; gemeentecijfers)</span></b>
      <span>Gemeenten</span><b>${z.gems.map(g=>esc(g.n)+' ('+fmt(g.p)+')').join(', ')}</b>
      <span>Rijtijd dichtste winkel</span><b>${Math.round(z.t)} min <span class="hint">(onvoldoende bediend vanaf ${Math.round(r.Tg)} min; typisch ${nf1(r.med)} min tussen winkels)</span></b>
    </div>
    <p style="margin:10px 0 4px"><b>Dichtste vestigingen</b></p><ul style="margin:0;padding-left:18px">${near}</ul>
    <div class="btns" style="margin-top:8px"><button class="btn" id="w2Osrm">Rijtijden online controleren (OSRM)</button><button class="btn" id="w2Site">Volledige site-analyse</button></div>
    ${oth}
    <p style="margin:12px 0 4px"><b>Opbouw van de score</b></p>
    <div class="w2fac">
      ${factorRow('Onbediende inwoners',z.f.P,z.w.P,fmt(z.und)+' t.o.v. ± '+fmt(r.popPerStore)+' per bestaande winkel')}
      ${factorRow('Afstand tot eigen winkel',z.f.G,z.w.G,Math.round(z.t)+' min; volle punten vanaf '+Math.round(2*r.Tg)+' min')}
      ${factorRow('Dichtheid zoals het netwerk',z.f.D,z.w.D,fmt(z.dens)+' vs. '+fmt(r.prof.dens)+' inw./km²')}
      ${factorRow('Inkomen zoals het netwerk',z.f.I,z.w.I,'index '+nf2(z.incI)+' vs. '+nf2(r.prof.inc))}
      <span><b>Opportuniteitsscore</b></span><b>${z.score}</b>
    </div>
    <p style="margin:12px 0 4px"><b>Betrouwbaarheid ${z.rel}/100</b></p><ul class="hint" style="margin:0;padding-left:18px">${z.relWhy.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>
  </div>`;
  $('#w2Site').onclick=()=>{ $('#q').value=z.lat.toFixed(5)+', '+z.lon.toFixed(5); goTab('site'); runSite(); };
  $('#w2Osrm').onclick=async()=>{ const b=$('#w2Osrm'); b.disabled=true; b.textContent='Rijtijden ophalen…';
    try{ const t=await osrmTable({lat:z.lat,lon:z.lon}, z.nearest.map(x=>x.s)); z.nearest.forEach((x,i)=>{ const sp=el.querySelector(`.osrm[data-i="${x.s.i}"]`); if(sp&&t[i]!=null) sp.innerHTML=`· <b>OSRM: ${Math.round(t[i])} min</b>`; }); b.textContent='Gecontroleerd met OSRM'; }
    catch(e){ b.textContent='OSRM niet bereikbaar (offline?)'; } };
}

/* ---------- kaart ---------- */
function drawMap(){ const r=W2.res; if(!W2.lay){ W2.lay=MK.layerGroup(); W2.layCells=MK.layerGroup(); W2.laySel=MK.layerGroup(); }
  W2.lay.clearLayers(); W2.layCells.clearLayers(); W2.laySel.clearLayers(); if(!r||r.err) return;
  try{ clearLayers('ret','ws','stores','gem'); }catch(e){}
  const C=cellsInit();
  const Z=filtered().sort((a,b)=>b.score-a.score).slice(0,+$('#w2Max').value||40);
  if($('#w2Cells').checked){ for(const z of Z) cellsNear(z.lat,z.lon,r.rKm,(i)=>{ if(!r.under[i]||C.pop[i]<120) return;
      MK.circleMarker([C.lat[i],C.lon[i]],{km:0.45,minZoom:10,color:'#e9531d',fillColor:'#e9531d',fillOpacity:Math.min(0.6,0.15+C.pop[i]/2500),weight:0}).addTo(W2.layCells); }); }
  if($('#w2Area').checked) for(const s of r.cover) MK.circleMarker([s.lat,s.lon],{km:r.rKm,color:TYPE_COL[s.type],fillColor:TYPE_COL[s.type],fillOpacity:0.06,weight:0.8}).addTo(W2.lay);
  for(const s of r.all) MK.circleMarker([s.lat,s.lon],s.en?{radius:6,color:'#7c3aed',weight:2.5,fillColor:'#fff',fillOpacity:1,dashArray:'3 2'}:{radius:5,color:'#fff',weight:1.5,fillColor:TYPE_COL[s.type],fillOpacity:1})
    .bindTooltip(`<b>${esc(r.R.naam)}</b>${s.en?' – <b>aangekondigd</b> ('+esc(s.en.status)+', Expertise News)':''}<br>${esc(s.addr)}, ${esc(s.city)}${s.en&&s.prec!=='adres'?'<br><i>positie op '+esc(s.prec)+'niveau</i>':''}<br>${TYPE_LBL[s.type]} – ${esc(s.why)}`).addTo(W2.lay);
  Z.forEach(z=>{ MK.circleMarker([z.lat,z.lon],{km:r.rKm,color:colScore(z.score),fillColor:colScore(z.score),fillOpacity:0.28,weight:2.5})
      .bindTooltip(`<b>${esc(zoneName(z))}</b> · score ${z.score} · betrouwb. ${z.relLbl}<br>${fmt(z.und)} onbediende inwoners · ${Math.round(z.t)} min tot dichtste winkel<br><i>Klik voor details</i>`)
      .on('click',()=>select(z,false)).addTo(W2.lay); });
  showLegend(`<b>${esc(r.R.naam)}</b><br><span class="dot" style="background:${TYPE_COL.perifeer}"></span>perifeer <span class="dot" style="background:${TYPE_COL.binnen}"></span>binnenstedelijk <span class="dot" style="background:${TYPE_COL.onbekend}"></span>onbekend<br>${r.all.some(s=>s.en)?'<span class="dot" style="background:#fff;border:2px dashed #7c3aed"></span>aangekondigd (Expertise News)<br>':''}<span class="dot" style="background:#e9531d;opacity:.7"></span>whitespot (top ${Z.length}, kleur = score) · groene/blauwe cirkel = verzorgingsgebied ± ${Math.round(r.Ts)} min`);
}
function select(z,fromList){ W2.sel=z; const r=W2.res; W2.laySel.clearLayers(); MK.marker([z.lat,z.lon]).addTo(W2.laySel);
  map.setView([z.lat,z.lon],10.5); renderDet(); renderList();
  if(innerWidth<=860){ if(fromList) view('det'); else view('det'); }
  else document.getElementById('w2Det').scrollIntoView({behavior:'smooth',block:'start'});
}
function view(v){ document.querySelectorAll('#w2Nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  if(v==='map'){ document.getElementById('map').scrollIntoView({behavior:'smooth',block:'start'}); return; }
  const t=v==='list'? document.getElementById('w2List') : document.getElementById('w2Det'); t.scrollIntoView({behavior:'smooth',block:'start'}); }

/* ---------- bediening ---------- */
function fillRet(){ const sel=$('#w2Ret'); const ids=Object.keys(D.vest||{}).filter(id=>(D.vest[id]||[]).length>=2);
  const L=ids.map(id=>({id,n:RET_BY()[id]?.naam||id,c:D.vest[id].length,v:D.vestinfo?.[id]?.volledig})).sort((a,b)=>a.n.localeCompare(b.n));
  sel.innerHTML=L.map(x=>`<option value="${esc(x.id)}">${esc(x.n)} (${x.c}${x.v?'':', onvolledig'})</option>`).join(''); sel.value=ids.includes('action')?'action':L[0]?.id; }
function fillProv(){ $('#w2Prov').insertAdjacentHTML('beforeend',Object.entries(PROVN).sort((a,b)=>a[1].localeCompare(b[1])).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')); }
const DEF={w2wP:45,w2wG:25,w2wD:15,w2wI:-1,w2gF:120,w2Ts:0,w2Pop:0};
function labels(){ const v=id=>+document.getElementById(id).value; $('#w2vP').textContent=v('w2wP'); $('#w2vG').textContent=v('w2wG'); $('#w2vD').textContent=v('w2wD');
  $('#w2vI').textContent= document.getElementById('w2wI').dataset.auto==='1'? 'auto' : v('w2wI'); $('#w2vF').textContent=nf2(v('w2gF')/100); $('#w2vT').textContent=v('w2Ts')? v('w2Ts')+' min':'auto'; $('#w2vM').textContent=v('w2Pop')? fmt(v('w2Pop')):'auto'; }
function reset(){ for(const [k,v] of Object.entries(DEF)){ const e=document.getElementById(k); if(k==='w2wI'){ e.value=15; e.dataset.auto='1'; } else e.value=v; } labels(); }
function run(){ const rid=$('#w2Ret').value, mode=$('#w2Type').value; const P=params(); if(document.getElementById('w2wI').dataset.auto==='1') P.wI=-1;
  setStatus('Whitespots berekenen…'); $('#w2Go').disabled=true;
  setTimeout(()=>{ try{ W2.res=analyse(rid,mode,P); W2.sel=null; if(W2.res&&!W2.res.err){ $('#w2IncAuto').textContent='(auto voor deze keten: '+W2.res.wIauto+')'; } renderSum(); renderList(); renderDet(); drawMap(); setStatus('Klaar'); }
    catch(e){ console.error(e); $('#w2Sum').innerHTML='<div class="card" style="color:var(--hot)">Fout bij het berekenen: '+esc(e.message)+'</div>'; setStatus('Fout'); }
    $('#w2Go').disabled=false; },30); }
function csv(){ const r=W2.res; if(!r||r.err) return; const rows=[['retailer','zone','provincie','lat','lon','score','betrouwbaarheid','rijtijd_min','onbediende_inwoners','inwoners','inw_per_km2','inkomen','motivatie']];
  filtered().forEach(z=>rows.push([r.R.naam,zoneName(z),PROVN[z.prov]||'',z.lat.toFixed(5),z.lon.toFixed(5),z.score,z.rel,Math.round(z.t),Math.round(z.und),Math.round(z.pop),Math.round(z.dens),Math.round(z.inc||0),z.mot]));
  const t=rows.map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(';')).join('\n'); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['﻿'+t],{type:'text/csv'})); a.download='whitespots_'+r.rid+'.csv'; a.click(); }
function init(){ if(!document.getElementById('ws2')) return; fillRet(); fillProv(); reset();
  document.querySelectorAll('#w2Adv input').forEach(e=>e.addEventListener('input',()=>{ if(e.id==='w2wI') e.dataset.auto='0'; labels(); }));
  $('#w2Reset').onclick=()=>{ reset(); if(W2.res) run(); };
  $('#w2Go').onclick=run; $('#w2Csv').onclick=csv;
  $('#w2Prov').onchange=$('#w2Min').onchange=()=>{ renderSum(); renderList(); drawMap(); };
  $('#w2Area').onchange=$('#w2Cells').onchange=$('#w2Max').onchange=()=>drawMap();
  const an=document.getElementById('w2Ann'); if(an) an.onchange=()=>{ if(W2.res) run(); };
  document.querySelectorAll('#w2Nav button').forEach(b=>b.onclick=()=>view(b.dataset.v));
  window.RYXX_WS2={analyse,storesOf,run,select:z=>select(z,true),get res(){return W2.res;}};
}
init();
})();
