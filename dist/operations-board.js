import {compareMetric} from './monthly-change.js';

const number = new Intl.NumberFormat('en-US');
const month = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const date = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const parseDate = value => new Date(value+'T00:00:00Z');

async function loadBoard() {
  const status = document.getElementById('operations-status');
  try {
    const response = await fetch('/api/department-performance',{cache:'no-store'});
    if(!response.ok) throw new Error('Monthly figures unavailable');
    const {periods,results} = await response.json();
    const label = month.format(parseDate(periods.current.from));
    const priorLabel = month.format(parseDate(periods.previous.from));
    for(const card of document.querySelectorAll('[data-operations-department]')) {
      const department = card.dataset.operationsDepartment;
      const getMonth = period => results.find(row => row.department===department&&row.month===period.from.slice(0,7));
      const current = getMonth(periods.current);
      const previous = getMonth(periods.previous);
      const trend = compareMetric(current?.issued,previous?.issued);
      const change = card.querySelector('[data-change]');
      if(Number.isFinite(current?.issued)) card.querySelector('[data-issued]').textContent=number.format(current.issued);
      change.textContent=trend.label;
      change.dataset.direction=trend.direction;
      const comparison=card.querySelector('[data-prior]');
      if(Number.isFinite(previous?.issued)) {
        comparison.textContent=priorLabel+' · '+number.format(previous.issued);
        comparison.hidden=false;
      }
      card.querySelector('[data-latest]').textContent=current?.latestDate
        ? 'Latest report in '+label+' · '+date.format(parseDate(current.latestDate))
        : 'No reporting in '+label;
    }
    status.textContent='';
  } catch {
    status.textContent='Monthly figures are unavailable.';
  }
}

loadBoard();
