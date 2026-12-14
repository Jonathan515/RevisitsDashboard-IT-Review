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

function demoRows(id) {
  const variation=Object.keys(departments).indexOf(id)+1;
  return Array.from({length:5},(_,i)=>({
    date:isoShift(today(),-i),rep:'Sample rep '+(i%2+1),issued:variation*3+i,sets:variation*4+i+1,
    demos:variation*2+i,orders:variation+i%2,revenue:(variation+i%2)*8500,
  }));
}

function source(id) { return sample?demoRows(id):live[id]?.rows??[]; }

function setDefaultDate() {
  const dates=active.flatMap(id=>source(id).map(row=>row.date)).sort();
  get('period-end').value=dates.at(-1)||today();
}

function render() {
  const to=get('period-end').value;
  if(!to) return;
  const from=isoShift(to,-6);
  get('period-label').textContent=from+' to '+to;
  get('load-status').textContent=sample?'':!loaded?'Loading department reports…':active.some(id=>live[id]?.error)?'Some reports could not load. Refresh the page to try again.':'';
  const groups=active.map(id=>({id,rows:matching(source(id),from,to),failed:!sample&&Boolean(live[id]?.error)}));
  const combined=groups.flatMap(group=>group.rows);
  const totals=summarizeDepartments(combined);
  const covered=groups.filter(group=>group.rows.length).length;
  const unavailable=groups.filter(group=>group.failed).length;
  get('coverage').textContent=covered+' of 3 departments reporting for this week.'+(unavailable?' '+unavailable+' could not load.':'');
  get('print').disabled=!combined.length;
  const cards=definitions.map(([key,name,format])=>{
    const card=element('article');
    card.append(element('p',name),element('strong',value(format,totals[key])));
    return card;
  });
  get('metrics').replaceChildren(...cards);
  const table=get('breakdown');
  table.replaceChildren();
  const heading=table.createTHead().insertRow();
  for(const label of ['Department','Reporting days',...definitions.map(([,name])=>name)]) {
    const cell=element('th',label);
    cell.scope='col';
    heading.append(cell);
  }
  const body=table.createTBody();
  for(const group of groups) {
    const summary=summarizeDepartments(group.rows), row=body.insertRow();
    const title=element('th');
    title.scope='row';
    const link=element('a',departments[group.id]);
    link.href=paths[group.id];
    title.append(link);
    row.append(title);
    row.insertCell().textContent=group.failed?'Unavailable':summary.dates||'No report';
    for(const [key,,format] of definitions) row.insertCell().textContent=value(format,summary[key]);
  }
}

async function load(id) {
  try {
    const response=await fetch(endpoint(id),{cache:'no-store'});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error);
    return [id,data];
  } catch(error) {
    return [id,{rows:[],error:error.message}];
  }
}

async function refresh() {
  live=Object.fromEntries(await Promise.all(active.map(load)));
  setDefaultDate();
  get('period-end').disabled=false;
  loaded=true;
  render();
}

get('workspace-type').textContent='All-department huddle';
get('workspace-description').textContent='Cancel Save, Resale, and Revisits in one weekly view.';
document.querySelector('[data-nav="all"]')?.setAttribute('aria-current','page');
get('period-end').onchange=render;
get('print').onclick=()=>window.print();
get('sample').onclick=()=>{
  sample=!sample;
  get('sample').setAttribute('aria-pressed',String(sample));
  get('sample').textContent=sample?'Back to live reports':'Try sample data';
  get('sample-notice').hidden=!sample;
  setDefaultDate();
  get('period-end').disabled=false;
  render();
};
refresh();
