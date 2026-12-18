// Department tools work from the rows already loaded by the report.
import {compareMetric} from './monthly-change.js';
import {pendingBoards} from './huddle-canvas.js';
const get=id=>document.getElementById(id);
const day=86400000, offset=(d,n)=>new Date(Date.parse(d)+day*n).toISOString().slice(0,10);
const iso=d=>/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&offset(d,0)===d;
const query=new URLSearchParams(location.search);
const choose=(a,b,m)=>{
 if(iso(a)&&iso(b)&&a<=b){S.from=a;S.to=b;window.deskPeriod=true}
 if(Object.hasOwn(MET,m))S.metric=m;
};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const prefs=departmentKey('desk.view.v1');
const defaults=read(prefs,{});
choose(defaults.from,defaults.to,defaults.metric);
choose(query.get('from'),query.get('to'),query.get('metric'));
const rows=()=>S.rows.filter(r=>r.rep!==TEAM);
const range=(a=S.from,b=S.to,data=rows())=>data.filter(r=>r.date>=a&&r.date<=b);
const totals=data=>calc(sum(data));
function daily(data){
 const groups=new Map();
 for(const r of data){if(!groups.has(r.date))groups.set(r.date,[]);groups.get(r.date).push(r)}
 return [...groups.keys()].sort().map(d=>({date:d,...totals(groups.get(d))}));
}
const labels=['Inbox','Recovery','Replay','Compare','Coaching','Meeting','Layout'];
const dialog=document.createElement('dialog');
dialog.id='supervisor-desk';
dialog.setAttribute('aria-label','Supervisor desk');
dialog.innerHTML='<header><strong>Supervisor desk</strong><button aria-label="Close supervisor desk">Close</button></header><nav></nav><section></section>';
document.body.append(dialog);
const area=dialog.querySelector('section'),nav=dialog.querySelector('nav');
dialog.querySelector('button').onclick=()=>dialog.close();
const el=(tag,text,parent=area,cls='')=>{
 const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n;
};
function button(label,fn,p=area){
 const n=el('button',label,p);n.onclick=fn;return n;
}
function field(label,type,value,p=area,attrs={}){
 const wrap=el('label',label,p),input=el(type==='select'?'select':'input','',wrap);
 if(type==='select')for(const [v,t] of value)el('option',t,input).value=v;
 else Object.assign(input,{type,value,...attrs});
 return input;
}
function stats(items,p=area){
 const grid=el('div','',p,'desk-grid');
 for(const [title,value] of items){const card=el('div',title,grid);el('strong',value,card)}
}
function line(values,w=116,h=30,bounds){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('aria-hidden','true');
 const valid=values.filter(Number.isFinite),lo=bounds?.[0]??Math.min(...valid),hi=bounds?.[1]??Math.max(...valid);
 let pen=false,d='';
 values.forEach((v,i)=>{
  if(!Number.isFinite(v)){pen=false;return}
  d+=(pen?'L':'M')+(2+(w-4)*i/Math.max(values.length-1,1))+' '+(hi===lo?h/2:h-3-(h-6)*(v-lo)/(hi-lo))+' ';
  pen=true;
 });
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',d);path.setAttribute('stroke','currentColor');path.setAttribute('fill','none');path.setAttribute('stroke-width','2.5');
 svg.append(path);
 if(w===92&&Number.isFinite(values.at(-1))){
  const dot=document.createElementNS(svg.namespaceURI,'circle');
  dot.setAttribute('cx',w-2);dot.setAttribute('cy',hi===lo?h/2:h-3-(h-6)*(values.at(-1)-lo)/(hi-lo));
  dot.setAttribute('r',2.9);dot.setAttribute('fill','currentColor');svg.append(dot);
 }
 return svg;
}
let priorRanks={},lastView,summary,previous;
const snapshotKey=departmentKey('desk.last.v1');
window.updateDesk=()=>{
 const span=days(),previousRows=range(offset(S.from,-span),offset(S.from,-1));
 const groups=new Map();
 for(const r of previousRows)if(visibleRep(r.rep)){if(!groups.has(r.rep))groups.set(r.rep,[]);groups.get(r.rep).push(r)}
 const ranking=[...groups].map(([name,data])=>[name,totals(data)[S.metric],new Set(data.map(r=>r.date)).size]).filter(a=>Number.isFinite(a[1])).sort((a,b)=>b[1]-a[1]);
 priorRanks=new Map(ranking.map(([name,value,n],i)=>[name,[ranking.findIndex(r=>r[1]===value)+1,n]]));
 for(const key of ['trend','fun','representatives','performance-intelligence']){
  const section=['trend','fun'].includes(key)?get(key)?.closest('.card'):get(key);
  section?.classList.toggle('desk-hide',defaults.hidden?.includes(key)===true);
 }
 if(window.sharedReady&&sharedReportingActive&&S.rows!==lastView){
  lastView=S.rows;
  const dates=daily(rows());
  if(dates.length){
   previous??=read(snapshotKey,{});
   const {issued,sets,orders,revenue}=totals(rows());summary={date:dates.at(-1).date,issued,sets,orders,revenue,days:dates.length};
   write(snapshotKey,summary);
  }
 }
};
// Reuse each rep's daily totals while sorting, searching and switching metrics.
let traceRows,traceRange;
const traces=new Map();
window.repTrace=(row,name,r,data)=>{
 const period=S.from+'~'+S.to;
 if(traceRows!==S.rows||traceRange!==period){traceRows=S.rows;traceRange=period;traces.clear()}
 if(!traces.has(r.name))traces.set(r.name,daily(data));
 const points=traces.get(r.name),values=points.map(d=>d[S.metric]),prior=priorRanks.get(r.name);
 const label=MET[S.metric][0],cell=name.parentNode;
 if(values.filter(Number.isFinite).length>1){
  // Keep long histories legible by aggregating into at most 14 intervals.
  const size=Math.ceil(points.length/14),buckets=[];
  for(let i=0;i<points.length;i+=size){
   const group=points.slice(i,i+size),v=totals(group)[S.metric];
   buckets.push(v==null?null:['close','rpa','setRate','cancel'].includes(S.metric)?v:v/group.filter(d=>Number.isFinite(d[S.metric])).length);
  }
  const chart=line(buckets,92,28);chart.classList.add('rep-line');cell.append(chart);
  cell.title=label+(size>1?' · '+size+'-day intervals':'')+' · Best day in selection '+MET[S.metric][1](Math.max(...values.filter(Number.isFinite)));
 }
 if(prior&&r.rank&&prior[1]===values.length){
  const delta=prior[0]-r.rank;
  const n=el('small',delta>0?' ↑'+delta:delta<0?' ↓'+(-delta):' →',row.cells[0]);
  n.title='Rank change from preceding '+days()+' days';
 }
};
let timer;
function open(i){
 clearInterval(timer);timer=null;area.replaceChildren();
 [...nav.children].forEach((n,k)=>n.setAttribute('aria-pressed',String(k===i)));
 dialog.classList.toggle('meeting',i===5);
 el('small',siteDepartment.name+'  /  '+S.from+' – '+S.to+(range().some(r=>r.sample)?' · Sample':''),area);
 [inbox,recovery,replay,compare,coaching,meeting,layout][i]();
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
labels.forEach((s,i)=>button(s,()=>open(i),nav));
dialog.onclose=()=>clearInterval(timer);
get('desk-open').onclick=()=>open(0);
get('ask-chart').onclick=()=>{
 get('cosmo-launch').click();
 const input=get('ask-question');
 input.value='Explain '+MET[S.metric][0]+' for '+siteDepartment.name+' from '+S.from+' to '+S.to+'. What should I review first?';
 input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
};
const prefix=departmentKey('cancelsave.huddle-canvas.v1')+'.';
async function inbox(){
 el('h2','What changed?');
 if(summary&&previous?.date){
  el('p','Published totals since your last visit on this browser · '+previous.date+' → '+summary.date+' (report dates)');
  stats(['issued','sets','orders','revenue'].map(k=>{
   const d=summary[k]-previous[k];
   return [MET[k][0],[summary[k],previous[k]].every(Number.isFinite)?(d>0?'+':'')+MET[k][1](d):'—'];
  }));
 }else el('p',summary?'Baseline saved. Changes will appear on your next visit.':'Waiting for shared reporting data.');
 el('h3','Needs attention');
 const cur=daily(range()),prev=daily(range(offset(S.from,-days()),offset(S.from,-1)));
 const a=sum(cur).issued,b=sum(prev).issued;
 const change=compareMetric(a,b,cur.length,days());
 if(!cur.length)el('p','No reports in this window.');
 else if(change.direction==='missing'||cur.length!==prev.length)el('p','Appointments issued · '+change.label+' · '+cur.length+' vs '+prev.length+' reporting days.');
 else el('p',a<b?N(b-a)+' fewer appointment'+(b-a===1?'':'s')+' issued than the prior period.':'Appointments issued held steady or improved.');
 const actions=el('div','',area,'desk-row');
 button('Plan recovery',()=>open(1),actions);button('Compare periods',()=>open(3),actions);
 button('Build huddle',()=>{dialog.close();get('huddle-open').click()},actions);
 const mission=el('div','',area);
 fetch(departmentApi('/api/bonus-missions'),{cache:'no-store'}).then(async response=>{
  if(!response.ok)return;
  const data=await response.json();
  const parts=[];
  if(data.submission?.status)parts.push('Your mission · '+data.submission.status);
  if(data.canReview){
    const review=await fetch(departmentApi('/api/bonus-missions/review'),{cache:'no-store'});
    if(review.ok){
      const count=(await review.json()).submissions.length;
      if(count)parts.push(count+(count===50?'+':'')+' awaiting review');
    }
  }
  if(parts.length){
   const link=el('a',parts.join(' · ')+' ↗',mission);
   link.href='/seasons?department='+siteDepartment.code+'#bonus-heading';
  }
 }).catch(()=>{});
 el('h3','Open huddle decisions · this browser');
 const list=el('div','',area);
 try{
  const items=await pendingBoards(prefix,'9999-12-31',range().some(r=>r.sample));
  if(!items.length)el('p','No open follow-ups.',list);
  for(const item of items)el('p',item.date+' · '+item.owner+' — '+item.text,list);
 }catch{el('p','Follow-ups unavailable.',list)}
}
function recovery(){
 el('h2','Recovery simulator');
 const data=daily(rows().filter(r=>r.date.startsWith(S.to.slice(0,7))&&r.date<=S.to&&Number.isFinite(r.issued)));
 if(!data.length)return el('p','Choose a report month with appointments issued.');
 const t=sum(data),pace=t.issued/data.length;
 const key=departmentKey('goal.'+data.at(-1).date);
 el('p','Month through '+data.at(-1).date+' · '+N(t.issued)+' issued · '+pace.toFixed(1)+' per reporting day. Enter your own target and remaining staffed days.');
 const grid=el('div','',area,'desk-fields'),saved=read(key,{});
 const goal=field('Monthly target','number',saved.target??'',grid,{min:1,placeholder:'Target'});
 const left=field('Days remaining','number',saved.left??'',grid,{min:0,max:31,placeholder:'Working days'});
 const rate=t.contacts>0?t.issued/t.contacts:null;
 if(!rate||data.some(d=>d.contacts==null))el('p','Contact history is unavailable or conversion is zero. Adjust the sliders to test a scenario.',area);
 const sliders=[['Contacts per day',Math.round(t.contacts/data.length),Math.max(100,Math.ceil(2*t.contacts/data.length)),1],['Contact → issued %',Math.min(100,Math.round(rate*1000)/10),100,.1],['Staffing %',100,150,1],['Attendance %',100,100,1]];
 const inputs=sliders.map(([label,v,max,step])=>field(label,'range',v,grid,{min:0,max,step}));
 const out=el('div','',area);
 function update(){
  out.replaceChildren();
  inputs.forEach(n=>n.parentNode.firstChild.textContent=n.parentNode.firstChild.textContent.split(' · ')[0]+' · '+n.value);
  if(!goal.value||!left.value||!goal.checkValidity()||!left.checkValidity())return;
  const need=Math.max(0,goal.value-t.issued),n=Number(left.value);
  const [c,r,s,a]=inputs.map(x=>Number(x.value));
  const forecast=t.issued+Math.round(n*c*r/100*s/100*a/100);
  stats([['Needed / day',n?Math.ceil(need/n):need?'No days left':0],['At current pace',N(t.issued+n*pace)],['Scenario total',N(forecast)],['Gap to target',N(Math.max(0,goal.value-forecast))]],out);
  if(n&&need&&r*s*a>0)el('p','Required daily contacts at these settings · '+N(Math.ceil(need/n/(r*s*a/1000000))),out);
  el('p','Scenario assumes contacts scale with staffing and attendance. Estimates only.',out);
  button('Save target & days on this browser',e=>{e.target.textContent=write(key,{target:goal.value,left:left.value})?'Saved':'Storage unavailable'},out);
 }
 grid.oninput=update;update();
}
const notesKey=()=>window.deskProfile?departmentKey('desk.events.'+window.deskProfile):null;
const notes=()=>notesKey()?read(notesKey(),[]):[];
function replay(){
 el('h2','Shift replay · '+MET[S.metric][0]);
 const data=daily(range());
 if(!data.length)return el('p','Choose dates with reports.');
 const pos=field('Reporting day','range',0,area,{min:0,max:data.length-1});
 const out=el('div','',area);
 function refresh(){
  const i=Number(pos.value),point=data[i],fmt=MET[S.metric][1];
  out.replaceChildren();
  stats([['Report',point.date],['On this day',fmt(point[S.metric])],['Through this day',fmt(totals(range(S.from,point.date))[S.metric])]],out);
  out.append(line(data.map((v,j)=>j<=i?v[S.metric]:null),600,120));
  for(const n of notes().filter(n=>n.date===point.date))el('p',n.type+' · '+n.note,out);
 }
 pos.oninput=refresh;refresh();
 const play=button('Play',()=>{
  if(timer){clearInterval(timer);timer=null;play.textContent='Play';return}
  if(+pos.value===data.length-1)pos.value=0;
  play.textContent='Pause';
  timer=setInterval(()=>{if(document.hidden)return;pos.value=Number(pos.value)+1;refresh();if(+pos.value===data.length-1)play.click()},950);
 });
 button('Add event',()=>open(4));
}
function compare(){
 el('h2','Compare periods');
 const grid=el('div','',area,'desk-fields');
 const dates=[S.from,S.to,offset(S.from,-days()),offset(S.from,-1)].map((d,i)=>field(['A · From','A · Through','B · From','B · Through'][i],'date',d,grid));
 const out=el('div','',area);
 grid.oninput=()=>{
  out.replaceChildren();
  const [a,b,c,d]=dates.map(i=>i.value);
  if(![a,b,c,d].every(iso)||a>b||c>d)return el('p','Check the dates in both periods.',out);
  const left=range(a,b),right=range(c,d),x=totals(left),y=totals(right);
  const na=daily(left).length,nb=daily(right).length;
  el('p',na+' vs '+nb+' reporting days',out);
  const seriesA=daily(left),seriesB=daily(right);
  if(na&&nb){
   const format=MET[S.metric][1];
   const title=el('p','',out);
   const chart=el('div','',out,'desk-plot');
   const size=Math.max(na,nb);
   const values=[seriesA,seriesB].map(list=>Array.from({length:size},(_,i)=>list[i]?.[S.metric]??null));
   const both=values.flat().filter(Number.isFinite);
   if(both.length){
    const lo=Math.min(...both),hi=Math.max(...both);
    for(const group of values){
     const svg=line(group,600,104,[lo,hi]);
     chart.append(svg);
    }
    const cursor=el('i','',chart);
    const slider=field('Reporting day','range',0,out,{min:0,max:size-1});
    slider.oninput=()=>{
     const j=Number(slider.value);
     cursor.style.left=(j/Math.max(size-1,1)*100)+'%';
     title.textContent=MET[S.metric][0]+' · A '+(seriesA[j]?.date||'')+' '+format(values[0][j])+'   /   B '+(seriesB[j]?.date||'')+' '+format(values[1][j]);
    };
    slider.oninput();
   }
  }
  const table=el('table','',out),head=table.insertRow();
  for(const title of ['Metric','A','B','A vs B'])el('th',title,head);
  for(const [k,[name,fmt]] of Object.entries(MET)){
   const row=table.insertRow(),delta=compareMetric(x[k],y[k],na,1+(Date.parse(b)-Date.parse(a))/day).label;
   for(const v of [name,fmt(x[k]),fmt(y[k]),delta])row.insertCell().textContent=v;
  }
 };
 grid.oninput();
}
function coaching(){
 el('h2','Coaching & events');
 const names=[...new Set(rows().map(r=>r.rep).filter(visibleRep))].sort();
 const grid=el('div','',area,'desk-fields');
 const rep=field('Scope','select',[['','Department'],...names.map(n=>[n,n])],grid);
 const date=field('Event date','date',S.to,grid);
 const kind=field('Event','select',['Coaching','Staffing','Process','Training'].map(v=>[v,v]),grid);
 const note=field('Short label','text','',grid,{maxLength:80,placeholder:'e.g. Objection practice'});
 const detail=el('div','',area);
 function draw(){
  detail.replaceChildren();
  const data=range().filter(r=>!rep.value||r.rep===rep.value),t=totals(data);
  if(rep.value){
   const team=totals(range());
   el('h3','Performance fingerprint · '+rep.value,detail);
   for(const [k,label] of [['setRate','Set'],['demoRate','Demo'],['close','Close']]){
    const track=el('div','',detail,'desk-track');
    el('span',label+' '+P(t[k]),track);
    const bar=el('meter','',track);bar.min=0;bar.max=Math.max(1,t[k]||0,team[k]||0);bar.value=t[k]||0;
    el('small',team[k]!=null&&t[k]!=null?((t[k]-team[k])*100).toFixed(1)+' pts vs team':'No comparison',track);
   }
  }
  stats([['Set rate',P(t.setRate)],['Demo rate',P(t.demoRate)],['Close rate',P(t.close)],['Best issued day',N(daily(data).map(v=>v.issued).filter(Number.isFinite).sort((a,b)=>b-a)[0])]],detail);
 }
 rep.onchange=draw;draw();
 el('p','Saved on this browser for this profile. Keep notes free of sensitive information.');
 const msg=el('small','');
 const saveBtn=button('Log event',()=>{
  if(!iso(date.value)||!note.value.trim()){msg.textContent='Enter a date and label. ';return}
  if(write(notesKey(),[{date:date.value,rep:rep.value,type:kind.value,note:note.value.trim()},...notes()])){
   open(4);decorate();trend();
  }else msg.textContent='Storage unavailable.';
 });
 saveBtn.disabled=!notesKey();
 if(saveBtn.disabled)msg.textContent='Profile required to save. ';
 el('h3','Appointments issued · 7 days before and after');
 notes().forEach((n,i)=>{
  const data=rows().filter(r=>!n.rep||r.rep===n.rep);
  const period=(a,b)=>daily(range(offset(n.date,a),offset(n.date,b),data)).filter(d=>Number.isFinite(d.issued));
  const pre=period(-7,-1),post=period(1,7);
  const avg=list=>list.length?(sum(list).issued/list.length).toFixed(1)+' / day ('+list.length+' days)':'Pending';
  const card=el('div','',area,'desk-entry');
  el('strong',n.date+' · '+(n.rep||'Team')+' · '+n.type,card);
  el('p',n.note,card);el('small',avg(pre)+' → '+avg(post),card);
  button('Remove',e=>{if(e.target.textContent==='Remove'){e.target.textContent='Confirm removal';return}
   if(write(notesKey(),notes().filter((_,j)=>i!==j))){open(4);decorate()}},card);
 });
}
function meeting(){
 const data=range(),t=totals(data);
 el('h2',siteDepartment.name);
 el('p',new Set(data.map(r=>r.date)).size+' reporting days');
 stats(['issued','sets','orders','revenue','close','rpa'].map(k=>[MET[k][0],MET[k][1](t[k])]));
 el('h3',MET[S.metric][0]+' by reporting day');area.append(line(daily(data).map(d=>d[S.metric]),700,105));
 button('Previous period',()=>{const n=days();S.from=offset(S.from,-n);S.to=offset(S.to,-n);render();open(5)});
 button('Next period',()=>{const n=days();S.from=offset(S.from,n);S.to=offset(S.to,n);render();open(5)});
}
function layout(){
 el('h2','My dashboard');
 el('p','Choose visible sections and remember the current metric and dates on this browser.');
 const grid=el('div','',area,'desk-fields');
 const options=[['trend','Trend'],['fun','Funnel'],['representatives','Leaderboard'],['performance-intelligence','Briefing']].map(([id,label])=>field(label,'checkbox',id,grid,{checked:!defaults.hidden?.includes(id)}));
 const period=field('Remember these dates','checkbox','yes',grid,{checked:!!defaults.from});
 const home=field('Favorite department','checkbox','yes',grid,{checked:read('desk.favorite')===siteDepartment.code});
 button('Save layout',e=>{
  Object.assign(defaults,{metric:S.metric,hidden:options.filter(n=>!n.checked).map(n=>n.value),from:period.checked?S.from:null,to:period.checked?S.to:null});
  if(home.checked)write('desk.favorite',siteDepartment.code);
  else if(read('desk.favorite')===siteDepartment.code)write('desk.favorite',null);
  e.target.textContent=write(prefs,defaults)?'Layout saved':'Storage unavailable';render();
 });
}
const markers=el('div','',get('trend').parentNode,'desk-events');
function decorate(){
 markers.replaceChildren();
 for(const n of notes().filter(n=>inRange(n)))button(n.date.slice(5)+' · '+n.type,()=>open(4),markers).title=n.note;
}
window.deskEvents=()=>notes().filter(n=>inRange(n)).map(n=>n.date.slice(0,S.grain==='month'?7:10));
window.addEventListener('desk-profile',()=>{decorate();if(markers.childElementCount)trend()});
get('desk-open').addEventListener('click',decorate);
const update=window.updateDesk;
window.updateDesk=()=>{update();decorate()};
if(document.documentElement.classList.contains('v51-ready'))render();
else document.addEventListener('DOMContentLoaded',()=>{if(!document.documentElement.classList.contains('v51-ready'))render()},{once:true});
