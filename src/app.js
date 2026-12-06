

const WEEKDAYS_SHORT=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const WEEKDAYS_LONG=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
const MONTHS=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const eur=new Intl.NumberFormat("pt-PT",{style:"currency",currency:"EUR"});
const num1=new Intl.NumberFormat("pt-PT",{maximumFractionDigits:1});
const TYPE_LABEL={out:"Saída",in:"Entrada",invest:"Investimento"};
const MEDIA_TYPES=[["livro","Livro"],["jogo","Jogo"],["filme","Filme"],["serie","Série"]];
const MEDIA_STATUS=[["doing","A decorrer"],["want","Quero"],["done","Terminado"],["dropped","Abandonado"]];
const KINDS=[["home","Casa e preparação"],["work","Trabalho / projetos"],["intern","Estágio"],["gym","Ginásio"],["rest","Descanso e leitura"],["free","Livre"]];

const state={
  db:null,config:null,routine:null,view:"hoje",
  current:{key:"",doc:null,tx:[]},
  sel:{key:"",doc:null,tx:[]},
  invest:[],weights:[],sleep:[],workouts:[],media:[],wishlist:[],
  loaded:false,formType:"out",armed:null,readOnly:false,
  mediaType:"all",exChart:"",weekStart:"",weekTx:[],reviews:[],
  drafts:{cfg:null,rt:null,wo:null},
  settingsDirty:false
};
let selUnsubs=[];
const writeQueues={};

/* ---------- helpers ---------- */
function pad(n){return String(n).padStart(2,"0")}
function monthKey(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)}
function dayKey(d){return monthKey(d)+"-"+pad(d.getDate())}
function todayKey(){return dayKey(new Date())}
function daysIn(key){const p=key.split("-").map(Number);return new Date(p[0],p[1],0).getDate()}
function shiftMonth(key,delta){const p=key.split("-").map(Number);return monthKey(new Date(p[0],p[1]-1+delta,1))}
function monthLabel(key){const p=key.split("-").map(Number);return MONTHS[p[1]-1]+" "+p[0]}
function dateOf(key,day){const p=key.split("-").map(Number);return new Date(p[0],p[1]-1,day)}
function fmtDate(s){return String(s||"").split("-").reverse().join("/")}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function nowHM(){const d=new Date();return pad(d.getHours())+":"+pad(d.getMinutes())}
function money(n){return eur.format(n||0)}
function clone(o){return JSON.parse(JSON.stringify(o==null?null:o))}
function round2(n){return Math.round(n*100)/100}
function toNum(v){const n=parseFloat(String(v).replace(",","."));return isFinite(n)?n:0}
function getPath(o,p){return p.split(".").reduce((a,k)=>a==null?a:a[k],o)}
function setPath(o,p,v){const ks=p.split(".");let a=o;for(let i=0;i<ks.length-1;i++)a=a[ks[i]];a[ks[ks.length-1]]=v}
function uid(){return Math.random().toString(36).slice(2,9)}

function toast(msg){const t=document.getElementById("toast");t.textContent=msg;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>{t.hidden=true},3200)}
function setBanner(msg){const b=document.getElementById("banner");if(msg){b.textContent=msg;b.hidden=false}else{b.hidden=true}}
function errText(e){
  const code=e&&e.code;
  if(code==="quota_exceeded")return "A base de dados está cheia. Apaga registos antigos para continuar.";
  if(code==="invalid_argument")return "Não foi possível guardar: esta conta não tem permissão para editar.";
  if(code==="resource_exhausted")return "Demasiadas alterações seguidas. Espera uns segundos e tenta de novo.";
  return "Não foi possível guardar. Verifica a ligação e tenta de novo.";
}
function ready(){if(!state.db||state.readOnly){toast("Os dados ainda não estão ligados.");return false}return true}
function queued(path,fn){
  const prev=writeQueues[path]||Promise.resolve();
  const p=prev.then(fn).then(()=>true).catch(e=>{toast(errText(e));return false});
  writeQueues[path]=p;return p;
}
function queuedSet(path,data){return queued(path,()=>state.db.doc(path).set(data))}
function queuedUpdate(path,data){return queued(path,()=>state.db.doc(path).update(data))}
function queuedDelete(path){return queued(path,()=>state.db.doc(path).delete())}

/* ---------- consistency (derived from records, no manual ticks) ---------- */
function gymDays(){return (state.config&&state.config.gymDays)||[1,2,3,4,5]}
function fixedCats(){return new Set(budget().filter(b=>b.fixed).map(b=>b.cat))}
function dayData(key){
  const fixed=fixedCats();const gym={},sleep={},spend={};
  state.workouts.forEach(w=>{if(w.month===key){const d=Number(w.date.slice(8));gym[d]=(gym[d]?gym[d]+" + ":"")+(w.name||"Treino")}});
  state.sleep.forEach(x=>{if(x.month===key)sleep[Number(x.date.slice(8))]=x.hours});
  const tx=key===state.sel.key?state.sel.tx:(key===state.current.key?state.current.tx:[]);
  tx.forEach(t=>{if(t.type==="out"&&!fixed.has(t.category)){const d=Number(String(t.date).slice(8));spend[d]=(spend[d]||0)+(Number(t.amount)||0)}});
  return {n:daysIn(key),gym,sleep,spend};
}
/* ---------- finance ---------- */
function budget(){return (state.config&&state.config.budget)||[]}
function split(){return (state.config&&state.config.householdSplit)||3}
function budgetAmount(b){return b.splitBy?round2(toNum(b.sharedTotal)/b.splitBy):toNum(b.amount)}
function sums(tx){
  const s={in:0,out:0,invest:0,byCat:{},byAsset:{}};
  tx.forEach(t=>{const a=Number(t.amount)||0;s[t.type]=(s[t.type]||0)+a;
    if(t.type==="out")s.byCat[t.category]=(s.byCat[t.category]||0)+a;
    if(t.type==="invest")s.byAsset[t.category]=(s.byAsset[t.category]||0)+a;});
  return s;
}
function categoriesFor(type){
  const c=state.config||{};
  if(type==="in")return c.incomeCategories||["Salário","Outro"];
  if(type==="invest")return c.investAssets||["Poupança"];
  return budget().map(b=>b.cat);
}
function budgetClass(spent,limit){if(!limit)return spent?"bad":"";const r=spent/limit;return r>1?"bad":(r>=.8?"warn":"")}
async function addTx(data){
  if(!ready())return false;
  try{await state.db.collection("transactions").add(data);toast(TYPE_LABEL[data.type]+" de "+money(data.amount)+" registada.");return true}
  catch(e){toast(errText(e));return false}
}

/* ---------- routine ---------- */
function blocksFor(date){
  const r=state.routine;if(!r||!r.blocks)return [];
  const wd=date.getDay();
  if(wd===6)return r.blocks.saturday||[];
  if(wd===0)return r.blocks.sunday||[];
  return r.blocks.weekday||[];
}
function inBlock(b,hm){
  if(!b.end||!b.start)return false;
  if(b.end>b.start)return hm>=b.start&&hm<b.end;
  return hm>=b.start||hm<b.end;
}
function currentAndNext(date){
  const list=blocksFor(date);const hm=nowHM();let cur=null,next=null;
  for(let i=0;i<list.length;i++){if(inBlock(list[i],hm)){cur=list[i];next=list[i+1]||null;break}}
  if(!cur)next=list.find(b=>b.start>hm)||null;
  return {cur,next};
}

/* ---------- shared bits ---------- */
function monthNav(){
  return '<div class="monthnav"><button class="btn icon" data-action="month" data-delta="-1" aria-label="Mês anterior">‹</button><strong>'+esc(monthLabel(state.sel.key))+'</strong><button class="btn icon" data-action="month" data-delta="1" aria-label="Mês seguinte">›</button></div>';
}
function delBtn(col,id,label){
  const armed=state.armed===col+"/"+id;
  return '<button class="del'+(armed?' armed':'')+'" data-action="del" data-col="'+esc(col)+'" data-id="'+esc(id)+'" aria-label="'+esc(label||"Apagar")+'">'+(armed?'Apagar?':'×')+'</button>';
}
function sharedCheck(id){
  return '<label class="check"><input type="checkbox" id="'+id+'" name="shared"> Despesa da casa: registar só a minha parte (÷'+split()+')</label>';
}
function bound(draft,path,attrs){
  const v=getPath(state.drafts[draft],path);
  return 'id="b-'+draft+'-'+path.replace(/\./g,"-")+'" data-bind="'+draft+':'+path+'" value="'+esc(v==null?"":v)+'" '+(attrs||"");
}

/* ---------- view: Hoje ---------- */
function viewHoje(){
  const today=new Date();const day=today.getDate();const tk=todayKey();
  const cn=currentAndNext(today);
  const s=sums(state.current.tx);
  const totalBudget=budget().reduce((a,b)=>a+budgetAmount(b),0);
  const left=daysIn(state.current.key)-day+1;
  const income=s.in||((state.config&&state.config.monthlyIncome)||0);
  const free=income-s.out-s.invest;
  const slept=state.sleep.find(x=>x.date===tk);
  const doing=state.media.filter(m=>m.status==="doing");

  if(state.needsSetup||state.importing)return setupCard();
  let h='<div class="pagehead"><div><p class="muted small" style="margin:0">'+esc(WEEKDAYS_LONG[today.getDay()])+'</p><h1>'+day+' de '+esc(MONTHS[today.getMonth()])+'</h1></div></div>';
  h+='<div class="grid">';
  const thisMon=mondayOf(today);const fRev=reviewFor(shiftDay(thisMon,-7));
  if(today.getDay()===0)h+='<div class="note" style="max-width:none"><strong>Hoje é dia de revisão semanal.</strong> <a href="#semana">Abrir a revisão</a> e escolher o foco da próxima semana.</div>';
  else if(fRev&&fRev.focus)h+='<div class="note" style="max-width:none"><strong>Foco desta semana:</strong> '+esc(fRev.focus)+'</div>';
  h+='<section class="card"><div class="card-head"><h2>Agora</h2><span class="muted small num">'+esc(nowHM())+'</span></div>';
  if(!state.routine)h+='<p class="empty">A carregar a rotina…</p>';
  else{
    h+=cn.cur?'<div class="now"><span class="muted small num">'+esc(cn.cur.start)+'–'+esc(cn.cur.end)+'</span><span class="label">'+esc(cn.cur.label)+'</span></div>':'<div class="now"><span class="label">Tempo livre</span></div>';
    h+=cn.next?'<div class="next">A seguir, às <span class="num">'+esc(cn.next.start)+'</span>: '+esc(cn.next.label)+'</div>':'';
  }
  h+='<a href="#rotina" class="small">Ver a rotina completa</a></section>';

  h+='<section class="card"><div class="card-head"><h2>Dinheiro este mês</h2><span class="muted small">faltam '+left+' dias</span></div>';
  h+='<div class="tiles" style="grid-template-columns:1fr 1fr"><div class="tile bad"><span class="muted small">Gasto</span><span class="v">'+money(s.out)+'</span></div><div class="tile '+(free>=0?'good':'bad')+'"><span class="muted small">Sobra '+(s.in?'':'prevista')+'</span><span class="v">'+money(free)+'</span></div></div>';
  if(totalBudget){const pct=Math.min(100,Math.round(s.out/totalBudget*100));h+='<div class="bar-row"><div class="bar-top"><span>Orçamento de gastos</span><span class="num">'+money(s.out)+' / '+money(totalBudget)+'</span></div><div class="track"><div class="fill '+budgetClass(s.out,totalBudget)+'" style="width:'+pct+'%"></div></div></div>'}
  h+='</section></div>';

  const woToday=state.workouts.filter(w=>w.date===tk);
  const fixedSet=fixedCats();
  const spentToday=state.current.tx.filter(t=>t.type==="out"&&t.date===tk&&!fixedSet.has(t.category)).reduce((a,t)=>a+(Number(t.amount)||0),0);
  const isGymDay=gymDays().indexOf(today.getDay())>=0;
  h+='<section class="card"><div class="card-head"><h2>Hoje até agora</h2><a href="#mes" class="small">Ver consistência</a></div><div class="tiles">';
  h+='<div class="tile '+(woToday.length?'good':'')+'"><span class="muted small">Treino</span><span class="v" style="font-size:16px">'+(woToday.length?esc(woToday.map(w=>w.name).join(" + ")):(isGymDay?'Por registar':'Descanso'))+'</span>'+(!woToday.length&&isGymDay?'<a href="#saude" class="small">Registar treino</a>':'')+'</div>';
  h+='<div class="tile '+(slept?(slept.hours>=7?'good':'bad'):'')+'"><span class="muted small">Sono</span><span class="v" style="font-size:16px">'+(slept?num1.format(slept.hours)+' h':'Por registar')+'</span></div>';
  h+='<div class="tile '+(spentToday?'':'good')+'"><span class="muted small">Gastos do dia (sem fixos)</span><span class="v" style="font-size:16px">'+(spentToday?money(spentToday):'Nenhum até agora')+'</span></div>';
  h+='</div></section>';

  h+='<div class="grid">';
  h+='<section class="card"><div class="card-head"><h2>Sono da última noite</h2>'+(slept?'<span class="num">'+num1.format(slept.hours)+' h</span>':'')+'</div>';
  h+='<form class="f" data-form="sleep-quick"><div class="row"><label class="fld">Horas dormidas<input id="qs-hours" name="hours" type="number" step="0.25" min="0" max="16" inputmode="decimal" required placeholder="ex.: 7,25"></label></div><div><button class="btn" type="submit">'+(slept?'Corrigir':'Guardar')+' sono</button> <span class="muted small">conta para a consistência do mês</span></div></form></section>';
  h+='<section class="card"><div class="card-head"><h2>A decorrer</h2><a href="#biblioteca" class="small">Biblioteca</a></div>';
  if(!doing.length)h+='<p class="empty">Nada marcado como a decorrer. Junta o livro ou jogo atual na Biblioteca.</p>';
  else{h+='<div class="list">';doing.slice(0,5).forEach(m=>{h+='<div class="li"><div class="main">'+esc(m.title)+(m.detail?' <span class="muted small">· '+esc(m.detail)+'</span>':'')+'</div><span class="pill invest">'+esc(mediaTypeLabel(m.type))+'</span></div>'});h+='</div>'}
  h+='</section></div>';

  h+='<section class="card"><h2>Registar gasto rápido</h2>';
  h+='<form class="f" data-form="quick"><div class="row"><label class="fld">Valor (€)<input id="q-amount" name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" required></label><label class="fld">Categoria<select id="q-cat" name="category">'+categoriesFor("out").map(c=>'<option>'+esc(c)+'</option>').join("")+'</select></label><label class="fld">Nota<input id="q-note" name="note" type="text" maxlength="80" placeholder="ex.: almoço"></label></div>'+sharedCheck("q-shared")+'<div><button class="btn primary" type="submit">Registar gasto</button> <a href="#financas" class="small" style="margin-left:8px">Entradas e investimentos</a></div></form></section>';
  return h;
}

/* ---------- view: Mês (consistência) ---------- */
function viewMes(){
  const key=state.sel.key;const dd=dayData(key);const n=dd.n;
  const today=new Date();const curKey=monthKey(today);const tday=today.getDate();
  const lastFull=key===curKey?tday-1:(key<curKey?n:0);
  const lastAny=key===curKey?tday:(key<curKey?n:0);
  const gd=gymDays();
  let gDue=0,gDone=0,sLog=0,sGood=0,nsDays=0,nsDone=0;
  for(let d=1;d<=lastAny;d++){
    const wd=dateOf(key,d).getDay();
    if(gd.indexOf(wd)>=0&&(d<=lastFull||dd.gym[d]))gDue++;
    if(dd.gym[d])gDone++;
    if(dd.sleep[d]!=null){sLog++;if(dd.sleep[d]>=7)sGood++}
    if(d<=lastFull){nsDays++;if(!dd.spend[d])nsDone++}
  }
  const bar=(label,a,b,sub)=>{const pct=b?Math.min(100,Math.round(a/b*100)):0;const cls=pct>=80?'':(pct>=50?'warn':'bad');
    return '<div class="bar-row"><div class="bar-top"><span>'+label+(sub?' <span class="muted small">'+sub+'</span>':'')+'</span><span class="num">'+a+'/'+b+(b?' · '+pct+'%':'')+'</span></div><div class="track"><div class="fill '+(b?cls:'')+'" style="width:'+pct+'%"></div></div></div>'};
  let h='<div class="pagehead"><h1>Consistência</h1>'+monthNav()+'</div>';
  h+='<section class="card"><div class="card-head"><h2>Resumo do mês</h2><span class="muted small">calculado a partir dos teus registos</span></div><div class="bars">';
  h+=bar("Treinos nos dias de ginásio",gDone,gDue);
  h+=bar("Noites com 7 h ou mais",sGood,sLog,sLog?'':'(regista o sono na aba Saúde)');
  h+=bar("Dias sem gastos",nsDone,nsDays,'(fora os gastos fixos)');
  h+='</div></section>';
  h+='<div class="gridwrap"><table class="hg"><thead><tr><th style="text-align:left;padding-left:10px">Dia</th><th scope="col">Treino</th><th scope="col">Sono</th><th scope="col">Gastos do dia</th></tr></thead><tbody>';
  for(let d=1;d<=n;d++){
    const dt=dateOf(key,d);const wd=dt.getDay();
    const isToday=key===curKey&&d===tday;const future=d>lastAny;const past=d<=lastFull;
    const gymDay=gd.indexOf(wd)>=0;
    let g;
    if(dd.gym[d])g='<span class="acell ok" title="'+esc(dd.gym[d])+'">'+esc(String(dd.gym[d]).slice(0,14))+'</span>';
    else if(future||!gymDay)g='<span class="acell none"></span>';
    else g='<span class="acell '+(past?'miss':'neutral')+'">'+(past?'–':'hoje')+'</span>';
    const sv=dd.sleep[d];
    const sl=sv!=null?'<span class="acell '+(sv>=7?'ok':'low')+'">'+num1.format(sv)+' h</span>':'<span class="acell none"></span>';
    const sp=dd.spend[d];
    let gs;
    if(sp)gs='<span class="acell neutral">'+money(sp)+'</span>';
    else if(past)gs='<span class="acell ok">0 €</span>';
    else gs='<span class="acell none"></span>';
    h+='<tr class="'+(isToday?'today ':'')+((wd===0||wd===6)?'weekend':'')+'"><td class="d"><span class="num">'+pad(d)+'</span> '+WEEKDAYS_SHORT[wd]+'</td><td>'+g+'</td><td>'+sl+'</td><td>'+gs+'</td></tr>';
  }
  h+='</tbody></table></div>';
  h+='<p class="muted small" style="margin:0">Nada aqui se marca à mão. Os treinos e o sono vêm da aba Saúde e os gastos da aba Finanças. Os gastos das categorias marcadas como fixas em Ajustes não contam para os dias sem gastos.</p>';
  return h;
}

async function postFixed(){
  if(!ready()||postFixed.busy)return;postFixed.busy=true;
  const key=state.sel.key;const today=new Date();
  const d=key===monthKey(today)?todayKey():(key<monthKey(today)?key+"-"+pad(daysIn(key)):key+"-01");
  const missing=budget().filter(b=>b.fixed&&!state.sel.tx.some(t=>t.type==="out"&&t.category===b.cat));
  let n=0;
  for(const b of missing){
    const data={type:"out",date:d,month:key,category:b.cat,amount:budgetAmount(b),note:"gasto fixo",fixedAuto:true,createdAt:new Date().toISOString()};
    if(b.splitBy){data.splitBy=b.splitBy;data.totalAmount=round2(toNum(b.sharedTotal))}
    try{await state.db.collection("transactions").add(data);n++}catch(e){toast(errText(e));break}
  }
  postFixed.busy=false;if(n)toast(n+" gastos fixos lançados em "+monthLabel(key)+".");
}

/* ---------- weekly review ---------- */
function shiftDay(k,delta){const p=k.split("-").map(Number);return dayKey(new Date(p[0],p[1]-1,p[2]+delta))}
function mondayOf(d){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());const wd=(x.getDay()+6)%7;x.setDate(x.getDate()-wd);return dayKey(x)}
let weekUnsub=null;
function setWeek(start){
  state.weekStart=start;state.weekTx=[];
  if(weekUnsub){try{weekUnsub()}catch(_){}}weekUnsub=null;
  if(state.db){weekUnsub=state.db.collection("transactions").where("date",">=",start).where("date","<=",shiftDay(start,6)).onSnapshot(s=>{state.weekTx=docsOf(s);render()},onErr)}
  render();
}
function reviewFor(start){return state.reviews.find(r=>r.id===start)}
async function saveReview(){
  if(!ready())return;const i=document.getElementById("rv-focus-"+state.weekStart);const focus=String(i&&i.value||"").trim();
  if(await queuedSet("reviews/"+state.weekStart,{weekStart:state.weekStart,focus,savedAt:new Date().toISOString()}))toast("Foco da próxima semana guardado.");
}
function viewSemana(){
  if(!state.weekStart)state.weekStart=mondayOf(new Date());
  const ws=state.weekStart,we=shiftDay(ws,6);const tk=todayKey();
  const inWeek=d=>d>=ws&&d<=we;const lastDay=tk<we?tk:we;
  const fixed=fixedCats();
  const tx=state.weekTx;
  const varOut=tx.filter(t=>t.type==="out"&&!fixed.has(t.category));
  const varSum=varOut.reduce((a,t)=>a+(Number(t.amount)||0),0);
  const fixSum=tx.filter(t=>t.type==="out"&&fixed.has(t.category)).reduce((a,t)=>a+(Number(t.amount)||0),0);
  const invSum=tx.filter(t=>t.type==="invest").reduce((a,t)=>a+(Number(t.amount)||0),0);
  const varBudgetMonth=budget().filter(b=>!b.fixed).reduce((a,b)=>a+budgetAmount(b),0);
  const weekBudget=round2(varBudgetMonth*7/daysIn(ws.slice(0,7)));
  const byCat={};varOut.forEach(t=>{byCat[t.category]=(byCat[t.category]||0)+(Number(t.amount)||0)});
  const cats=Object.keys(byCat).sort((a,b)=>byCat[b]-byCat[a]);
  const wos=state.workouts.filter(w=>inWeek(w.date)).sort((a,b)=>a.date.localeCompare(b.date));
  let due=0;for(let i=0;i<7;i++){const k=shiftDay(ws,i);if(k>lastDay)break;const dt=new Date(k+"T12:00");if(gymDays().indexOf(dt.getDay())>=0)due++}
  const sl=state.sleep.filter(x=>inWeek(x.date));const avg=sl.length?sl.reduce((a,b)=>a+b.hours,0)/sl.length:null;const shortN=sl.filter(x=>x.hours<7).length;
  const wsorted=state.weights.slice().sort((a,b)=>a.date.localeCompare(b.date));
  const before=wsorted.filter(w=>w.date<ws).pop();const endW=wsorted.filter(w=>w.date<=we).pop();
  const wDelta=before&&endW&&endW!==before?endW.kg-before.kg:null;
  let wish=0;state.wishlist.forEach(w=>(w.deposits||[]).forEach(d=>{if(inWeek(d.date))wish+=Number(d.amount)||0}));
  const ups=upNext();
  const prev=reviewFor(shiftDay(ws,-7));const cur=reviewFor(ws);
  const p1=ws.split("-"),p2=we.split("-");
  let h='<div class="pagehead"><div><p class="muted small" style="margin:0">Revisão semanal</p><h1>'+(+p1[2])+' '+MONTHS[+p1[1]-1].slice(0,3)+' – '+(+p2[2])+' '+MONTHS[+p2[1]-1].slice(0,3)+'</h1></div><div class="monthnav"><button class="btn icon" data-action="week" data-delta="-1" aria-label="Semana anterior">‹</button><button class="btn icon" data-action="week" data-delta="1" aria-label="Semana seguinte">›</button></div></div>';
  if(prev&&prev.focus)h+='<div class="note"><strong>O teu foco para esta semana era:</strong> '+esc(prev.focus)+'</div>';
  const pct=weekBudget?Math.min(100,Math.round(varSum/weekBudget*100)):0;
  h+='<div class="tiles"><div class="tile '+(varSum>weekBudget?'bad':'good')+'"><span class="muted small">Gastos variáveis</span><span class="v">'+money(varSum)+'</span><span class="muted small">ritmo da semana: '+money(weekBudget)+'</span></div>';
  h+='<div class="tile '+(due&&wos.length>=due?'good':(due?'bad':''))+'"><span class="muted small">Treinos</span><span class="v">'+wos.length+' / '+due+'</span></div>';
  h+='<div class="tile '+(avg==null?'':(avg>=7?'good':'bad'))+'"><span class="muted small">Sono médio</span><span class="v">'+(avg==null?'–':num1.format(avg)+' h')+'</span>'+(sl.length?'<span class="muted small">'+shortN+' noite'+(shortN===1?'':'s')+' abaixo de 7 h</span>':'<span class="muted small">sem registos</span>')+'</div>';
  h+='<div class="tile '+(wDelta==null?'':(wDelta<=0?'good':'bad'))+'"><span class="muted small">Peso</span><span class="v">'+(endW?num1.format(endW.kg)+' kg':'–')+'</span>'+(wDelta!=null?'<span class="muted small">'+(wDelta>0?'+':'')+num1.format(wDelta)+' kg na semana</span>':'')+'</div></div>';
  h+='<div class="grid">';
  h+='<section class="card"><div class="card-head"><h2>Dinheiro</h2></div><div class="bar-row"><div class="bar-top"><span>Variáveis face ao ritmo</span><span class="num">'+money(varSum)+' / '+money(weekBudget)+'</span></div><div class="track"><div class="fill '+budgetClass(varSum,weekBudget)+'" style="width:'+pct+'%"></div></div></div>';
  if(cats.length)h+='<div class="list">'+cats.slice(0,5).map(c=>'<div class="li"><div class="main">'+esc(c)+'</div><span class="num">'+money(byCat[c])+'</span></div>').join("")+'</div>';
  else h+='<p class="empty">Sem gastos variáveis registados nesta semana.</p>';
  h+='<p class="muted small" style="margin:0">Fixos: '+money(fixSum)+' · investido: '+money(invSum)+' · wishlist: '+money(wish)+'</p></section>';
  h+='<section class="card"><div class="card-head"><h2>Treino</h2></div>';
  if(wos.length)h+='<div class="list">'+wos.map(w=>'<div class="li"><div class="main">'+esc(w.name||"Treino")+'</div><span class="muted small num">'+WEEKDAYS_SHORT[new Date(w.date+"T12:00").getDay()]+' '+esc(fmtDate(w.date).slice(0,5))+'</span></div>').join("")+'</div>';
  else h+='<p class="empty">Nenhum treino registado nesta semana.</p>';
  if(ups.length)h+='<div><h3 style="margin-bottom:4px">Sobe a carga no próximo treino</h3><div class="list">'+ups.map(u=>'<div class="li"><div class="main">'+esc(u.name)+' <span class="muted small">· Dia '+u.day+'</span></div><span class="num" style="color:var(--good)">'+num1.format(u.kg)+' kg</span></div>').join("")+'</div></div>';
  h+='</section></div>';
  h+='<section class="card"><h2>Foco para a próxima semana</h2><p class="muted small" style="margin:0">Uma só coisa, concreta. Vais vê-la na aba Hoje durante a semana.</p><div class="row"><label class="fld" style="grid-column:1/-1">Foco<input id="rv-focus-'+ws+'" type="text" maxlength="140" placeholder="ex.: não falhar o treino de pernas" value="'+esc(cur&&cur.focus||"")+'"></label></div><div><button class="btn primary" data-action="save-review">Guardar foco</button></div></section>';
  return h;
}

/* ---------- wishlist ---------- */
function wishSaved(w){return (w.deposits||[]).reduce((a,d)=>a+(Number(d.amount)||0),0)}
function wishMonthly(){return state.wishlist.filter(w=>!w.bought).reduce((a,w)=>a+(Number(w.monthly)||0),0)}
function wishReservedIn(key){let t=0;state.wishlist.forEach(w=>(w.deposits||[]).forEach(d=>{if(d.month===key)t+=Number(d.amount)||0}));return t}
function addDeposit(id,amount){
  const w=state.wishlist.find(x=>x.id===id);if(!w||!ready())return;
  amount=round2(amount);if(!(amount>0)){toast("Indica um valor maior que zero.");return}
  const tk=todayKey();const deps=(w.deposits||[]).slice();deps.push({date:tk,month:tk.slice(0,7),amount});
  queuedUpdate("wishlist/"+id,{deposits:deps}).then(ok=>{if(ok)toast(money(amount)+" reservados para «"+w.name+"».")});
}
function viewWishlist(){
  const curKey=monthKey(new Date());
  const open=state.wishlist.filter(w=>!w.bought).sort((a,b)=>(a.order||0)-(b.order||0)||String(a.createdAt||"").localeCompare(String(b.createdAt||"")));
  const bought=state.wishlist.filter(w=>w.bought);
  const totalSaved=open.reduce((a,w)=>a+wishSaved(w),0);
  let h='<section class="card"><div class="card-head"><h2>Wishlist</h2><span class="muted small">reservado: <span class="num">'+money(totalSaved)+'</span> · por mês: <span class="num">'+money(wishMonthly())+'</span></span></div>';
  if(!open.length)h+='<p class="empty">Ainda não tens nada na wishlist. Junta abaixo a próxima grande compra.</p>';
  else{h+='<div class="media">';
    open.forEach(w=>{
      const saved=wishSaved(w),price=Number(w.price)||0,remain=Math.max(0,price-saved),pct=price?Math.min(100,Math.round(saved/price*100)):0;
      const monthly=Number(w.monthly)||0;const months=monthly>0&&remain>0?Math.ceil(remain/monthly):null;
      const doneThisMonth=(w.deposits||[]).some(d=>d.month===curKey);
      h+='<div class="mcard" style="border-left-color:var(--calm)"><div class="mrow"><span class="title">'+esc(w.name)+'</span>'+delBtn("wishlist",w.id,"Apagar "+w.name)+'</div>';
      if(w.note)h+='<div class="muted small">'+esc(w.note)+'</div>';
      h+='<div class="bar-row"><div class="bar-top"><span class="num">'+money(saved)+' / '+money(price)+'</span><span class="num">'+pct+'%</span></div><div class="track"><div class="fill accent" style="width:'+pct+'%"></div></div></div>';
      h+='<div class="muted small">'+(remain<=0?'<strong style="color:var(--good)">Já tens o dinheiro todo.</strong>':(months?'Faltam '+money(remain)+' · com '+money(monthly)+'/mês chegas lá em <strong>'+esc(monthLabel(shiftMonth(curKey,months)))+'</strong>':'Faltam '+money(remain)+' · define quanto reservas por mês'))+'</div>';
      h+='<div class="mrow">';
      if(remain>0&&monthly>0)h+=doneThisMonth?'<span class="pill in">Reservado este mês</span>':'<button class="btn primary" data-action="wish-dep" data-id="'+esc(w.id)+'">Reservar '+money(Math.min(monthly,remain))+'</button>';
      h+='<span style="display:flex;gap:6px;align-items:center"><input type="number" step="0.01" min="0" inputmode="decimal" id="wd-'+esc(w.id)+'" placeholder="Outro valor" style="width:110px;border:1px solid var(--line);background:var(--bg);border-radius:8px;padding:6px 8px;color:var(--ink)"><button class="btn" data-action="wish-dep-custom" data-id="'+esc(w.id)+'">+</button></span></div>';
      h+='<div class="mrow"><label class="small muted" style="display:flex;gap:6px;align-items:center">Por mês <input type="number" step="1" min="0" value="'+esc(monthly||"")+'" data-wish-monthly="'+esc(w.id)+'" style="width:80px;border:1px solid var(--line);background:var(--bg);border-radius:8px;padding:4px 6px;color:var(--ink)"> €</label>';
      h+='<span style="display:flex;gap:6px">'+((w.deposits||[]).length?'<button class="btn icon small" data-action="wish-undo" data-id="'+esc(w.id)+'">Desfazer última</button>':'')+'<button class="btn icon small" data-action="wish-bought" data-id="'+esc(w.id)+'">Comprei</button></span></div>';
      h+='</div>'});
    h+='</div>'}
  h+='<form class="f" data-form="wish"><div class="row"><label class="fld" style="grid-column:span 2">O que queres comprar<input id="wi-name" name="name" type="text" maxlength="80" required></label><label class="fld">Preço (€)<input id="wi-price" name="price" type="number" step="0.01" min="1" inputmode="decimal" required></label><label class="fld">Reservar por mês (€)<input id="wi-monthly" name="monthly" type="number" step="1" min="0" inputmode="numeric"></label></div><div><button class="btn" type="submit">Adicionar à wishlist</button></div></form>';
  if(bought.length)h+='<div class="muted small">Já comprado: '+bought.map(w=>esc(w.name)+' ('+money(Number(w.price)||0)+')').join(" · ")+'</div>';
  return h+'</section>';
}

/* ---------- view: Finanças ---------- */
function viewFinancas(){
  const key=state.sel.key;
  const tx=state.sel.tx.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")||(b.createdAt||"").localeCompare(a.createdAt||""));
  const s=sums(tx);const free=s.in-s.out-s.invest;
  const target=(state.config&&state.config.savingsTarget)||0;
  const today=new Date();
  const defDate=key===monthKey(today)?dayKey(today):key+"-01";
  let h='<div class="pagehead"><h1>Finanças</h1>'+monthNav()+'</div>';
  h+='<div class="tiles"><div class="tile good"><span class="muted small">Entradas</span><span class="v">'+money(s.in)+'</span></div><div class="tile bad"><span class="muted small">Saídas</span><span class="v">'+money(s.out)+'</span></div><div class="tile calm"><span class="muted small">Investido / poupado</span><span class="v">'+money(s.invest)+'</span>'+(target?'<span class="muted small">meta '+money(target)+'</span>':'')+'</div><div class="tile accent"><span class="muted small">Sobra na conta</span><span class="v">'+money(free)+'</span>'+(wishReservedIn(key)?'<span class="muted small">'+money(wishReservedIn(key))+' reservados para a wishlist</span>':'')+'</div></div>';

  const missingFixed=budget().filter(b=>b.fixed&&!state.sel.tx.some(t=>t.type==="out"&&t.category===b.cat));
  if(missingFixed.length){const tot=missingFixed.reduce((a,b)=>a+budgetAmount(b),0);
    h+='<section class="card" style="border-color:var(--accent)"><div class="card-head"><h2>Gastos fixos de '+esc(MONTHS[Number(key.slice(5))-1])+'</h2><span class="num">'+money(tot)+'</span></div><p class="muted small" style="margin:0">Faltam lançar: '+missingFixed.map(b=>esc(b.cat)+' ('+money(budgetAmount(b))+')').join(" · ")+'. Se algum valor mudou este mês (o terreno depende do câmbio), lança e depois corrige esse movimento.</p><div><button class="btn primary" data-action="post-fixed">Lançar '+missingFixed.length+' gastos fixos</button></div></section>';
  }
  h+='<div class="grid">';
  h+='<section class="card"><div class="card-head"><h2>Orçamento por categoria</h2><a href="#ajustes" class="small">Editar</a></div><div class="bars">';
  if(!budget().length)h+='<p class="empty">A carregar o orçamento…</p>';
  budget().forEach(b=>{const lim=budgetAmount(b);const sp=s.byCat[b.cat]||0;const pct=lim?Math.min(100,Math.round(sp/lim*100)):(sp?100:0);
    h+='<div class="bar-row"><div class="bar-top"><span>'+esc(b.cat)+(b.splitBy?' <span class="muted small">(÷'+b.splitBy+')</span>':'')+'</span><span class="num">'+money(sp)+' / '+money(lim)+'</span></div><div class="track"><div class="fill '+budgetClass(sp,lim)+'" style="width:'+pct+'%"></div></div></div>'});
  if(target){const pct=Math.min(100,Math.round(s.invest/target*100));h+='<div class="bar-row"><div class="bar-top"><strong>Meta de poupança e investimento</strong><span class="num">'+money(s.invest)+' / '+money(target)+'</span></div><div class="track"><div class="fill accent" style="width:'+pct+'%"></div></div></div>'}
  h+='</div></section>';

  const t=state.formType;
  h+='<section class="card"><h2>Novo registo</h2><form class="f" data-form="tx">';
  h+='<div class="seg" role="group" aria-label="Tipo">'+["out","in","invest"].map(x=>'<button type="button" data-action="ftype" data-type="'+x+'" aria-pressed="'+(t===x)+'">'+TYPE_LABEL[x]+'</button>').join("")+'</div>';
  h+='<div class="row"><label class="fld">Data<input id="f-date" name="date" type="date" value="'+defDate+'" required></label><label class="fld">Valor (€)<input id="f-amount" name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" required></label></div>';
  h+='<div class="row"><label class="fld">'+(t==="invest"?"Onde":"Categoria")+'<select id="f-cat-'+t+'" name="category">'+categoriesFor(t).map(c=>'<option>'+esc(c)+'</option>').join("")+'</select></label><label class="fld">Nota<input id="f-note" name="note" type="text" maxlength="80"></label></div>';
  if(t==="out")h+=sharedCheck("f-shared");
  h+='<div><button class="btn primary" type="submit">Registar '+TYPE_LABEL[t].toLowerCase()+'</button></div></form></section>';
  h+='</div>';
  h+=viewWishlist();

  h+='<section class="card"><div class="card-head"><h2>Movimentos de '+esc(MONTHS[Number(key.split("-")[1])-1])+'</h2><span class="muted small">'+tx.length+' registos</span></div>';
  if(!tx.length)h+='<p class="empty">Ainda não há movimentos neste mês. Começa por registar o salário em Entrada.</p>';
  else{h+='<div class="txlist">';
    tx.forEach(x=>{
      h+='<div class="tx"><span class="pill '+esc(x.type)+'">'+esc(TYPE_LABEL[x.type]||x.type)+'</span><div class="desc"><div>'+esc(x.category)+(x.note?' <span class="muted">· '+esc(x.note)+'</span>':'')+'</div><div class="muted small num">'+esc(fmtDate(x.date))+(x.splitBy?' · total '+money(x.totalAmount)+' ÷ '+x.splitBy:'')+'</div></div><span class="num">'+(x.type==="in"?"+":"−")+money(x.amount)+'</span>'+delBtn("transactions",x.id,"Apagar movimento")+'</div>'});
    h+='</div>'}
  h+='</section>';

  const all=sums(state.invest);const assets=Object.keys(all.byAsset).sort((a,b)=>all.byAsset[b]-all.byAsset[a]);
  const total=all.invest||0;
  h+='<section class="card"><div class="card-head"><h2>Investimentos acumulados</h2><span class="num">'+money(total)+'</span></div>';
  if(!assets.length)h+='<p class="empty">Quando registares um investimento, aparece aqui o total por destino desde o início.</p>';
  else{h+='<div class="bars">';assets.forEach(a=>{const v=all.byAsset[a];const pct=total?Math.round(v/total*100):0;
    h+='<div class="bar-row"><div class="bar-top"><span>'+esc(a)+'</span><span class="num">'+money(v)+' · '+pct+'%</span></div><div class="track"><div class="fill accent" style="width:'+pct+'%"></div></div></div>'});h+='</div>'}
  h+='</section>';
  return h;
}

/* ---------- view: Saúde ---------- */
function weightChart(list,emptyOne,emptyNone,aria){
  const pts=list.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-90);
  if(pts.length<2)return '<p class="empty">'+(pts.length?(emptyOne||'Regista mais um peso para ver o gráfico.'):(emptyNone||'Ainda sem pesos registados.'))+'</p>';
  const W=600,H=190,L=44,R=14,T=14,B=26;
  const ys=pts.map(p=>p.kg);let lo=Math.floor(Math.min.apply(null,ys)-1),hi=Math.ceil(Math.max.apply(null,ys)+1);if(hi-lo<2)hi=lo+2;
  const t0=new Date(pts[0].date).getTime(),t1=new Date(pts[pts.length-1].date).getTime();const span=Math.max(1,t1-t0);
  const x=d=>L+(new Date(d).getTime()-t0)/span*(W-L-R);const y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
  const line=pts.map((p,i)=>(i?'L':'M')+x(p.date).toFixed(1)+' '+y(p.kg).toFixed(1)).join(' ');
  const area=line+' L'+x(pts[pts.length-1].date).toFixed(1)+' '+(H-B)+' L'+x(pts[0].date).toFixed(1)+' '+(H-B)+' Z';
  const mid=(lo+hi)/2;const last=pts[pts.length-1];
  let s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(aria||"Evolução do peso")+'">';
  [hi,mid,lo].forEach(v=>{s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" style="stroke:var(--line)" stroke-width="1"/><text x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+num1.format(v)+'</text>'});
  s+='<path d="'+area+'" style="fill:var(--accent-soft)"/><path d="'+line+'" fill="none" style="stroke:var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>';
  s+='<circle cx="'+x(last.date)+'" cy="'+y(last.kg)+'" r="4.5" style="fill:var(--accent)"/>';
  s+='<text x="'+L+'" y="'+(H-6)+'">'+esc(fmtDate(pts[0].date).slice(0,5))+'</text><text x="'+(W-R)+'" y="'+(H-6)+'" text-anchor="end">'+esc(fmtDate(last.date).slice(0,5))+'</text>';
  return s+'</svg>';
}
function sleepChart(key){
  const n=daysIn(key);const by={};state.sleep.forEach(x=>{if(x.month===key)by[Number(x.date.slice(8,10))]=x.hours});
  const W=600,H=150,L=28,R=6,T=10,B=22,max=10;const bw=(W-L-R)/n;
  const y=v=>T+(max-v)/max*(H-T-B);
  let s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Horas de sono por dia">';
  [0,5,7,10].forEach(v=>{s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" style="stroke:'+(v===7?'var(--good)':'var(--line)')+'" stroke-width="1"'+(v===7?' stroke-dasharray="4 3"':'')+'/><text x="'+(L-5)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>'});
  for(let d=1;d<=n;d++){const v=by[d];if(v==null)continue;const bh=y(0)-y(Math.min(v,max));
    s+='<rect x="'+(L+(d-1)*bw+1.5).toFixed(1)+'" y="'+y(Math.min(v,max)).toFixed(1)+'" width="'+Math.max(2,bw-3).toFixed(1)+'" height="'+bh.toFixed(1)+'" rx="2" style="fill:'+(v>=7?'var(--good)':'var(--warn)')+'"><title>Dia '+d+': '+num1.format(v)+' h</title></rect>'}
  [1,10,20,n].forEach(d=>{s+='<text x="'+(L+(d-0.5)*bw).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle">'+d+'</text>'});
  return s+'</svg>';
}
function plan(){return (state.config&&state.config.workoutPlan)||[]}
function lastKg(name){
  const key=String(name||"").trim().toLowerCase();if(!key)return "";
  const ws=state.workouts.slice().sort((a,b)=>b.date.localeCompare(a.date));
  for(const w of ws){const e=(w.exercises||[]).find(x=>String(x.name||"").trim().toLowerCase()===key);if(e&&e.kg)return e.kg}
  return "";
}
function nextPlanDay(){
  const p=plan();if(!p.length)return -1;
  const last=state.workouts.filter(w=>w.planDay).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||"").localeCompare(a.createdAt||""))[0];
  return last?(last.planDay%p.length):0;
}
function parseTarget(t){const m=String(t||"").match(/(\d+)\s*[–-]\s*(\d+)/);if(m)return {lo:+m[1],hi:+m[2]};const s=String(t||"").match(/\d+/);return s?{lo:+s[0],hi:+s[0]}:null}
function lastEntry(name){
  const key=String(name||"").trim().toLowerCase();if(!key)return null;
  const ws=state.workouts.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||"").localeCompare(a.createdAt||""));
  for(const w of ws){const e=(w.exercises||[]).find(x=>String(x.name||"").trim().toLowerCase()===key);if(e)return Object.assign({date:w.date},e)}
  return null;
}
/* double progression: top of the rep range on all planned sets -> +2.5 kg */
function suggestFor(pe){
  const last=lastEntry(pe.name);if(!last)return {kg:"",hint:"",up:false};
  const t=parseTarget(pe.reps);const kg=Number(last.kg)||0;
  const did=(last.sets||"?")+"×"+(last.reps||"?")+(kg?" @ "+num1.format(kg)+" kg":"");
  if(t&&kg>0&&Number(last.reps)>=t.hi&&Number(last.sets)>=Number(pe.sets||0))return {kg:kg+2.5,hint:"Sobe a carga: da última vez fizeste "+did,up:true};
  return {kg:kg||"",hint:"Última vez: "+did,up:false};
}
function upNext(){
  /* exercises whose last session reached the top of the plan range */
  const out=[];plan().forEach((d,i)=>(d.exercises||[]).forEach(pe=>{const s=suggestFor(pe);if(s.up)out.push({day:i+1,dayName:d.name,name:pe.name,kg:s.kg})}));return out;
}
function loadPlanDay(i){
  const d=plan()[i];if(!d)return;
  state.drafts.wo={date:todayKey(),name:"Dia "+(i+1)+" · "+d.name,planDay:i+1,durationMin:"",note:"",
    exercises:(d.exercises||[]).map(e=>{const s=suggestFor(e);return {name:e.name,sets:e.sets||"",reps:"",target:e.reps||"",kg:s.kg,hint:s.hint,up:s.up}})};
  render();
}
function workoutDraft(){
  if(!state.drafts.wo)state.drafts.wo={date:todayKey(),name:"",durationMin:"",note:"",exercises:[{name:"",sets:"",reps:"",kg:""}]};
  return state.drafts.wo;
}
function viewSaude(){
  const key=state.sel.key;
  const ws=state.weights.slice().sort((a,b)=>b.date.localeCompare(a.date));
  const cur=ws[0];
  const ago=new Date();ago.setDate(ago.getDate()-30);const agoKey=dayKey(ago);
  const old=ws.find(w=>w.date<=agoKey)||ws[ws.length-1];
  const delta=cur&&old&&old!==cur?cur.kg-old.kg:null;
  const monthWo=state.workouts.filter(w=>w.month===key).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||"").localeCompare(a.createdAt||""));
  const monthSleep=state.sleep.filter(x=>x.month===key);
  const avgSleep=monthSleep.length?monthSleep.reduce((a,b)=>a+b.hours,0)/monthSleep.length:null;
  const wo=workoutDraft();
  const names=[...new Set(state.workouts.map(w=>w.name).filter(Boolean))];

  let h='<div class="pagehead"><h1>Saúde e ginásio</h1>'+monthNav()+'</div>';
  h+='<div class="tiles"><div class="tile accent"><span class="muted small">Peso atual</span><span class="v">'+(cur?num1.format(cur.kg)+' kg':'–')+'</span>'+(cur?'<span class="muted small">'+esc(fmtDate(cur.date))+'</span>':'')+'</div>';
  h+='<div class="tile '+(delta==null?'':(delta<=0?'good':'bad'))+'"><span class="muted small">Variação ~30 dias</span><span class="v">'+(delta==null?'–':(delta>0?'+':'')+num1.format(delta)+' kg')+'</span></div>';
  h+='<div class="tile good"><span class="muted small">Treinos em '+esc(MONTHS[Number(key.slice(5))-1])+'</span><span class="v">'+monthWo.length+'</span></div>';
  h+='<div class="tile calm"><span class="muted small">Sono médio</span><span class="v">'+(avgSleep==null?'–':num1.format(avgSleep)+' h')+'</span>'+(monthSleep.length?'<span class="muted small">'+monthSleep.length+' noites registadas</span>':'')+'</div></div>';

  h+='<div class="grid">';
  h+='<section class="card"><div class="card-head"><h2>Peso</h2></div>'+weightChart(state.weights);
  h+='<form class="f" data-form="weight"><div class="row"><label class="fld">Data<input id="w-date" name="date" type="date" value="'+todayKey()+'" required></label><label class="fld">Peso (kg)<input id="w-kg" name="kg" type="number" step="0.1" min="30" max="250" inputmode="decimal" required></label></div><div><button class="btn primary" type="submit">Guardar peso</button> <span class="muted small">pesa-te de manhã, em jejum</span></div></form>';
  if(ws.length){h+='<div class="list">';ws.slice(0,5).forEach(w=>{h+='<div class="li"><div class="main num">'+esc(fmtDate(w.date))+' · '+num1.format(w.kg)+' kg</div>'+delBtn("weights",w.id,"Apagar peso")+'</div>'});h+='</div>'}
  h+='</section>';

  h+='<section class="card"><div class="card-head"><h2>Sono</h2><span class="muted small">linha a tracejado = 7 h</span></div>'+sleepChart(key);
  h+='<form class="f" data-form="sleep"><div class="row"><label class="fld">Manhã em que acordaste<input id="s-date" name="date" type="date" value="'+todayKey()+'" required></label><label class="fld">Horas dormidas<input id="s-hours" name="hours" type="number" step="0.25" min="0" max="16" inputmode="decimal" required></label></div><div><button class="btn primary" type="submit">Guardar sono</button></div></form></section>';
  h+='</div>';

  h+='<section class="card"><div class="card-head"><h2>Registar treino</h2><span class="muted small">conta para a consistência do mês</span></div>';
  const pl=plan();
  if(pl.length){const nx=nextPlanDay();
    h+='<div class="ed"><span class="muted small">Escolhe o dia do plano para preencher o treino'+(nx>=0?' · o próximo é o <strong>Dia '+(nx+1)+'</strong>':'')+'</span><div class="subtabs">'+pl.map((d,i)=>'<button type="button" data-action="plan-day" data-i="'+i+'" aria-pressed="'+(wo.planDay===i+1)+'"'+(i===nx&&wo.planDay!==i+1?' style="border-color:var(--accent);color:var(--accent)"':'')+'>Dia '+(i+1)+' · '+esc(d.name)+'</button>').join("")+'</div></div>';
  }else h+='<p class="muted small" style="margin:0">Cria o teu plano de treino em <a href="#ajustes">Ajustes</a> para preencher os treinos com um clique.</p>';
  h+='<form class="f" data-form="workout"><div class="row"><label class="fld">Data<input type="date" '+bound("wo","date","required")+'></label><label class="fld">Treino<input type="text" list="wo-names" maxlength="60" placeholder="ex.: Peito e tríceps" '+bound("wo","name","data-prefill=\"1\" required")+'></label><label class="fld">Duração (min)<input type="number" min="0" max="300" inputmode="numeric" '+bound("wo","durationMin")+'></label></div>';
  h+='<datalist id="wo-names">'+names.map(n=>'<option value="'+esc(n)+'"></option>').join("")+'</datalist>';
  h+='<div class="ex-head"><span>Exercício</span><span>Séries</span><span>Reps</span><span>Kg</span><span></span></div>';
  wo.exercises.forEach((e,i)=>{h+='<div class="ex-row"><input type="text" maxlength="60" aria-label="Exercício '+(i+1)+'" placeholder="exercício" '+bound("wo","exercises."+i+".name")+'><input type="number" min="0" inputmode="numeric" aria-label="Séries" placeholder="séries" '+bound("wo","exercises."+i+".sets")+'><input type="number" min="0" inputmode="numeric" aria-label="Repetições" placeholder="'+esc(e.target||"")+'" '+bound("wo","exercises."+i+".reps")+'><input type="number" min="0" step="0.5" inputmode="decimal" aria-label="Carga em kg" placeholder="kg" '+bound("wo","exercises."+i+".kg")+'><button type="button" class="del" data-action="rm-ex" data-i="'+i+'" aria-label="Remover exercício">×</button></div>'+(e.hint?'<div class="ex-sum" style="margin-top:-4px;'+(e.up?'color:var(--good);font-weight:600':'')+'">'+(e.up?'↑ ':'')+esc(e.hint)+'</div>':'')});
  h+='<div><button type="button" class="btn" data-action="add-ex">Adicionar exercício</button></div>';
  h+='<label class="fld">Nota<input type="text" maxlength="120" placeholder="ex.: subi a carga no supino" '+bound("wo","note")+'></label>';
  h+='<div><button class="btn primary" type="submit">Guardar treino</button> <span class="muted small">Ao escolher um treino que já fizeste, os exercícios são copiados do último.</span></div></form></section>';

  const exNames=[...new Set(state.workouts.flatMap(w=>(w.exercises||[]).filter(e=>e.kg).map(e=>e.name)))].sort((a,b)=>a.localeCompare(b,"pt"));
  if(exNames.length){
    const sel=exNames.indexOf(state.exChart)>=0?state.exChart:exNames[0];
    const pts=[];state.workouts.forEach(w=>{const e=(w.exercises||[]).find(x=>x.name===sel&&x.kg);if(e)pts.push({date:w.date,kg:Number(e.kg)})});
    const byDate={};pts.forEach(x=>{byDate[x.date]=Math.max(byDate[x.date]||0,x.kg)});
    const series=Object.keys(byDate).map(d=>({date:d,kg:byDate[d]}));
    const best=series.reduce((a,b)=>Math.max(a,b.kg),0);
    h+='<section class="card"><div class="card-head"><h2>Evolução por exercício</h2><span class="muted small">recorde: <span class="num">'+num1.format(best)+' kg</span></span></div><label class="fld">Exercício<select data-exchart="1" id="ex-chart">'+exNames.map(n=>'<option'+(n===sel?' selected':'')+'>'+esc(n)+'</option>').join("")+'</select></label>'+weightChart(series,"Só há um treino com este exercício. O gráfico aparece a partir do segundo.","Sem registos.","Evolução da carga em "+sel)+'</section>';
  }
  h+='<section class="card"><div class="card-head"><h2>Treinos de '+esc(MONTHS[Number(key.slice(5))-1])+'</h2><span class="muted small">'+monthWo.length+' treinos</span></div>';
  if(!monthWo.length)h+='<p class="empty">Sem treinos registados neste mês.</p>';
  else{h+='<div class="list">';monthWo.forEach(w=>{
    const ex=(w.exercises||[]).map(e=>esc(e.name)+(e.sets||e.reps?' '+(e.sets||'?')+'×'+(e.reps||'?'):'')+(e.kg?' @ '+num1.format(e.kg)+' kg':'')).join(' · ');
    h+='<div class="li"><div class="main"><div><strong>'+esc(w.name||"Treino")+'</strong> <span class="muted small num">'+esc(fmtDate(w.date))+(w.durationMin?' · '+esc(w.durationMin)+' min':'')+'</span></div>'+(ex?'<div class="ex-sum">'+ex+'</div>':'')+(w.note?'<div class="ex-sum">'+esc(w.note)+'</div>':'')+'</div>'+delBtn("workouts",w.id,"Apagar treino")+'</div>'});h+='</div>'}
  h+='</section>';
  return h;
}

/* ---------- view: Biblioteca ---------- */
function mediaTypeLabel(t){const f=MEDIA_TYPES.find(x=>x[0]===t);return f?f[1]:t}
function viewBiblioteca(){
  const year=String(new Date().getFullYear());
  const doneYear=state.media.filter(m=>m.status==="done"&&String(m.finishedAt||"").slice(0,4)===year);
  const count=t=>doneYear.filter(m=>m.type===t).length;
  const filt=state.mediaType;
  const items=state.media.filter(m=>filt==="all"||m.type===filt);
  let h='<div class="pagehead"><h1>Biblioteca</h1></div>';
  h+='<div class="tiles">'+MEDIA_TYPES.map(([k,l])=>'<div class="tile '+({livro:"",jogo:"accent",filme:"bad",serie:"calm"}[k])+'"'+(k==="livro"?' style="border-top:3px solid var(--warn)"':'')+'><span class="muted small">'+l+'s terminados em '+year+'</span><span class="v">'+count(k)+'</span></div>').join("")+'</div>';
  h+='<section class="card"><h2>Adicionar</h2><form class="f" data-form="media"><div class="row"><label class="fld">Tipo<select id="m-type" name="type">'+MEDIA_TYPES.map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join("")+'</select></label><label class="fld" style="grid-column:span 2">Título<input id="m-title" name="title" type="text" maxlength="100" required></label></div><div class="row"><label class="fld">Autor, plataforma ou onde ver<input id="m-detail" name="detail" type="text" maxlength="80"></label><label class="fld">Estado<select id="m-status" name="status">'+MEDIA_STATUS.map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join("")+'</select></label></div><div><button class="btn primary" type="submit">Adicionar</button></div></form></section>';
  h+='<div class="subtabs" role="group" aria-label="Filtrar por tipo">'+[["all","Tudo"]].concat(MEDIA_TYPES.map(([k,l])=>[k,l+"s"])).map(([k,l])=>'<button data-action="mtype" data-type="'+k+'" aria-pressed="'+(filt===k)+'">'+l+'</button>').join("")+'</div>';
  if(!items.length){h+='<p class="empty">Ainda não há nada aqui. Começa pelo que estás a ler ou a jogar agora.</p>';return h}
  MEDIA_STATUS.forEach(([sk,sl])=>{
    const group=items.filter(m=>m.status===sk).sort((a,b)=>String(b.finishedAt||b.createdAt||"").localeCompare(String(a.finishedAt||a.createdAt||"")));
    if(!group.length)return;
    h+='<section class="card"><div class="card-head"><h2>'+sl+'</h2><span class="muted small">'+group.length+'</span></div><div class="media">';
    group.forEach(m=>{
      h+='<div class="mcard '+esc(m.type)+'"><div class="mrow"><span class="pill invest">'+esc(mediaTypeLabel(m.type))+'</span>'+delBtn("media",m.id,"Apagar "+m.title)+'</div><div class="title">'+esc(m.title)+'</div>'+(m.detail?'<div class="muted small">'+esc(m.detail)+'</div>':'');
      h+='<div class="mrow"><select aria-label="Estado de '+esc(m.title)+'" data-media-status="'+esc(m.id)+'">'+MEDIA_STATUS.map(([k,l])=>'<option value="'+k+'"'+(m.status===k?' selected':'')+'>'+l+'</option>').join("")+'</select>';
      h+='<span class="stars" role="group" aria-label="Nota">'+[1,2,3,4,5].map(r=>'<button data-action="rate" data-id="'+esc(m.id)+'" data-r="'+r+'" class="'+((m.rating||0)>=r?'on':'')+'" aria-label="'+r+' de 5">★</button>').join("")+'</span></div>';
      const dates=(m.startedAt?'começado '+fmtDate(m.startedAt):'')+(m.finishedAt?(m.startedAt?' · ':'')+'terminado '+fmtDate(m.finishedAt):'');
      if(dates)h+='<div class="muted small num">'+dates+'</div>';
      h+='</div>'});
    h+='</div></section>';
  });
  return h;
}

/* ---------- view: Rotina ---------- */
function blockList(list,highlight){
  const hm=nowHM();
  return '<div class="blocks">'+list.map(b=>'<div class="blk '+esc(b.kind||"")+(highlight&&inBlock(b,hm)?' current':'')+'"><span class="t">'+esc(b.start)+(b.end?'–'+esc(b.end):'')+'</span><span>'+esc(b.label)+'</span></div>').join("")+'</div>';
}
function viewRotina(){
  const r=state.routine;
  let h='<div class="pagehead"><h1>Rotina-base</h1><a href="#ajustes" class="btn">Editar rotina</a></div>';
  if(!r||!r.blocks)return h+'<p class="empty">A carregar a rotina…</p>';
  const wd=new Date().getDay();
  h+='<div class="legend"><span style="--c:var(--accent)">Trabalho e projetos</span><span style="--c:var(--warn)">Estágio</span><span style="--c:var(--good)">Ginásio</span><span style="--c:var(--calm)">Descanso e leitura</span><span style="--c:var(--bad)">Livre</span><span style="--c:var(--line)">Casa e preparação</span></div>';
  if(r.note)h+='<div class="note">'+esc(r.note)+'</div>';
  h+='<div class="days3">';
  h+='<section class="card"><h2>Segunda a sexta</h2>'+blockList(r.blocks.weekday||[],wd>=1&&wd<=5)+(r.weekdayNote?'<p class="muted small" style="margin:0">'+esc(r.weekdayNote)+'</p>':'')+'</section>';
  h+='<section class="card"><h2>Sábado</h2>'+blockList(r.blocks.saturday||[],wd===6)+'</section>';
  h+='<section class="card"><h2>Domingo</h2>'+blockList(r.blocks.sunday||[],wd===0)+'</section>';
  return h+'</div>';
}

/* ---------- view: Ajustes ---------- */
function ensureSettingsDrafts(){
  if(!state.settingsDirty){
    if(state.config)state.drafts.cfg=clone(state.config);
    if(state.routine)state.drafts.rt=clone(state.routine);
  }
}
function viewAjustes(){
  ensureSettingsDrafts();
  const c=state.drafts.cfg,r=state.drafts.rt;
  let h='<div class="pagehead"><h1>Ajustes</h1></div>';
  if(!c||!r)return h+'<p class="empty">A carregar os teus ajustes…</p>';
  const sp=toNum(c.householdSplit)||3;
  const spend=(c.budget||[]).reduce((a,b)=>a+(b.splitBy?toNum(b.sharedTotal)/sp:toNum(b.amount)),0);
  const inc=toNum(c.monthlyIncome),tgt=toNum(c.savingsTarget);const wm=wishMonthly();const rest=inc-spend-tgt-wm;

  h+='<section class="card"><h2>Rendimento e metas</h2><div class="ed-row" style="background:transparent;border:0;padding:0">';
  h+='<label>Salário líquido (€)<input type="number" step="0.01" min="0" '+bound("cfg","monthlyIncome","data-num=\"1\" data-rerender=\"1\"")+'></label>';
  h+='<label>Meta mensal de poupança e investimento (€)<input type="number" step="0.01" min="0" '+bound("cfg","savingsTarget","data-num=\"1\" data-rerender=\"1\"")+'></label>';
  h+='<label>Pessoas a dividir as despesas da casa<input type="number" step="1" min="1" max="10" '+bound("cfg","householdSplit","data-num=\"1\" data-rerender=\"1\"")+'></label></div>';
  h+='<div class="sumline '+(rest>=0?'good':'bad')+'">Gastos previstos <strong class="num">'+money(spend)+'</strong> + meta <strong class="num">'+money(tgt)+'</strong>'+(wm?' + wishlist <strong class="num">'+money(wm)+'</strong>':'')+' = <strong class="num">'+money(spend+tgt+wm)+'</strong> de '+money(inc)+'. '+(rest>=0?'Ficam '+money(rest)+' por atribuir.':'Faltam '+money(-rest)+': corta numa categoria ou baixa a meta.')+'</div></section>';

  h+='<section class="card"><div class="card-head"><h2>Orçamento</h2><span class="muted small">numa despesa partilhada, escreve o total da casa</span></div><div class="ed">';
  (c.budget||[]).forEach((b,i)=>{
    h+='<div class="ed-row"><label style="grid-column:span 2">Categoria<input type="text" maxlength="50" '+bound("cfg","budget."+i+".cat")+'></label>';
    h+='<div style="display:grid;gap:4px;align-self:center"><label class="check"><input type="checkbox" id="b-shared-'+i+'" data-action="shared" data-i="'+i+'"'+(b.splitBy?' checked':'')+'> Partilhada ÷'+sp+'</label><label class="check"><input type="checkbox" id="b-fixed-'+i+'" data-action="fixed" data-i="'+i+'"'+(b.fixed?' checked':'')+'> Gasto fixo</label></div>';
    if(b.splitBy)h+='<label>Total da casa (€)<input type="number" step="0.01" min="0" '+bound("cfg","budget."+i+".sharedTotal","data-num=\"1\" data-rerender=\"1\"")+'></label><label>A tua parte<input type="text" disabled value="'+esc(money(toNum(b.sharedTotal)/sp))+'"></label>';
    else h+='<label>Valor por mês (€)<input type="number" step="0.01" min="0" '+bound("cfg","budget."+i+".amount","data-num=\"1\" data-rerender=\"1\"")+'></label>';
    h+='<div style="align-self:end;justify-self:end"><button type="button" class="btn icon" data-action="rm-budget" data-i="'+i+'" aria-label="Remover categoria">Remover</button></div></div>'});
  h+='<div><button type="button" class="btn" data-action="add-budget">Adicionar categoria</button></div></div>';
  h+='<div class="row"><label class="fld">Tipos de entrada (separados por vírgula)<input type="text" id="b-cfg-incomeCategories" data-list="incomeCategories" value="'+esc((c.incomeCategories||[]).join(", "))+'"></label><label class="fld">Destinos de investimento (separados por vírgula)<input type="text" id="b-cfg-investAssets" data-list="investAssets" value="'+esc((c.investAssets||[]).join(", "))+'"></label></div></section>';

  const gdd=c.gymDays||[1,2,3,4,5];
  h+='<section class="card"><div class="card-head"><h2>Dias de ginásio</h2><span class="muted small">para calcular a consistência dos treinos</span></div><div class="wd">'+[1,2,3,4,5,6,0].map(d=>'<button type="button" data-action="gymday" data-d="'+d+'" aria-pressed="'+(gdd.indexOf(d)>=0)+'">'+WEEKDAYS_SHORT[d]+'</button>').join("")+'</div></section>';

  h+='<section class="card"><div class="card-head"><h2>Plano de treino</h2><span class="muted small">reps aceita intervalos, ex.: 8–10</span></div><div class="ed">';
  (c.workoutPlan||[]).forEach((d,i)=>{
    h+='<div class="ed-row" style="grid-template-columns:1fr"><div class="mrow"><label style="flex:1">Dia '+(i+1)+'<input type="text" maxlength="40" '+bound("cfg","workoutPlan."+i+".name")+'></label><button type="button" class="btn icon" data-action="rm-pday" data-i="'+i+'">Remover dia</button></div>';
    h+='<div class="ex-head" style="grid-template-columns:3fr 1fr 1fr auto"><span>Exercício</span><span>Séries</span><span>Reps</span><span></span></div>';
    (d.exercises||[]).forEach((e,j)=>{h+='<div class="ex-row" style="grid-template-columns:3fr 1fr 1fr auto"><input type="text" maxlength="60" aria-label="Exercício" '+bound("cfg","workoutPlan."+i+".exercises."+j+".name")+'><input type="number" min="1" max="10" aria-label="Séries" '+bound("cfg","workoutPlan."+i+".exercises."+j+".sets","data-num=\"1\"")+'><input type="text" maxlength="12" aria-label="Repetições" '+bound("cfg","workoutPlan."+i+".exercises."+j+".reps")+'><button type="button" class="del" data-action="rm-pex" data-i="'+i+'" data-j="'+j+'" aria-label="Remover exercício">×</button></div>'});
    h+='<div><button type="button" class="btn" data-action="add-pex" data-i="'+i+'">Adicionar exercício</button></div></div>'});
  h+='<div><button type="button" class="btn" data-action="add-pday">Adicionar dia</button></div></div></section>';

  h+='<section class="card"><h2>Rotina</h2><label class="fld">Nota no topo da rotina<input type="text" maxlength="400" '+bound("rt","note")+'></label>';
  [["weekday","Segunda a sexta"],["saturday","Sábado"],["sunday","Domingo"]].forEach(([dk,dl])=>{
    h+='<h3>'+dl+'</h3><div class="ed">';
    ((r.blocks&&r.blocks[dk])||[]).forEach((b,i)=>{
      h+='<div class="blk-row"><input type="time" aria-label="Início" '+bound("rt","blocks."+dk+"."+i+".start")+'><input type="time" aria-label="Fim" '+bound("rt","blocks."+dk+"."+i+".end")+'><input type="text" maxlength="80" aria-label="Atividade" '+bound("rt","blocks."+dk+"."+i+".label")+'><select aria-label="Tipo" '+bound("rt","blocks."+dk+"."+i+".kind")+'>'+KINDS.map(([k,l])=>'<option value="'+k+'"'+(b.kind===k?' selected':'')+'>'+l+'</option>').join("")+'</select><button type="button" class="del" data-action="rm-block" data-day="'+dk+'" data-i="'+i+'" aria-label="Remover bloco">×</button></div>'});
    h+='<div><button type="button" class="btn" data-action="add-block" data-day="'+dk+'">Adicionar bloco</button></div></div>';
  });
  h+='<label class="fld">Nota por baixo de segunda a sexta<input type="text" maxlength="200" '+bound("rt","weekdayNote")+'></label></section>';

  h+='<section class="card"><h2>Conta e cópias de segurança</h2><p class="muted small" style="margin:0">Sessão iniciada como <strong id="who"></strong>.</p><div class="row"><label class="fld">Restaurar de uma cópia (.json)<input type="file" id="import-file-settings" accept="application/json,.json" data-import="1"></label></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-action="export">Exportar cópia de segurança</button><button class="btn" data-action="sign-out">Terminar sessão</button></div></section>';
  if(state.settingsDirty)h+='<div class="savebar"><span>Tens alterações por guardar.</span><span style="display:flex;gap:8px"><button class="btn" data-action="discard-settings">Descartar</button><button class="btn primary" data-action="save-settings">Guardar alterações</button></span></div>';
  return h;
}
function cleanSettings(){
  const c=clone(state.drafts.cfg),r=clone(state.drafts.rt);
  const sp=Math.max(1,Math.round(toNum(c.householdSplit)||3));c.householdSplit=sp;
  c.monthlyIncome=round2(toNum(c.monthlyIncome));c.savingsTarget=round2(toNum(c.savingsTarget));
  c.workoutPlan=(c.workoutPlan||[]).filter(d=>String(d.name||"").trim()).map(d=>({name:String(d.name).trim(),exercises:(d.exercises||[]).filter(e=>String(e.name||"").trim()).map(e=>({name:String(e.name).trim(),sets:Math.max(1,Math.round(toNum(e.sets))||3),reps:String(e.reps||"").trim()}))}));
  c.budget=(c.budget||[]).filter(b=>String(b.cat||"").trim()).map(b=>{const o={cat:String(b.cat).trim()};
    if(b.fixed)o.fixed=true;
    if(b.splitBy){o.splitBy=sp;o.sharedTotal=round2(toNum(b.sharedTotal));o.amount=round2(o.sharedTotal/sp)}else o.amount=round2(toNum(b.amount));return o});

  const order=b=>(b.start<"05:00"?"z":"")+b.start;
  Object.keys(r.blocks||{}).forEach(k=>{r.blocks[k]=(r.blocks[k]||[]).filter(b=>b.start&&String(b.label||"").trim()).sort((a,b)=>order(a).localeCompare(order(b)))});
  return {c,r};
}

/* ---------- backup: export / import ---------- */
const BACKUP_DOCS=["config/main","config/routine"];
const BACKUP_COLLECTIONS=["transactions","weights","sleep","workouts","media","wishlist","reviews","foods","meals"];
async function exportBackup(){
  if(!ready())return;
  const out={app:"goodlife",version:1,exportedAt:new Date().toISOString(),docs:{}};
  try{
    for(const p of BACKUP_DOCS){const s=await state.db.doc(p).get();if(s.exists)out.docs[p]=s.data()}
    for(const c of BACKUP_COLLECTIONS){const s=await state.db.collection(c).get();s.docs.forEach(d=>{out.docs[c+"/"+d.id]=d.data()})}
  }catch(e){toast("Não foi possível ler os dados para a cópia.");return}
  const blob=new Blob([JSON.stringify(out,null,1)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="goodlife-backup-"+todayKey()+".json";
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
  toast("Cópia de segurança criada ("+Object.keys(out.docs).length+" registos).");
}
async function importBackup(file){
  if(!ready()||!file)return;
  let data;try{data=JSON.parse(await file.text())}catch(_){toast("Esse ficheiro não é uma cópia válida da GoodLife.");return}
  const docs=data&&data.docs;if(!docs||typeof docs!=="object"){toast("Esse ficheiro não é uma cópia válida da GoodLife.");return}
  const paths=Object.keys(docs).filter(p=>p.split("/").length===2);
  let n=0;state.importing=paths.length;render();
  for(const p of paths){try{await state.db.doc(p).set(docs[p]);n++}catch(e){toast(errText(e));break}
    if(n%10===0){state.importing=paths.length-n;render()}}
  state.importing=0;state.needsSetup=false;render();toast(n+" registos importados.");
}
const DEFAULT_CONFIG={monthlyIncome:0,savingsTarget:0,householdSplit:1,gymDays:[1,2,3,4,5],workoutPlan:[],
  budget:[{cat:"Casa e contas",amount:0,fixed:true},{cat:"Alimentação",amount:0},{cat:"Transporte",amount:0},{cat:"Saúde e ginásio",amount:0},{cat:"Subscrições",amount:0,fixed:true},{cat:"Lazer",amount:0},{cat:"Imprevistos",amount:0}],
  incomeCategories:["Salário","Extra","Outro"],investAssets:["Fundo de emergência","ETF","Outro"]};
const DEFAULT_ROUTINE={note:"",weekdayNote:"",blocks:{weekday:[],saturday:[],sunday:[]}};
async function startFresh(){
  if(!ready())return;
  if(await queuedSet("config/main",DEFAULT_CONFIG)&&await queuedSet("config/routine",DEFAULT_ROUTINE)){state.needsSetup=false;toast("Pronto. Ajusta o orçamento e a rotina em Ajustes.");location.hash="#ajustes"}
}
function setupCard(){
  if(state.importing)return '<section class="card"><h2>A importar…</h2><p class="muted">Faltam '+state.importing+' registos. Não feches a app.</p></section>';
  return '<section class="card" style="border-color:var(--accent)"><h2>Bem-vindo à GoodLife</h2><p class="muted" style="margin:0">Se tens uma cópia de segurança (por exemplo a do Painel de Vida), importa-a. Senão, começa com uma configuração base e ajusta em Ajustes.</p><div class="row"><label class="fld">Importar cópia (.json)<input type="file" id="import-file" accept="application/json,.json" data-import="1"></label></div><div><button class="btn" data-action="start-fresh">Começar do zero</button></div></section>';
}

/* ---------- render ---------- */
let rendering=false,renderAgain=false;
function render(){
  if(rendering){renderAgain=true;return}
  rendering=true;
  try{renderNow()}finally{rendering=false}
  if(renderAgain){renderAgain=false;setTimeout(render,0)}
}
function renderNow(){
  document.querySelectorAll("nav.tabs a").forEach(a=>{if(a.dataset.view===state.view)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  const el=document.getElementById("view");
  const keep={};
  el.querySelectorAll("input[id]:not([data-bind]):not([type=checkbox]),select[id]:not([data-bind])").forEach(i=>{keep[i.id]=i.value});
  const checks={};el.querySelectorAll("input[type=checkbox][id]:not([data-action])").forEach(i=>{checks[i.id]=i.checked});
  const ae=document.activeElement;const focusId=ae&&ae.id;const caret=ae&&ae.selectionStart!=null&&ae.type==="text"?ae.selectionStart:null;
  const V={semana:viewSemana,mes:viewMes,financas:viewFinancas,saude:viewSaude,biblioteca:viewBiblioteca,rotina:viewRotina,ajustes:viewAjustes};
  el.innerHTML='<div style="display:grid;gap:16px">'+(V[state.view]||viewHoje)()+'</div>';
  Object.keys(keep).forEach(id=>{const i=document.getElementById(id);if(i&&keep[id]!==""&&!(i.tagName==="SELECT"&&![...i.options].some(o=>o.value===keep[id])))i.value=keep[id]});
  Object.keys(checks).forEach(id=>{const i=document.getElementById(id);if(i)i.checked=checks[id]});
  const whoEl=document.getElementById("who");if(whoEl&&window.__goodlifeUser)whoEl.textContent=window.__goodlifeUser;
  if(focusId){const f=document.getElementById(focusId);if(f){f.focus();if(caret!=null&&f.setSelectionRange){try{f.setSelectionRange(caret,caret)}catch(_){}}}}
}

/* ---------- routing ---------- */
const VIEWS=["hoje","semana","mes","financas","saude","biblioteca","rotina","ajustes"];
function route(){const h=(location.hash||"").replace("#","");state.view=VIEWS.indexOf(h)>=0?h:"hoje";state.armed=null;render()}
window.addEventListener("hashchange",route);

/* ---------- events ---------- */
function markDirty(){if(!state.settingsDirty){state.settingsDirty=true;return true}return false}
document.addEventListener("input",e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.bind){
    const [d,p]=t.dataset.bind.split(":");if(!state.drafts[d])return;
    setPath(state.drafts[d],p,t.dataset.num?(t.value===""?"":toNum(t.value)):t.value);
    if(d!=="wo"&&markDirty())render();
  }else if(t.dataset&&t.dataset.list&&state.drafts.cfg){
    state.drafts.cfg[t.dataset.list]=t.value.split(",").map(s=>s.trim()).filter(Boolean);
    if(markDirty())render();
  }
});
document.addEventListener("change",e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.rerender)render();
  if(t.dataset&&t.dataset.prefill){
    const wo=state.drafts.wo;const empty=wo.exercises.every(x=>!String(x.name||"").trim());
    const prev=state.workouts.filter(w=>w.name===t.value).sort((a,b)=>b.date.localeCompare(a.date))[0];
    if(empty&&prev&&prev.exercises&&prev.exercises.length){wo.exercises=clone(prev.exercises).map(x=>({name:x.name||"",sets:x.sets||"",reps:x.reps||"",kg:x.kg||""}));render();toast("Exercícios copiados do último «"+t.value+"».")}
  }
  if(t.dataset&&t.dataset.wishMonthly&&ready()){queuedUpdate("wishlist/"+t.dataset.wishMonthly,{monthly:round2(toNum(t.value))})}
  if(t.dataset&&t.dataset.import&&t.files&&t.files[0]){importBackup(t.files[0]);t.value=""}
  if(t.dataset&&t.dataset.exchart){state.exChart=t.value;render()}
  if(t.dataset&&t.dataset.mediaStatus){
    const id=t.dataset.mediaStatus;const m=state.media.find(x=>x.id===id);if(!m||!ready())return;
    const upd={status:t.value};const tk=todayKey();
    if(t.value==="doing"&&!m.startedAt)upd.startedAt=tk;
    if(t.value==="done"&&!m.finishedAt)upd.finishedAt=tk;
    queuedUpdate("media/"+id,upd);
  }
});
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-action]");if(!b)return;
  const a=b.dataset.action;const c=state.drafts.cfg,r=state.drafts.rt;
  if(a==="month")selectMonth(shiftMonth(state.sel.key,Number(b.dataset.delta)));
  else if(a==="ftype"){state.formType=b.dataset.type;render()}
  else if(a==="mtype"){state.mediaType=b.dataset.type;render()}
  else if(a==="del"){const key=b.dataset.col+"/"+b.dataset.id;
    if(state.armed===key){state.armed=null;if(ready())queuedDelete(key)}
    else{state.armed=key;render();clearTimeout(route._d);route._d=setTimeout(()=>{if(state.armed===key){state.armed=null;render()}},4000)}}
  else if(a==="rate"){if(!ready())return;const id=b.dataset.id;const m=state.media.find(x=>x.id===id);const rv=Number(b.dataset.r);queuedUpdate("media/"+id,{rating:m&&m.rating===rv?0:rv})}
  else if(a==="wish-dep"){const w=state.wishlist.find(x=>x.id===b.dataset.id);if(w)addDeposit(w.id,Math.min(Number(w.monthly)||0,Math.max(0,(Number(w.price)||0)-wishSaved(w))))}
  else if(a==="wish-dep-custom"){const i=document.getElementById("wd-"+b.dataset.id);addDeposit(b.dataset.id,toNum(i&&i.value));if(i)i.value=""}
  else if(a==="wish-undo"){const w=state.wishlist.find(x=>x.id===b.dataset.id);if(w&&ready()&&(w.deposits||[]).length)queuedUpdate("wishlist/"+w.id,{deposits:w.deposits.slice(0,-1)})}
  else if(a==="wish-bought"){if(ready())queuedUpdate("wishlist/"+b.dataset.id,{bought:true,boughtAt:todayKey()}).then(ok=>{if(ok)toast("Boa! Marcado como comprado.")})}
  else if(a==="post-fixed"){postFixed()}
  else if(a==="export"){exportBackup()}
  else if(a==="start-fresh"){startFresh()}
  else if(a==="week"){setWeek(shiftDay(state.weekStart,7*Number(b.dataset.delta)))}
  else if(a==="save-review"){saveReview()}
  else if(a==="plan-day"){loadPlanDay(Number(b.dataset.i))}
  else if(a==="add-pday"&&c){c.workoutPlan=c.workoutPlan||[];c.workoutPlan.push({name:"",exercises:[{name:"",sets:3,reps:"10–12"}]});markDirty();render()}
  else if(a==="rm-pday"&&c){c.workoutPlan.splice(Number(b.dataset.i),1);markDirty();render()}
  else if(a==="add-pex"&&c){c.workoutPlan[Number(b.dataset.i)].exercises.push({name:"",sets:3,reps:"10–12"});markDirty();render()}
  else if(a==="rm-pex"&&c){c.workoutPlan[Number(b.dataset.i)].exercises.splice(Number(b.dataset.j),1);markDirty();render()}
  else if(a==="add-ex"){workoutDraft().exercises.push({name:"",sets:"",reps:"",kg:""});render()}
  else if(a==="rm-ex"){const wo=workoutDraft();wo.exercises.splice(Number(b.dataset.i),1);if(!wo.exercises.length)wo.exercises.push({name:"",sets:"",reps:"",kg:""});render()}
  else if(a==="add-budget"&&c){c.budget=c.budget||[];c.budget.push({cat:"",amount:0});markDirty();render()}
  else if(a==="rm-budget"&&c){c.budget.splice(Number(b.dataset.i),1);markDirty();render()}
  else if(a==="shared"&&c){const it=c.budget[Number(b.dataset.i)];if(b.checked){it.splitBy=toNum(c.householdSplit)||3;it.sharedTotal=round2(toNum(it.amount)*it.splitBy)}else{it.amount=round2(toNum(it.sharedTotal)/(it.splitBy||3));delete it.splitBy;delete it.sharedTotal}markDirty();render()}
  else if(a==="fixed"&&c){const it=c.budget[Number(b.dataset.i)];if(b.checked)it.fixed=true;else delete it.fixed;markDirty();render()}
  else if(a==="gymday"&&c){let w=(c.gymDays||[1,2,3,4,5]).slice();const d=Number(b.dataset.d);if(w.indexOf(d)>=0)w=w.filter(v=>v!==d);else w.push(d);if(!w.length){toast("Escolhe pelo menos um dia.");return}c.gymDays=w.sort();markDirty();render()}
  else if(a==="add-block"&&r){const dk=b.dataset.day;r.blocks[dk]=r.blocks[dk]||[];r.blocks[dk].push({start:"",end:"",label:"",kind:"home"});markDirty();render()}
  else if(a==="rm-block"&&r){r.blocks[b.dataset.day].splice(Number(b.dataset.i),1);markDirty();render()}
  else if(a==="discard-settings"){state.settingsDirty=false;render()}
  else if(a==="save-settings"){if(!ready())return;const o=cleanSettings();
    Promise.all([queuedSet("config/main",o.c),queuedSet("config/routine",o.r)]).then(res=>{if(res.every(Boolean)){state.settingsDirty=false;state.config=o.c;state.routine=o.r;render();toast("Ajustes guardados.")}})}
});
document.addEventListener("submit",async e=>{
  const f=e.target.closest("form[data-form]");if(!f)return;
  e.preventDefault();if(!ready())return;
  const kind=f.dataset.form;const fd=new FormData(f);
  const clear=()=>{const live=document.querySelector('form[data-form="'+kind+'"]');if(!live)return;live.querySelectorAll("input:not([type=date]):not([type=checkbox]):not([data-bind])").forEach(i=>{i.value=""});const cb=live.querySelector('input[name="shared"]');if(cb)cb.checked=false};
  if(kind==="quick"||kind==="tx"){
    let amount=round2(toNum(fd.get("amount")));
    if(!(amount>0)){toast("Indica um valor maior que zero.");return}
    const d=kind==="quick"?todayKey():String(fd.get("date"));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){toast("Escolhe uma data válida.");return}
    const type=kind==="quick"?"out":state.formType;
    const data={type,date:d,month:d.slice(0,7),category:String(fd.get("category")),amount,note:String(fd.get("note")||"").trim(),createdAt:new Date().toISOString()};
    if(type==="out"&&fd.get("shared")){data.totalAmount=amount;data.splitBy=split();data.amount=round2(amount/split())}
    if(await addTx(data)){clear();
      if(kind==="tx"&&data.month!==state.sel.key)toast("Registado em "+monthLabel(data.month)+".")}
  }else if(kind==="weight"){
    const d=String(fd.get("date"));const kg=round2(toNum(fd.get("kg")));
    if(!(kg>0)){toast("Indica o peso em kg.");return}
    if(await queuedSet("weights/"+d,{date:d,kg})){clear();toast("Peso guardado.")}
  }else if(kind==="sleep"||kind==="sleep-quick"){
    const d=kind==="sleep"?String(fd.get("date")):todayKey();const hours=round2(toNum(fd.get("hours")));
    if(!(hours>0)){toast("Indica as horas dormidas.");return}
    if(await queuedSet("sleep/"+d,{date:d,month:d.slice(0,7),hours})){clear();toast("Sono guardado: "+num1.format(hours)+" h.")}
  }else if(kind==="workout"){
    const wo=workoutDraft();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(wo.date||"")){toast("Escolhe uma data válida.");return}
    if(!String(wo.name||"").trim()){toast("Dá um nome ao treino.");return}
    const exercises=wo.exercises.filter(x=>String(x.name||"").trim()).map(x=>({name:String(x.name).trim(),sets:toNum(x.sets)||0,reps:toNum(x.reps)||toNum((String(x.target||"").match(/\d+/)||[0])[0])||0,kg:toNum(x.kg)||0}));
    const data={date:wo.date,month:wo.date.slice(0,7),name:String(wo.name).trim(),durationMin:toNum(wo.durationMin)||0,note:String(wo.note||"").trim(),exercises,createdAt:new Date().toISOString()};
    if(wo.planDay)data.planDay=wo.planDay;
    try{await state.db.collection("workouts").add(data);state.drafts.wo=null;render();toast("Treino guardado.")}catch(err){toast(errText(err))}
  }else if(kind==="wish"){
    const name=String(fd.get("name")||"").trim();const price=round2(toNum(fd.get("price")));
    if(!name||!(price>0)){toast("Indica o nome e o preço.");return}
    const data={name,price,monthly:round2(toNum(fd.get("monthly"))),deposits:[],bought:false,order:Date.now(),createdAt:new Date().toISOString()};
    try{await state.db.collection("wishlist").add(data);clear();toast("«"+name+"» adicionado à wishlist.")}catch(err){toast(errText(err))}
  }else if(kind==="media"){
    const title=String(fd.get("title")||"").trim();if(!title){toast("Escreve o título.");return}
    const status=String(fd.get("status"));const tk=todayKey();
    const data={type:String(fd.get("type")),title,detail:String(fd.get("detail")||"").trim(),status,rating:0,createdAt:new Date().toISOString()};
    if(status==="doing")data.startedAt=tk;if(status==="done")data.finishedAt=tk;
    try{await state.db.collection("media").add(data);clear();toast("«"+title+"» adicionado.")}catch(err){toast(errText(err))}
  }
});

/* ---------- data ---------- */
function docsOf(snap){return snap.docs.map(d=>Object.assign({id:d.id},d.data()))}
function onErr(e){if(e&&e.code==="revoked"){state.readOnly=true;setBanner("Esta página deixou de ter acesso aos dados.")}else{setBanner("Perdi a ligação aos dados. Recarrega a página para voltar a ligar.")}}
function markLoaded(meta){if(!meta||!meta.fromCache){state.loaded=true;setBanner("")}}
function selectMonth(key){
  state.sel.key=key;state.sel.doc=null;state.sel.tx=[];state.armed=null;
  selUnsubs.forEach(u=>{try{u()}catch(_){}});selUnsubs=[];
  if(state.db){
    selUnsubs.push(state.db.collection("transactions").where("month","==",key).onSnapshot(s=>{state.sel.tx=docsOf(s);render()},onErr));
  }
  render();
}
async function init(externalDb){
  state.current.key=monthKey(new Date());state.sel.key=state.current.key;
  route();
  const timer=setTimeout(()=>{if(!state.loaded)setBanner("Ainda não consegui carregar os teus dados. A página continua a tentar; verifica a ligação à internet.")},10000);
  const db=externalDb;
  if(!db){clearTimeout(timer);state.readOnly=true;setBanner("Não foi possível ligar à base de dados.");render();return}
  state.db=db;
  db.doc("config/main").onSnapshot(s=>{state.config=s.exists?s.data():null;state.needsSetup=!s.exists&&!s.metadata.fromCache;markLoaded(s.metadata);if(state.loaded)clearTimeout(timer);render()},e=>{clearTimeout(timer);onErr(e)});
  db.doc("config/routine").onSnapshot(s=>{state.routine=s.exists?s.data():null;render()},onErr);
  db.collection("transactions").where("month","==",state.current.key).onSnapshot(s=>{state.current.tx=docsOf(s);render()},onErr);
  db.collection("transactions").where("type","==","invest").onSnapshot(s=>{state.invest=docsOf(s);render()},onErr);
  db.collection("weights").onSnapshot(s=>{state.weights=docsOf(s);render()},onErr);
  db.collection("sleep").onSnapshot(s=>{state.sleep=docsOf(s);render()},onErr);
  db.collection("workouts").orderBy("date","desc").limit(400).onSnapshot(s=>{state.workouts=docsOf(s);render()},onErr);
  db.collection("media").onSnapshot(s=>{state.media=docsOf(s);render()},onErr);
  db.collection("wishlist").onSnapshot(s=>{state.wishlist=docsOf(s);render()},onErr);
  db.collection("reviews").onSnapshot(s=>{state.reviews=docsOf(s);render()},onErr);
  setWeek(mondayOf(new Date()));
  selectMonth(state.sel.key);
  setInterval(()=>{if(state.view==="hoje"||state.view==="rotina"){const a=document.activeElement;if(!a||!a.closest||!a.closest("form"))render()}},60000);
}


export function startApp(db){init(db)}
