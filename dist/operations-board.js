import {monthlyChange} from './monthly-change.js';

const number = new Intl.NumberFormat('en-US');
const month = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const date = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const parseDate = value => new Date(value+'T00:00:00Z');

function reportChart(values,id){
  const graph=document.createElementNS('http://www.w3.org/2000/svg','svg');
  graph.setAttribute('viewBox','0 0 300 68');
  graph.setAttribute('class','board-line');
  graph.setAttribute('role','img');
  const low=Math.min(...values), high=Math.max(...values);
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const y=v=>high===low?32:53-43*(v-low)/(high-low);
  const points=values.map((v,i)=>[6+288*i/(values.length-1),y(v)]);
  const path='M'+points.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join(' L');
  const end=y(values.at(-1));
  const summary='Daily appointments issued · Low '+low+' · Average '+mean.toFixed(1)+' · High '+high+' · Latest '+values.at(-1);
  graph.setAttribute('aria-label',summary);
  graph.innerHTML=`<title>${summary}</title>
    <defs><linearGradient id="wash-${id}" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".18"/>
      <stop offset="1" stop-color="currentColor" stop-opacity=".01"/>
    </linearGradient></defs>
    <path d="M6 10H294M6 63H294" stroke="currentColor" opacity=".1"/>
    <path d="${path} V63H6Z" fill="url(#wash-${id})"/>
    <path d="M6 ${y(mean)}H294" stroke="currentColor" stroke-opacity=".33" stroke-dasharray="3 4"/>
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="6" cy="${points[0][1]}" r="2.5" fill="currentColor"/>
    <circle cx="294" cy="${end}" r="6" fill="currentColor" opacity=".15"/>
    <circle cx="294" cy="${end}" r="3.8" fill="currentColor" stroke="white" stroke-width="1.4"/>`;
  return graph;
}

async function loadBoard() {
  const status = document.getElementById('operations-status');
  try {
    const response = await fetch('/api/department-performance',{cache:'no-store'});
    if(!response.ok) throw new Error('Monthly figures unavailable');
    const {periods,results} = await response.json();
    const label = month.format(parseDate(periods.current.from));
    const priorLabel = month.format(parseDate(periods.previous.from));
    document.getElementById('operations-departments-title').textContent='Appointments issued · '+label;
    for(const card of document.querySelectorAll('[data-operations-department]')) {
      const department = card.dataset.operationsDepartment;
      const getMonth = period => results.find(row => row.department===department&&row.month===period.from.slice(0,7));
      const current = getMonth(periods.current);
      try{if(JSON.parse(localStorage.getItem('desk.favorite'))===department)card.querySelector('.chooser-card-name').prepend('★ ')}catch{}
      const series=current?.spark??[];
      if(series.length>1)card.querySelector('[data-latest]').after(reportChart(series,department));
      const previous = getMonth(periods.previous);
      const trend = monthlyChange(current,previous,'issued');
      card.querySelector('.operations-label').hidden=true;
      const change = card.querySelector('[data-change]');
      if(Number.isFinite(current?.issued)) card.querySelector('[data-issued]').textContent=number.format(current.issued);
      change.textContent=trend.label;
      change.dataset.direction=trend.direction;
      change.title=trend.direction==='missing'?'Reporting days as a share of the current month':(current.days+' vs '+previous.days+' reporting days');
      const comparison=card.querySelector('[data-prior]');
      if(Number.isFinite(previous?.issued)) {
        comparison.textContent=priorLabel+' · '+number.format(previous.issued);
        comparison.hidden=false;
      }
      card.querySelector('[data-latest]').textContent=current?.latestDate
        ? 'Last report · '+date.format(parseDate(current.latestDate))
        : 'No reporting in '+label;
    }
    status.textContent='';
  } catch {
    status.textContent='Monthly figures are unavailable.';
  }
}

loadBoard();
