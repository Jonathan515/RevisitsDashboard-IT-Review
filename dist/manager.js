import {monthlyChange} from './monthly-change.js';

const workspaces = [
  {id:'cancel',name:'Cancel Save',path:'/cancel-save'},
  {id:'resale',name:'Resale',path:'/resale'},
  {id:'revisits',name:'Revisits',path:'/revisits'},
];
const number = new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const rate = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1});
const months = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const monthLabel = value => months.format(new Date(value+'T00:00:00Z'));
const metrics = [
  {key:'issued',name:'Appointments Issued',format:number},
  {key:'sets',name:'Appointments Set',format:number},
  {key:'orders',name:'Net Orders',format:number},
  {key:'revenue',name:'Net Order Revenue',format:money},
  {key:'close',name:'Close Rate',format:rate},
];
const cellValue = (format,value) => Number.isFinite(value)?format.format(value):'—';


function el(tag,text,className) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  if(className) node.className=className;
  return node;
}

function departmentMonths(workspace,results,periods) {
  const find = period => results.find(row=>row.department===workspace.id&&row.month===period.from.slice(0,7));
  return {...workspace,current:find(periods.current),previous:find(periods.previous)};
}

function renderOverview(departments,periods,metric) {
  const entries = departments.map(department => ({
    department,trend:monthlyChange(department.current,department.previous,metric.key),
  }));
  const scale = Math.max(...entries.map(({trend}) => Math.abs(trend.delta ?? 0)));
  const comparable = entries.filter(({trend}) => Number.isFinite(trend.delta)).sort((a,b) => b.trend.delta-a.trend.delta);
  const strongest = comparable[0];
  const weakest = comparable.at(-1);
  const highlights = [];
  if(strongest?.trend.delta>0) highlights.push('Largest increase '+strongest.trend.label+' ('+comparable.filter(({trend})=>trend.delta===strongest.trend.delta).map(({department})=>department.name).join(', ')+')');
  if(weakest?.trend.delta<0) highlights.push('Largest decrease '+weakest.trend.label+' ('+comparable.filter(({trend})=>trend.delta===weakest.trend.delta).map(({department})=>department.name).join(', ')+')');
  elHighlight.textContent = highlights.join(' · ') || (comparable.length ? 'No change across comparable departments.' : 'No percentage comparison for this metric.');
  const month = monthLabel(periods.current.from);
  const baseline = monthLabel(periods.previous.from);
  const cards = entries.map(({department,trend}) => {
    const card = el('article',null,'manager-snapshot');
    card.dataset.department = department.id;
    const link = el('a',department.name,'manager-snapshot-link');
    link.href = '#manager-'+department.id;
    link.addEventListener('click',()=>{document.getElementById('manager-'+department.id).querySelector('details').open=true});
    const stats = el('div',null,'manager-snapshot-stats');
    const value = el('div');
    value.append(el('span',month,'manager-month'),el('strong',cellValue(metric.format,department.current?.[metric.key])));
    const badge = el('span',trend.label,'manager-trend');
    badge.dataset.direction = trend.direction;
    stats.append(value,badge);
    const bar = el('div',null,'manager-track');
    bar.setAttribute('aria-hidden','true');
    if(trend.delta) {
      const fill = el('i');
      fill.dataset.direction = trend.direction;
      fill.style.width = (Math.abs(trend.delta)/scale*50)+'%';
      bar.append(fill);
    }
    card.append(link,stats,bar,el('p',baseline+' · '+cellValue(metric.format,department.previous?.[metric.key]),'manager-snapshot-prior'));
    if(trend.direction!=='missing'&&metric.key==='issued' && Number.isFinite(department.current?.issued) && Number.isFinite(department.previous?.issued)) {
      const button = el('button','Ask Ren why','manager-explain');
      button.type='button';
      button.setAttribute('aria-label','Why did Appointments Issued change for '+department.name+'?');
      button.onclick=()=>document.dispatchEvent(new CustomEvent('manager-ren-question',{
        detail:'Why did Appointments Issued change for '+department.name+'?',
      }));
      card.append(button);
    }
    return card;
  });
  document.getElementById('manager-chart').replaceChildren(...cards);
}

function departmentCard(workspace,periods) {
  const {current,previous} = workspace;
  const comparisons=metrics.map(metric=>monthlyChange(current,previous,metric.key));
  const counts={up:0,down:0,flat:0};
  for(const item of comparisons) if(item.direction!=='missing') counts[item.direction]++;
  const comparisonCount=counts.up+counts.down+counts.flat;
  const countsLabel=Object.entries(counts).filter(([,count])=>count>0).map(([direction,count])=>count+' '+(direction==='flat'?'unchanged':direction)).join(' · ');
  let overall='No comparable metrics';
  if(!current) overall='No report for the selected month';
  else if(comparisonCount) overall=(counts.up&&counts.down?'Mixed performance':counts.up?'Metrics trending up':counts.down?'Metrics trending down':'Metrics steady')+' · '+countsLabel;
  const card=el('section',null,'manager-card');
  card.dataset.department=workspace.id;
  const title=el('h2',workspace.name);
  card.id='manager-'+workspace.id;
  title.id=card.id+'-title';
  card.setAttribute('aria-labelledby',title.id);
  const header=el('header',null,'manager-card-header');
  const intro=el('div');
  intro.append(title,el('p',overall,'manager-assessment'),
    el('p',(current?.days??0)+' reporting days in '+monthLabel(periods.current.from)+' · '+
      (previous?.days??0)+' in '+monthLabel(periods.previous.from),'manager-coverage'));
  const link=el('a','Open '+workspace.name);
  link.href=workspace.path;
  header.append(intro,link);
  card.append(header);
  const scroll=el('div',null,'table-scroll'), table=el('table');
  table.setAttribute('aria-label',workspace.name+' monthly metrics');
  const head=table.createTHead().insertRow();
  for(const label of ['Metric',monthLabel(periods.current.from),monthLabel(periods.previous.from),'Change (%)']){
    const th=el('th',label);
    th.scope='col';
    head.append(th);
  }
  const body=table.createTBody();
  metrics.forEach((metric,i)=>{
    const row=body.insertRow(), name=el('th',metric.name);
    name.scope='row';
    row.append(name);
    row.insertCell().textContent=cellValue(metric.format,current?.[metric.key]);
    row.insertCell().textContent=cellValue(metric.format,previous?.[metric.key]);
    const comparison=row.insertCell();
    comparison.textContent=comparisons[i].label;
    comparison.className='manager-trend';
    comparison.dataset.direction=comparisons[i].direction;
  });
  scroll.append(table);
  const detail=el('details');
  const summary=el('summary','Monthly metrics');
  summary.setAttribute('aria-label',workspace.name+' monthly metrics');
  detail.append(summary,intro.querySelector('.manager-coverage'),scroll);
  detail.open=location.hash==='#'+card.id;
  card.append(detail);
  return card;
}

async function load() {
  const status=document.getElementById('manager-status'), retry=document.getElementById('manager-retry');
  retry.hidden=true;
  status.textContent='Loading department performance…';
  try {
    const response=await fetch('/api/department-performance',{cache:'no-store'});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error);
    const {periods,results}=data;
    document.getElementById('manager-period').textContent=monthLabel(periods.current.from)+' vs. '+monthLabel(periods.previous.from);
    const departments = workspaces.map(workspace=>departmentMonths(workspace,results,periods));
    document.getElementById('manager-departments').replaceChildren(...departments.map(workspace=>departmentCard(workspace,periods)));
    const matrix=el('details',null,'team-matrix');
    matrix.append(el('summary','Compare all metrics'));
    const table=el('table'),head=table.insertRow();
    head.append(el('th','Month over month'));
    for(const d of departments)head.append(el('th',d.name));
    for(const m of metrics){
      const row=table.insertRow();row.append(el('th',m.name));
      for(const d of departments){
        const td=row.insertCell(),change=monthlyChange(d.current,d.previous,m.key);
        td.textContent=change.label;
        td.dataset.delta=change.direction;
        td.title=cellValue(m.format,d.current?.[m.key])+' vs '+cellValue(m.format,d.previous?.[m.key]);
      }
    }
    matrix.append(table);
    document.getElementById('manager-overview').after(matrix);
    const updateOverview = () => renderOverview(departments,periods,metrics.find(metric=>metric.key===metricPicker.value));
    metricPicker.onchange = updateOverview;
    updateOverview();
    document.getElementById('manager-overview').hidden=false;
    document.getElementById('manager-detail-heading').hidden=false;
    const exportButton=document.getElementById('manager-export-deck');
    const exportStatus=document.getElementById('manager-export-status');
    exportButton.hidden=false;
    exportButton.onclick=async () => {
      exportButton.disabled=true;
      exportStatus.textContent='Preparing PowerPoint…';
      try {
        const {downloadDeck}=await import('./manager-deck.js');
        await downloadDeck({
          current:monthLabel(periods.current.from), previous:monthLabel(periods.previous.from),
          month:periods.current.from.slice(0,7), departments, metrics,
        });
        exportStatus.textContent='PowerPoint downloaded.';
      } catch(error) {
        exportStatus.textContent=error.message||'Could not export PowerPoint. Try again.';
      } finally {
        exportButton.disabled=false;
      }
    };
    status.textContent='';
  } catch(error) {
    status.textContent=error.message||'Could not load department performance.';
    retry.hidden=false;
  }
}
window.addEventListener('hashchange',()=>{
  const detail=document.getElementById(location.hash.slice(1))?.querySelector('.manager-card details');
  if(detail) detail.open=true;
});
const elHighlight = document.getElementById('manager-highlight');
const metricPicker = document.getElementById('manager-metric');
for(const metric of metrics) {
  const option = el('option',metric.name);
  option.value = metric.key;
  metricPicker.append(option);
}
document.getElementById('manager-ask-ren').onclick=()=>document.getElementById('cosmo-launch').click();
document.getElementById('manager-retry').onclick=load;
load();

// Follow this viewer's latest department outfit on the shared manager screen.
if(document.body.dataset.renScope==='manager'){
  import('./rewards.js').then(({dressRen,profile})=>{
    const launch=document.getElementById('cosmo-launch');
    let active,cache={},requestId=0;
    async function sync(){
      const id=++requestId;
      const read=async dept=>{
        const r=await fetch('/api/supervisor-quest'+(dept==='cancel'?'':'?department='+dept),{cache:'no-store'});
        if(!r.ok)throw Error();
        return r.json();
      };
      try{
        cache.cancel??=await read('cancel');
        const recent=localStorage.getItem('ren-recent:'+cache.cancel.profileKey);
        active=['resale','revisits'].includes(recent)?recent:'cancel';
        cache[active]??=await read(active);
        if(id===requestId)dressRen(launch,profile(cache[active],active),active,cache[active]);
      }catch{/* Keep the standard launcher if preferences are unavailable. */}
    }
    sync();
    window.addEventListener('storage',e=>{if(/^ren-(style|recent|vault):/.test(e.key))sync()});
    window.addEventListener('pageshow',e=>{if(e.persisted){cache={};sync()}});
  });
}
