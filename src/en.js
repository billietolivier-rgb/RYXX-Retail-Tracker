/* ---------- Expertise News: marktsignalen, tijdlijnen, aangekondigde winkels, matches met RYXX-dossiers ---------- */
(function(){
const el=document.getElementById('ensig'); if(!el){ const s=document.getElementById('en'); if(s) s.innerHTML='<h2>Marktsignalen (Expertise News)</h2><p class="hint">Niet opgenomen in deze publieke app-versie: de inhoud van Expertise News is auteursrechtelijk beschermde abonnee-informatie. De signalen staan in de RYXX Expansietracker op claude.ai.</p>'; return; }
const EN=JSON.parse(el.textContent); const ART=EN.art, EV=EN.ev;
const RANK={info:0,voorontwerp:1,aangekondigd:1,'vergunning-aangevraagd':1,'vergund-beroep':2,vergund:2,voorwaardelijk:2,bevestigd:3,verkocht:3,geopend:4,gesloten:4};
const STL={aangekondigd:'aangekondigd',voorontwerp:'voorontwerp','vergunning-aangevraagd':'vergunning aangevraagd','vergund-beroep':'vergund, in beroep',vergund:'vergund',voorwaardelijk:'voorwaardelijk akkoord',bevestigd:'bevestigd (getekend)',verkocht:'verkocht',geopend:'geopend',gesloten:'gesloten'};
const TYL={opening:'nieuwe winkel',huur:'verhuring',verhuis:'verhuizing',vervanging:'vervangende winkel',bestaand:'bestaande winkel',hernieuwing:'hernieuwing huur',sluiting:'sluiting',zoekt:'zoekt locaties',project:'project',transactie:'transactie'};
const WINKEL=new Set(['opening','huur','verhuis','vervanging']);
const COL={plan:'#7c3aed',ok:'#2e7d4f',dicht:'#8a8a8a',deal:'#1f2937'};
const colOf=e=>e.type==='sluiting'||e.status==='gesloten'?COL.dicht:e.type==='transactie'?COL.deal:RANK[e.status]>=3?COL.ok:COL.plan;
const dNL=s=>{ if(!s) return ''; const m=String(s).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/); return m?(m[3]?m[3]+'/':'')+m[2]+'/'+m[1]:s; };
const nm=e=>e.rid&&RET_BY()[e.rid]?RET_BY()[e.rid].naam:e.naam;
const src=h=>{ const a=ART[h.art]||{}; return `${esc(a.b||'')}${a.p?' p.'+a.p:''} – <i>${esc(a.t||h.art)}</i>${a.d?' ('+dNL(a.d)+')':''}`; };
const loc=e=>`${esc(e.adres?e.adres+', ':'')}${esc(e.gem||'locatie niet vermeld')}${e.prec==='gemeente'&&e.adres?' <span class="enprec">kaart: gemeenteniveau</span>':e.prec==='deelgemeente'?' <span class="enprec">kaart: deelgemeente</span>':''}`;
const sBadge=e=>`<span class="enst" style="background:${colOf(e)}">${esc(STL[e.status]||e.status)}</span>`;

/* expansieprofielen uit de bron als retailer toevoegen (geen dubbels bij herladen) */
for(const p of EN.prof||[]){ if(p.bestaand||D.retailers.some(r=>r.id===p.id)) continue;
  const a=ART[p.bron[0]]||{};
  D.retailers.push({id:p.id,naam:p.naam,sector:p.sector,kleur:p.kleur,bron:'Expertise News – '+(a.b||'')+' ('+dNL(a.d)+')',datum:(a.d||'').slice(0,4),criteria:p.criteria,locs:p.locs,ligging:p.ligging||undefined,status:'actief',
    statusnote:'Expansieprofiel bevestigd door de bron: '+p.bron.map(id=>(ART[id]||{}).t).join(' · '),enprof:true}); }

/* ---------- hulpfuncties voor de rest van de tool ---------- */
function evFor(rid){ return EV.filter(e=>e.rid===rid).sort((a,b)=>String(b.datum||'').localeCompare(String(a.datum||''))); }
// nieuwe of verhuisde winkels die nog niet in de vestigingslijst zitten
function storesFor(rid){ return EV.filter(e=>e.rid===rid&&WINKEL.has(e.type)&&e.status!=='gesloten'&&e.vref==null&&e.lat!=null&&RANK[e.status]>=1)
  .map(e=>({lat:e.lat,lon:e.lon,addr:e.adres||'(adres onbekend)',city:e.gem,prec:e.prec,en:e})); }
function closedFor(rid){ return new Set(EV.filter(e=>e.rid===rid&&e.type==='sluiting'&&e.vref!=null&&RANK[e.status]>=1).map(e=>e.vref)); }
// afgeleide prospectiehints: ≥2 nieuwe winkels in dezelfde provincie op 12 maanden (géén bevestigd zoekprofiel)
function hints(){ const by={}; const lim=new Date(Date.now()-365*864e5).toISOString().slice(0,7);
  for(const e of EV){ if(!WINKEL.has(e.type)||RANK[e.status]<3||!e.prov||String(e.datum||'')<lim) continue; const k=(e.rid||e.naam)+'|'+e.prov; (by[k]=by[k]||[]).push(e); }
  return Object.entries(by).filter(([,L])=>L.length>=2).map(([k,L])=>({naam:nm(L[0]),rid:L[0].rid,prov:L[0].prov,L})); }

/* ---------- tijdlijn per retailer ---------- */
function timeline(L){ return '<ul class="entl">'+L.map(e=>`<li><span class="end">${dNL(e.datum)||'—'}</span> ${sBadge(e)} <b>${esc(TYL[e.type]||e.type)}</b>${e.m2?' · '+fmt(e.m2)+' m²':''} · ${loc(e)}${e.timing?' · '+esc(e.timing):''}
  ${e.noot?`<div class="hint">${esc(e.noot)}</div>`:''}<div class="hint">${e.hist.map(h=>`${dNL(h.pub)}: ${esc(STL[h.status]||h.status)} – ${src(h)}`).join('<br>')}</div>${e.review?.length?`<div class="enrev">Na te kijken: ${esc(e.review.join('; '))}</div>`:''}</li>`).join('')+'</ul>'; }
const _rr=renderRet;
renderRet=function(){ _rr(); document.querySelectorAll('#retList .card[data-id]').forEach(c=>{ const L=evFor(c.dataset.id); if(!L.length) return;
  c.insertAdjacentHTML('beforeend',`<details class="enbox"><summary>Expertise News: ${L.length} signa${L.length===1?'al':'len'} · laatste ${dNL(L[0].datum)}</summary>${timeline(L)}</details>`);
  c.querySelector('.enbox').addEventListener('click',ev=>ev.stopPropagation()); }); };

/* ---------- kaart ---------- */
const lay=MK.layerGroup();
function draw(L){ lay.clearLayers(); try{ clearLayers('ret','ws','stores','gem'); }catch(e){}
  for(const e of L){ if(e.lat==null) continue; const vague=e.prec==='gemeente'||e.prec==='deelgemeente';
    MK.circleMarker([e.lat,e.lon],vague?{km:1.2,color:colOf(e),fillColor:colOf(e),fillOpacity:.08,weight:1.5,dashArray:'4 3'}:{radius:6,color:'#fff',weight:1.5,fillColor:colOf(e),fillOpacity:1})
     .bindTooltip(`<b>${esc(nm(e))}</b> – ${esc(TYL[e.type]||e.type)}<br>${esc(STL[e.status]||e.status)}${e.m2?' · '+fmt(e.m2)+' m²':''}<br>${esc(e.adres||'')} ${esc(e.gem)}${vague?'<br><i>positie op '+e.prec+'niveau</i>':''}<br>${esc((ART[e.hist[e.hist.length-1].art]||{}).b||'')}`).addTo(lay); }
  showLegend(`<b>Expertise News</b><br><span class="dot" style="background:${COL.plan}"></span>aangekondigd / vergund <span class="dot" style="background:${COL.ok}"></span>bevestigd / geopend<br><span class="dot" style="background:${COL.dicht}"></span>sluiting <span class="dot" style="background:${COL.deal}"></span>transactie · stippellijn = enkel gemeente gekend`);
  const P=L.filter(e=>e.lat!=null); if(P.length===1) map.setView([P[0].lat,P[0].lon],12); else if(P.length) map.setView([50.6,4.5],8); }

/* ---------- lijst met filters ---------- */
const $f=id=>document.getElementById(id); const PROVN=D.prov||{};
function filt(){ const t=$f('enTyp').value, p=$f('enProv').value, s=$f('enSt').value, q=($f('enQ').value||'').toLowerCase(), r=$f('enRev').checked;
  return EV.filter(e=>(!t||(t==='winkel'?WINKEL.has(e.type):e.type===t))&&(!p||e.prov===p)&&(!s||(s==='plan'?RANK[e.status]<3&&e.type!=='transactie':s==='ok'?RANK[e.status]>=3:true))&&(!r||e.review?.length||(!e.rid&&WINKEL.has(e.type)))
    &&(!q||(nm(e)+' '+e.gem+' '+(e.adres||'')+' '+(e.noot||'')+' '+(e.partijen||'')).toLowerCase().includes(q))).sort((a,b)=>String(b.datum||'').localeCompare(String(a.datum||''))||nm(a).localeCompare(nm(b))); }
function render(){ const L=filt(); const B=Object.values(EN.bronnen);
  $f('enMeta').innerHTML=`${B.length} bron${B.length===1?'':'nen'} · ${Object.keys(ART).length} artikels · ${EV.length} signalen · laatste bron ${dNL(B.map(b=>b.datum).sort().pop())}. <span class="hint">Feiten uit de bron; eigen duiding staat apart als “RYXX-duiding”.</span>`;
  $f('enList').innerHTML=(L.length?'':'<p class="hint">Geen signalen voor deze selectie.</p>')+L.slice(0,300).map(e=>`<div class="card enrow" data-id="${e.id}"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${esc(nm(e))}${e.rid?'':' <span class="enprec">niet in tracker</span>'}</b>${sBadge(e)}</div>
    <div class="hint">${esc(TYL[e.type]||e.type)}${e.m2?' · '+fmt(e.m2)+' m²':''} · ${loc(e)}${e.timing?' · '+esc(e.timing):''}${e.ligging?' · '+esc(e.ligging):''}</div>${e.noot?`<div class="hint">${esc(e.noot)}</div>`:''}
    <div class="hint">Bron: ${e.hist.map(src).join(' · ')}</div>${e.review?.length?`<div class="enrev">Na te kijken: ${esc(e.review.join('; '))}</div>`:''}</div>`).join('')+(L.length>300?'<p class="hint">Eerste 300 getoond.</p>':'');
  document.querySelectorAll('#enList .enrow').forEach(c=>c.onclick=()=>{ const e=EV.find(x=>x.id===c.dataset.id); draw([e]); if(innerWidth<=860) document.getElementById('map').scrollIntoView({behavior:'smooth'}); });
  const H=hints(); $f('enHints').innerHTML=H.length?H.map(h=>`<div class="hint">• <b style="color:var(--ink)">${esc(h.naam)}</b>: ${h.L.length} nieuwe winkels in ${esc(PROVN[h.prov]||h.prov)} (${h.L.map(e=>esc(e.gem)).join(', ')}) – <i>prospectiehint, geen bevestigd zoekprofiel</i></div>`).join(''):'<p class="hint">Nog geen provincie met twee of meer recente openingen van dezelfde keten.</p>';
  const PR=(EN.prof||[]); $f('enProf').innerHTML=PR.length?PR.map(p=>`<div class="hint">• <b style="color:var(--ink)">${esc(p.naam)}</b> (${esc(p.sector)}): ${esc(p.criteria)}${p.locs.length?' · zoekgemeenten: '+p.locs.map(l=>esc(l.plaats)).join(', '):''} – bron ${p.bron.map(id=>esc((ART[id]||{}).b||id)).join(', ')}${p.bestaand?'':' · <i>als nieuwe retailer toegevoegd</i>'}</div>`).join(''):'';
}

/* ---------- matches met RYXX-dossiers ---------- */
const num=s=>{ const m=String(s||'').replace(/\./g,'').match(/\d+/g); return m?m.map(Number).reduce((a,b)=>a+b,0):null; };
async function matches(){ const out=[]; const DS=(typeof DOS!=='undefined'?DOS:[]);
  for(const d of DS){ if(d.lat==null){ try{ const g=await geocodeOffline(d.address+', '+d.city); if(g){ d.lat=g.lat; d.lon=g.lon; } }catch(e){} } if(d.lat==null) continue;
    const peri=/retail|baan|drive|horeca|gemengd/i.test(d.type||''); const rids=new Set((d.units||[]).map(u=>u.rid).filter(Boolean));
    const free=(d.units||[]).filter(u=>!u.tenant||/vrij/i.test(u.stage||'')).map(u=>num(u.area)).filter(Boolean);
    const rows=[];
    // 1. nieuws over de eigen kandidaat-huurders
    for(const e of EV) if(e.rid&&rids.has(e.rid)&&e.type!=='bestaand'&&e.type!=='hernieuwing'){ const km=e.lat!=null?hav(d.lat,d.lon,e.lat,e.lon):null;
      rows.push({k:'huurder',e,km,txt:`Kandidaat-huurder in dit dossier${km!=null?' · '+f1(km)+' km van de site':''}`}); }
    // 2. markt rond de site (≤ 10 km)
    for(const e of EV){ if(e.lat==null||rids.has(e.rid)) continue; const km=hav(d.lat,d.lon,e.lat,e.lon); if(km<=10&&e.type!=='hernieuwing') rows.push({k:'markt',e,km,txt:f1(km)+' km van de site'}); }
    // 3. bevestigde zoekprofielen: toets criteria
    for(const e of EV){ if(e.type!=='zoekt'||RANK[e.status]<3) continue; const ok=[],no=[],mis=[];
      if(e.lat!=null){ const km=hav(d.lat,d.lon,e.lat,e.lon); if(km<=20) ok.push('zoekgemeente '+e.gem+' op '+f1(km)+' km'); else continue; } else mis.push('geen zoekgemeente in de bron');
      if(e.m2){ const f=free.find(a=>a>=e.m2*0.7&&a<=e.m2*1.5); if(f) ok.push('vrije unit '+fmt(f)+' m² past bij ±'+fmt(e.m2)+' m²'); else if(free.length) no.push('geen vrije unit rond '+fmt(e.m2)+' m² (vrij: '+free.map(fmt).join(', ')+' m²)'); else mis.push('geen vrije unit met gekende oppervlakte'); } else mis.push('gezochte oppervlakte niet vermeld');
      if(e.ligging==='centrum'&&peri) no.push('zoekt stadscentrum, dossier ligt aan een baan'); else if(e.ligging) ok.push('ligging '+e.ligging); else mis.push('gewenste ligging niet vermeld');
      if(!ok.some(x=>/^zoekgemeente|^vrije unit/.test(x))) continue; rows.push({k:'zoekt',e,ok,no,mis,txt:''}); }
    if(rows.length) out.push({d,rows:rows.sort((a,b)=>(a.k>b.k?1:-1)||(a.km??99)-(b.km??99))}); }
  return out; }
async function renderMatch(){ const M=await matches(); const lbl={huurder:'Nieuws over kandidaat-huurders',markt:'Markt rond de site (≤ 10 km)',zoekt:'Zoekprofielen uit de bron'};
  $f('enMatch').innerHTML=M.length?M.map(({d,rows})=>`<details class="card enm"><summary><b>${esc(dosLbl(d))}</b> <span class="hint">${rows.length} signa${rows.length===1?'al':'len'}</span></summary>`+
    ['huurder','zoekt','markt'].map(k=>{ const R=rows.filter(r=>r.k===k); if(!R.length) return ''; return `<div class="enmh">${lbl[k]}</div>`+R.slice(0,12).map(r=>`<div class="hint enmr">${sBadge(r.e)} <b style="color:var(--ink)">${esc(nm(r.e))}</b> – ${esc(TYL[r.e.type]||r.e.type)}${r.e.m2?' · '+fmt(r.e.m2)+' m²':''} · ${loc(r.e)}${r.txt?' · '+r.txt:''}
      ${r.ok?`<br>✔ ${r.ok.map(esc).join(' · ')}${r.no.length?'<br>✖ '+r.no.map(esc).join(' · '):''}${r.mis.length?'<br>? ontbreekt: '+r.mis.map(esc).join(' · '):''}`:''}<br>Bron: ${r.e.hist.map(src).join(' · ')}</div>`).join(''); }).join('')+`</details>`).join(''):'<p class="hint">Geen signalen rond de RYXX-dossiers.</p>'; }

function init(){ if(!$f('en')) return;
  $f('enProv').insertAdjacentHTML('beforeend',Object.entries(PROVN).sort((a,b)=>a[1].localeCompare(b[1])).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join(''));
  ['enTyp','enProv','enSt','enQ','enRev'].forEach(id=>$f(id).addEventListener('input',render));
  $f('enMap').onclick=()=>{ draw(filt()); if(innerWidth<=860) document.getElementById('map').scrollIntoView({behavior:'smooth'}); };
  refreshRetUI(); render(); renderMatch(); }
window.RYXX_EN={data:EN,evFor,storesFor,closedFor,hints,matches,draw};
init();
})();
