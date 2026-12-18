import {mountCanvas} from './huddle-canvas.js';

const day = 86400000;
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const shiftDate = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * day)
  .toISOString().slice(0, 10);

const metrics = [
  {key: 'orders', label: 'Net orders'},
  {key: 'issued', label: 'Appointments issued'},
  {key: 'close', label: 'Close rate'},
  {key: 'revenue', label: 'Net order revenue'},
];

export function buildHuddle(rows, end, aggregate, size=7) {
  if (!validDate(end)) return null;
  const from = shiftDate(end, 1-size), priorFrom = shiftDate(end, 1-size*2), priorEnd = shiftDate(end, -size);
  const relevant = rows.filter(row => validDate(row.date) && row.date >= priorFrom && row.date <= end);
  const source = relevant.some(row => !row.sample) ? relevant.filter(row => !row.sample) : relevant;
  const current = source.filter(row => row.date >= from);
  if (!current.length) return null;
  const prior = source.filter(row => row.date <= priorEnd);
  const currentDates = [...new Set(current.map(row => row.date))].sort();
  const priorDates = [...new Set(prior.map(row => row.date))].sort();
  const priorSet = new Set(priorDates);
  const matched = currentDates.filter(date => priorSet.has(shiftDate(date, -size)));
  const pairedPrior = new Set(matched.map(date => shiftDate(date, -size)));
  const all = aggregate(current);
  const comparison = matched.length ? aggregate(current.filter(row => matched.includes(row.date))) : {};
  const baseline = matched.length ? aggregate(prior.filter(row => pairedPrior.has(row.date))) : {};
  const result = metrics.map(metric => {
    const value = all[metric.key];
    const now = comparison[metric.key], before = baseline[metric.key];
    const delta = Number.isFinite(now) && Number.isFinite(before) ? now - before : null;
    return {...metric, value, now, before, delta, currentTotals: all, comparison, baseline};
  });
  return {from, end, priorFrom, priorEnd, currentDates, matched, sample: current.some(row => row.sample), metrics: result};
}

const number = new Intl.NumberFormat('en-US');
const dollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const percent = new Intl.NumberFormat('en-US',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1});
const points = new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const dateFormat = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const displayDate = date => dateFormat.format(new Date(date + 'T00:00:00Z'));
const span = (from,to) => displayDate(from) + ' – ' + displayDate(to);
function format(key,value) {
  if (!Number.isFinite(value)) return 'Unreported';
  return (key === 'revenue' ? dollars : key === 'close' ? percent : number).format(value);
}
function change(metric) {
  if (metric.delta === null) return 'No comparable value';
  if (metric.delta === 0) return 'No change';
  const amount = Math.abs(metric.delta);
  const label = metric.key === 'close' ? points.format(amount * 100) + ' pp' : format(metric.key,amount);
  return (metric.delta > 0 ? '+' : '−') + label;
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function mountHuddle({read, aggregate, logo, title = 'Cancel Save Huddle', canvasStoragePrefix}) {
  const get = id => document.getElementById(id);
  const dialog = get('huddle-dialog'), endDate = get('huddle-date'), report = get('huddle-report');
  const exportButton = get('huddle-export'), canvasOpen = get('huddle-canvas-open');
  const canvas = mountCanvas(get('huddle-canvas'), visible => {
    dialog.classList.toggle('is-huddle-canvas',visible);
    report.hidden = visible;
    exportButton.closest('.huddle-controls').hidden = visible;
    get('huddle-title').textContent = visible ? 'Huddle Canvas' : title;
    if (!visible && dialog.open) canvasOpen.focus();
  },canvasStoragePrefix);
  let latestBrief = null, size=7;
  const mode=get('huddle-span');
  mode.onchange=()=>{endDate.disabled=mode.value==='range';if(endDate.disabled)endDate.value=read().to;build()};
  canvasOpen.onclick = () => {
    if (!latestBrief) return;
    const snapshot = brief => {
      const issued = brief.metrics.find(metric => metric.key === 'issued');
      return {week:brief.end,days:size,raw:issued.value,range:span(brief.from,brief.end),
        value:format('issued',issued.value),change:change(issued),
        dates:brief.currentDates.map(displayDate),matched:brief.matched.map(displayDate),sample:brief.sample};
    };
    const rows = read().rows.filter(row => Boolean(row.sample) === latestBrief.sample);
    const latest = rows.reduce((last,row) => validDate(row.date) && row.date > last ? row.date : last,'');
    const newer = latest > latestBrief.end ? buildHuddle(rows,latest,aggregate,size) : null;
    canvas.open(snapshot(latestBrief), newer ? snapshot(newer) : null);
  };
  dialog.addEventListener('close',canvas.close);

  function build() {
    const current = read();
    size=mode.value==='range'?1+(Date.parse(current.to)-Date.parse(current.from))/day:7;
    const brief = size>0 ? buildHuddle(current.rows,endDate.value,aggregate,size):null;
    latestBrief = brief;
    report.replaceChildren();
    exportButton.disabled = !brief;
    canvasOpen.disabled = !brief;
    if (!brief) {
      report.append(element('p','No reporting rows in this period. Try another date range.'));
      return;
    }
    report.append(element('h3',span(brief.from, brief.end)));
    const previous = span(brief.priorFrom, brief.priorEnd);
    const coverage = brief.currentDates.length + ' reporting dates · Comparison with ' + previous + ' · ' +
      brief.matched.length + ' matched reporting dates' + (brief.sample ? ' · Sample data' : '');
    report.append(element('p',coverage,'huddle-coverage'));
    const grid = element('div','','huddle-grid');
    for (const metric of brief.metrics) {
      const detail = element('details','','huddle-metric');
      const summary = element('summary');
      summary.append(element('span',metric.label),element('strong',format(metric.key,metric.value)),
        element('span',change(metric),'huddle-change'));
      const evidence = element('div','','huddle-evidence');
      evidence.append(element('p','Dates used for comparison: ' +
        (brief.matched.length ? brief.matched.map(displayDate).join(', ') : 'none')));
      evidence.append(element('p','Matched values: ' + format(metric.key,metric.before) + ' → ' + format(metric.key,metric.now)));
      if (metric.key === 'close') {
        const fraction = totals => format('orders',totals.orders) + ' orders ÷ ' + format('demos',totals.demos) + ' demos';
        evidence.append(element('p','Selected period: ' + fraction(metric.currentTotals)));
        if (brief.matched.length) evidence.append(element('p','Matched dates: ' + fraction(metric.baseline) + ' → ' + fraction(metric.comparison)));
      }
      detail.append(summary,evidence);
      grid.append(detail);
    }
    report.append(grid);
    const action = element('section','','huddle-action');
    action.append(element('h4','Next week’s focus: Appointments Issued'));
    const issued = brief.metrics.find(metric => metric.key === 'issued');
    const nextStep = issued.delta === null
      ? 'Confirm issued counts are recorded each reporting day so you can compare periods.'
      : issued.delta < 0
        ? 'Review appointment sets that have yet to be issued and identify what’s holding them up.'
        : 'Check Appointments Issued daily and agree on when to review next week’s total.';
    action.append(element('p',nextStep));
    report.append(action);
  }

  function openWeek(weekEnding) {
    mode.value='week';endDate.disabled=false;endDate.value = weekEnding;
    build();
    if (!dialog.open) dialog.showModal();
    return true;
  }

  get('huddle-open').onclick = () => {
    const {rows,to} = read();
    const dates = rows.filter(row => validDate(row.date)).map(row => row.date).sort();
    const lastInScope = dates.filter(date => date <= to).at(-1);
    if(validDate(read().from)&&validDate(to)&&read().from<=to){
      mode.value='range';mode.onchange();dialog.showModal();
    }else openWeek(lastInScope || dates.at(-1) || '');
  };
  endDate.onchange = build;
  get('huddle-close').onclick = () => dialog.close();
  exportButton.onclick = () => {
    if (exportButton.disabled) return;
    const frame = document.createElement('iframe');
    frame.title = 'Print huddle briefing';
    frame.className = 'huddle-print-frame';
    frame.onload = () => {
      const doc = frame.contentDocument;
      doc.title = title + ' ' + endDate.value;
      const style = doc.createElement('style');
      style.textContent = '@page{size:letter;margin:.55in}body{font:11pt system-ui;color:#18322e;margin:0}header{border-bottom:3px solid #007b70;padding-bottom:12px}img{width:150px;max-height:55px;object-fit:contain;object-position:left}h1{margin:8px 0 0;font-size:24pt}h3{margin-bottom:5px}.huddle-coverage,.huddle-evidence{color:#425a55;font-size:9pt}.huddle-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.huddle-metric,.huddle-action{border:1px solid #a7c3bc;border-radius:8px;padding:10px;break-inside:avoid}.huddle-action{margin-top:12px}h4,p{margin:5px 0}summary span,summary strong{display:block}summary strong{font-size:17pt}summary::marker{content:""}';
      doc.head.append(style);
      const header = doc.createElement('header');
      if (logo.startsWith('data:image/png;')) {
        const image = doc.createElement('img');
        image.src = logo;
        image.alt = 'Renewal by Andersen';
        header.append(image);
      }
      header.append(element('h1',title));
      const clone = report.cloneNode(true);
      clone.querySelectorAll('details').forEach(detail => detail.open = true);
      doc.body.append(header,clone);
      const print = () => {
        frame.contentWindow.addEventListener('afterprint',() => frame.remove(),{once:true});
        frame.contentWindow.focus();
        frame.contentWindow.print();
      };
      const image = doc.querySelector('img');
      if (image && !image.complete) {
        image.addEventListener('load',print,{once:true});
        image.addEventListener('error',print,{once:true});
      } else print();
    };
    frame.srcdoc = '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body></html>';
    document.querySelector('.huddle-print-frame')?.remove();
    document.body.append(frame);
  };
  return {openWeek};
}
