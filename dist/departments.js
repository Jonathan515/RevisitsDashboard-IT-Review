const departments = {cancel:'Cancel Save',resale:'Resale',revisits:'Revisits'};
const paths = {cancel:'/cancel-save',resale:'/resale',revisits:'/revisits'};
const active = Object.keys(departments);
const get = id => document.getElementById(id);
const count = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const percent = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1});
const definitions = [['issued','Appointments Issued',count],['sets','Appointments Set',count],['orders','Net Orders',count],
 ['revenue','Net Order Revenue',currency],['close','Close Rate',percent]];
let live={}, sample=false, loaded=false;

const isoShift=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const endpoint=id=>'/api/team-data'+(id==='cancel'?'':'?department='+id);
const value=(format,number)=>Number.isFinite(number)?format.format(number):'—';
const matching=(rows,from,to)=>rows.filter(row=>row.date>=from&&row.date<=to&&row.rep!=='(team total)'&&!row.sample);

export function summarizeDepartments(rows) {
  const sum = key => {
    const values=rows.map(row=>row[key]).filter(Number.isFinite);
    return values.length ? values.reduce((total,next)=>total+next,0) : null;
  };
  const comparable=rows.filter(row=>Number.isFinite(row.orders)&&Number.isFinite(row.demos));
  const demos=comparable.reduce((n,row)=>n+row.demos,0);
  return {issued:sum('issued'),sets:sum('sets'),orders:sum('orders'),revenue:sum('revenue'),
    close:demos>0?comparable.reduce((n,row)=>n+row.orders,0)/demos:null,
    dates:new Set(rows.map(row=>row.date)).size};
}

function element(tag,text) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  return node;
}

import {compareMetric} from './monthly-change.js';
let days=7,metric='issued',following=true,checkedAt='',brief='',savedDate,savedFollow;
const short=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const pretty=d=>short.format(new Date(d+'T00:00:00Z'));
const range=(a,b)=>(a===b?'':pretty(a)+(a.slice(0,4)!==b.slice(0,4)?', '+a.slice(0,4):'')+' – ')+pretty(b)+', '+b.slice(0,4);
const marks={
 cancel:'M5 12 24 4 43 12 39 32 24 44 9 32Z M14 17 24 12 34 17 32 28 24 35 16 28Z M19 23 23 27 30 20',
 resale:'M2 12 17 18 24 6 31 18 46 12 39 26 29 31 24 42 19 31 9 26Z M12 21 20 25 24 17 28 25 36 21 M24 28V33',
 revisits:'M24 3 45 24 24 45 3 24Z M24 11 31 24 24 37 17 24Z M9 24H17 M31 24H39 M24 21V27'
};
function demoRows(id){
  const n=active.indexOf(id);
  return Array.from({length:60},(_,i)=>{
    const issued=Math.round([51,34,42][n]*(1+.19*Math.sin(i*1.51+n)+.09*Math.cos(i*4+n)+(i<7?[.18,-.12,.07][n]:0)));
    const orders=Math.floor(issued*.21);
    return {date:isoShift(today(),-i),rep:'Demo',issued,sets:Math.round(issued*1.24),demos:Math.round(issued*.62),orders,revenue:orders*(8200+n*210)};
  });
}
function source(id){return sample?demoRows(id):live[id]?.rows??[]}
function latest(rows){return rows.reduce((d,r)=>r.date>d?r.date:d,'')}
function setDefaultDate(){
  get('period-end').value=active.map(id=>latest(source(id))).sort().at(-1)||today();
}
function summarize(rows,from){
  const byDay=new Map();
  for(const row of rows){
    if(!byDay.has(row.date)) byDay.set(row.date,[]);
    byDay.get(row.date).push(row);
  }
  const series=Array.from({length:days},(_,i)=>{
    const date=isoShift(from,i);
    return {date,...summarizeDepartments(byDay.get(date)||[])};
  });
  return {...summarizeDepartments(rows),series};
}
function comparison(g,key){
  return compareMetric(g.current[key],g.previous[key],g.current.dates,days);
}
let overlay=false;
const cursors=new Set();
function graph(g,format,low,high){
  const box=element('div');
  box.className='plot';
  const series=g.current.series;
  const trace=element('div');
  trace.className='trace';
  const info=element('div');
  info.className='reading';
  const x=i=>8+i*344/Math.max(1,series.length-1);
  const y=v=>78-70*(v-low)/(high-low||1);
  const gradient='fade-'+g.id;
  let line='',fill='',dots='',start;
  series.forEach((day,i)=>{
    if(!Number.isFinite(day[metric])) return;
    const first=!Number.isFinite(series[i-1]?.[metric]);
    const last=!Number.isFinite(series[i+1]?.[metric]);
    if(first) start=x(i);
    const step=(first?'M':'L')+x(i)+' '+y(day[metric])+' ';
    line+=step;
    fill+=step+(last?'L'+x(i)+' 86H'+start+'Z ':'');
    dots+='<circle cx="'+x(i)+'" cy="'+y(day[metric])+'" r="'+(last?4:days>7?1.6:3)+'"/>';
  });
  const defaultText=pretty(series[0].date)+'  –  '+pretty(series.at(-1).date)+'   /   '+g.current.dates+' reporting days';
  if(days===1){
    info.textContent=g.failed?'Report unavailable':g.current.dates?'Reporting day · '+pretty(series[0].date):'No report for this day';
    box.append(info);
    return box;
  }
  if(!line){
    box.classList.add('empty');
    box.textContent=g.failed?'Report unavailable':g.current.dates?'Metric not reported':'No reports in this period';
    return box;
  }
  const priorLine=overlay?g.previous.series.map((d,i,a)=>Number.isFinite(d[metric])?
    (Number.isFinite(a[i-1]?.[metric])?'L':'M')+x(i)+' '+y(d[metric]):'').join(' '):'';
  trace.innerHTML=`<svg viewBox="0 0 360 88" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${gradient}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".38"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 10H360M0 46H360M0 82H360" stroke="#34455a" stroke-dasharray="3 4"/>
    <path d="${priorLine}" stroke="#c5d2e3" stroke-dasharray="5 5" stroke-width="1.8" fill="none"/>
    <path d="${fill}" fill="url(#${gradient})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
    <g fill="currentColor" stroke="#0c1728" stroke-width="1.4">${dots}</g>
    <path class="cursor" d="M0 0V88" stroke="currentColor" opacity="0"/></svg>`;
  const input=element('input');
  input.type='range';input.min=0;input.max=days-1;input.value=days-1;
  input.setAttribute('aria-label',departments[g.id]+' daily '+metric);
  const cursor=trace.querySelector('.cursor');
  let shown=-1;
  function show(i){
    if(i===shown)return;
    shown=i;
    input.value=i;
    const d=series[i];
    info.textContent=pretty(d.date)+'  ·  '+value(format,d[metric])+'   /   Prior '+pretty(g.previous.series[i].date)+'  ·  '+value(format,g.previous.series[i][metric]);
    input.setAttribute('aria-valuetext',info.textContent);
    cursor.setAttribute('transform','translate('+x(i)+' 0)');
    cursor.setAttribute('opacity','.85');
  }
  const reset=()=>{shown=-1;input.removeAttribute('aria-valuetext');cursor.setAttribute('opacity','0');info.textContent=defaultText};
  cursors.add({show,reset});
  const sync=i=>cursors.forEach(c=>c.show(i));
  input.oninput=input.onfocus=()=>sync(+input.value);
  input.onpointermove=e=>{
    if(e.pointerType==='mouse'){
      const r=input.getBoundingClientRect();
      sync(Math.min(days-1,Math.max(0,Math.round(((e.clientX-r.left)/r.width*360-8)/344*(days-1)))));
    }
  };
  input.onpointerleave=()=>{if(document.activeElement!==input)cursors.forEach(c=>c.reset())};
  input.onblur=()=>cursors.forEach(c=>c.reset());reset();
  trace.append(input);box.append(trace,info);
  return box;
}
function station(g,format,low,high){
  const card=element('article');
  card.dataset.team=g.id;
  const header=element('header');
  const mark=element('span');
  mark.innerHTML='<svg width="43" height="43" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="'+marks[g.id]+'"/></svg>';
  mark.setAttribute('aria-hidden','true');
  const label=element('div');
  label.append(element('h3',departments[g.id]),element('small',g.failed?'Load failed':g.latest?'Last report · '+range(g.latest,g.latest):'No reports'));
  header.append(mark,label);
  const num=element('div');num.className='stats';
  const change=comparison(g,metric);
  const chip=element('span',change.label);
  chip.dataset.direction=change.direction||'missing';
  num.append(element('strong',value(format,g.current[metric])),chip);
  const before=element('small','Prior period · '+value(format,g.previous[metric])+(g.current.dates!==g.previous.dates?'  ·  '+g.previous.dates+' days':''));
  const link=element('a','Open '+departments[g.id]);const end=get('period-end').value;
  link.href=paths[g.id]+(sample?'':'?'+new URLSearchParams({from:isoShift(end,1-days),to:end,metric}));
  if(g.failed||!g.current.dates||change.delta<0)card.classList.add('attention');
  card.append(header,num,before,graph(g,format,low,high),link);
  return card;
}
let viewCache;
function render(){
  const to=get('period-end').value;
  if(!to||!get('period-end').validity.valid||!loaded&&!sample) return;
  const from=isoShift(to,1-days),prior=isoShift(from,-days),through=isoShift(from,-1);
  if(!viewCache||viewCache.live!==live||viewCache.sample!==sample||viewCache.from!==from||viewCache.to!==to){
  const groups=active.map(id=>{
    const all=source(id);
    const rows=matching(all,from,to);
    return {id,rows,latest:latest(all),failed:!sample&&Boolean(live[id]?.error),current:summarize(rows,from),previous:summarize(matching(all,prior,through),prior)};
  });
  const previous=summarizeDepartments(active.flatMap(id=>matching(source(id),prior,through)));
  const combined=groups.flatMap(g=>g.rows);
  const totals=summarizeDepartments(combined);
  viewCache={live,sample,from,to,groups,combined,totals,previous};
  }
  const {groups,combined,totals,previous}=viewCache;
  const covered=groups.filter(g=>g.rows.length).length;
  const [key,title,format]=definitions.find(([key])=>key===metric);
  get('period-label').textContent=range(from,to);
  get('coverage').textContent=covered+' of 3 departments reporting';
  get('sync').textContent=sample?'Demo data':'Checked '+checkedAt+' ET';
  get('compare').textContent='vs. '+range(prior,through);
  get('overlay').hidden=days===1;
  const comparable=id=>groups.every(g=>Number.isFinite(g.current[id])&&Number.isFinite(g.previous[id])&&g.current.dates===g.previous.dates);
  get('focus').textContent=title;
  get('board').hidden=false;
  get('print').disabled=!combined.length;
  get('copy').disabled=!combined.length;
  get('manual').hidden=true;
  get('copy-result').textContent='';
  get('load-status').textContent=groups.some(g=>g.failed)?'Some reports could not load. Totals exclude unavailable departments. Select Refresh to retry.':'';
  get('metrics').replaceChildren(...definitions.map(([id,name,fmt])=>{
    const btn=element('button');
    btn.dataset.metric=id;
    btn.setAttribute('aria-pressed',id===key);
    const n=groups.filter(g=>Number.isFinite(g.current[id])).length;
    btn.append(element('span',name),element('strong',value(fmt,totals[id])));
    const trend=compareMetric(totals[id],previous[id],totals.dates,days);
    const valid=comparable(id)&&trend.direction!=='missing';
    const delta=element('small',n<3?n+' of 3 teams':valid?trend.label+' vs prior':groups.some(g=>g.current.dates!==g.previous.dates)?'Reporting days differ':'No baseline');
    delta.dataset.direction=valid?trend.direction:'missing';btn.append(delta);
    btn.onclick=()=>{metric=id;render();get('metrics').querySelector('[aria-pressed=true]').focus({preventScroll:true})};
    return btn;
  }));
  cursors.clear();
  const values=groups.flatMap(g=>[...g.current.series,...(overlay?g.previous.series:[])].map(p=>p[key])).filter(Number.isFinite);
  const low=Math.min(0,...values),high=Math.max(0,...values);
  get('teams').replaceChildren(...groups.slice().sort((a,b)=>priority(a)-priority(b)).map(g=>station(g,format,low,high)));
  function priority(g){return !g.current.dates||g.failed?-10000:comparison(g,key).delta??0}
  const notes=[];
  const moves=[];
  for(const g of groups){
    const name=departments[g.id],trend=comparison(g,key);
    if(g.failed) notes.push(name+' could not load.');
    else if(!g.current.dates) notes.push(name+' has no report for this period.');
    else if(!Number.isFinite(g.current[key])) notes.push(name+' did not report '+title+'.');
    else if(trend.direction==='missing') notes.push(name+' · '+trend.label+' · No usable prior baseline.');
    else if(g.current.dates!==g.previous.dates)notes.push(name+' reported '+g.current.dates+' days vs. '+g.previous.dates+' previously.');
    else moves.push({name,trend,g});
  }
  if(!sample&&to===active.map(id=>latest(source(id))).sort().at(-1)&&groups.some(g=>g.latest&&g.latest<isoShift(today(),-1))){
    notes.unshift('Reports over a day old for '+groups.filter(g=>g.latest&&g.latest<isoShift(today(),-1)).map(g=>departments[g.id]).join(', ')+'.');
  }
  moves.sort((a,b)=>a.trend.delta-b.trend.delta);
  const fall=moves[0]?.trend.delta<0;
  const pick=fall?moves[0]:moves.at(-1);
  const leaders=moves.filter(m=>m.trend.delta===pick?.trend.delta);
  const shared=leaders.length>1;
  const headingText=notes.length?'Check reports':fall?'First to review':pick?.trend.delta>0?'Biggest gain':'Steady';
  const message=notes.length?notes.join(' '):pick?.trend.delta?
    (shared?(leaders.length===3?'All three departments':leaders.map(m=>m.name).join(' and ')):pick.name)+' · '+title+' '+pick.trend.label+
    (shared?' vs. prior period.':' ('+value(format,pick.g.previous[key])+' to '+value(format,pick.g.current[key])+').'):
    title+' held steady across all three departments.';
  get('brief').replaceChildren(element('strong',headingText),element('span',message));
  get('brief').classList.toggle('attention',!!notes.length||fall);
  if(!notes.length&&!shared&&pick?.trend.delta&&!sample){
    const link=element('a','Review '+pick.name);
    link.href=paths[pick.g.id]+'?'+new URLSearchParams({from,to,metric});
    get('brief').append(link);
  }
  const table=get('breakdown');table.replaceChildren();
  const heading=table.createTHead().insertRow();
  for(const name of ['Department','Days',...definitions.map(d=>d[1])]){
    const th=element('th',name);th.scope='col';heading.append(th);
  }
  const body=table.createTBody();
  const lines=[(sample?'DEMO DATA · ':'')+'Department huddle · '+range(from,to),get('coverage').textContent,'Combined · '+definitions.map(([k,n,f])=>{const teams=groups.filter(g=>Number.isFinite(g.current[k])).length;return n+' '+value(f,totals[k])+(teams<3?' ('+teams+'/3 teams)':'')}).join('  |  '),title+' vs. '+range(prior,through)];
  for(const g of groups){
    const row=body.insertRow(),th=element('th',departments[g.id]);th.scope='row';row.append(th);
    row.insertCell().textContent=g.failed?'Unavailable':g.current.dates||'No report';
    for(const [id,,fmt] of definitions)row.insertCell().textContent=value(fmt,g.current[id]);
    lines.push(departments[g.id]+' · '+value(format,g.current[key])+' ('+comparison(g,key).label+')');
  }
  brief=[lines[0],headingText+' · '+message,...lines.slice(1)].join('\n');
}
async function load(id){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
  try{
    const res=await fetch(endpoint(id),{cache:'no-store',signal:controller.signal});
    if(!res.ok)throw Error();
    const {rows}=await res.json();
    return [id,{rows:matching(rows,'1000-01-01','9999-12-31')}];
  }catch{return [id,{rows:[],error:true}]}
  finally{clearTimeout(timeout)}
}
async function refresh(){
  get('refresh').disabled=true;
  get('load-status').textContent='Checking reports…';
  live=Object.fromEntries(await Promise.all(active.map(load)));
  checkedAt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}).format(new Date());
  loaded=true;
  get('refresh').disabled=sample;
  get('period-end').disabled=false;
  if(!sample&&following)setDefaultDate();
  render();
}
get('period-end').min='1900-01-01';get('period-end').max='9999-12-31';
get('period-end').onchange=e=>{
  if(!e.target.value||!e.target.validity.valid){following=true;setDefaultDate()}
  else following=false;
  render();
};
get('latest').onclick=()=>{following=true;setDefaultDate();render()};
get('overlay').onclick=()=>{
  overlay=!overlay;
  get('overlay').setAttribute('aria-pressed',String(overlay));
  get('overlay').textContent=overlay?'Hide prior trend':'Show prior trend';
  render();
};
get('refresh').onclick=refresh;
get('print').onclick=()=>window.print();
for(const button of document.querySelectorAll('[data-days]')){
  button.onclick=()=>{
    days=+button.dataset.days;
    for(const peer of document.querySelectorAll('[data-days]'))peer.setAttribute('aria-pressed',button===peer);
    render();
  };
}
get('sample').onclick=()=>{
  if(!sample){savedDate=get('period-end').value;savedFollow=following}
  sample=!sample;
  get('sample').setAttribute('aria-pressed',sample);
  get('sample').textContent=sample?'Exit demo':'Demo mode';
  get('sample-notice').hidden=!sample;
  get('refresh').disabled=sample||!loaded;
  following=sample||savedFollow;
  if(following)setDefaultDate();else get('period-end').value=savedDate;
  get('period-end').disabled=!loaded&&!sample;
  get('board').hidden=!loaded&&!sample;
  if(get('board').hidden){get('load-status').textContent='Checking reports…';get('print').disabled=true}
  render();
};
get('wide').hidden=!document.fullscreenEnabled;
get('wide').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{get('load-status').textContent='Fullscreen is unavailable in this browser.'}
};
document.addEventListener('fullscreenchange',()=>{
  const label=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen';
  get('wide').title=label;get('wide').setAttribute('aria-label',label);
});
get('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(brief);get('copy-result').textContent='Huddle summary copied.'}
  catch{get('manual').hidden=false;get('manual').value=brief;get('manual').select();get('copy-result').textContent='Select and copy the summary below.'}
};
refresh();

let cycle;
get('cycle').onclick=()=>{
  if(cycle){clearInterval(cycle);cycle=null}
  else cycle=setInterval(()=>{
    if(document.hidden)return;
    metric=definitions[(definitions.findIndex(([k])=>k===metric)+1)%definitions.length][0];
    render();
  },12000);
  get('cycle').textContent=cycle?'Stop rotation':'Rotate metrics';
  get('cycle').setAttribute('aria-pressed',String(Boolean(cycle)));
};
