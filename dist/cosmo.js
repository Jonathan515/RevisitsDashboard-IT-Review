const byId = id => document.getElementById(id);
const fields = ['contacts', 'attempts', 'sets', 'issued', 'canceled', 'netIssued', 'demos', 'orders', 'revenue',
  'sameDay', 'nextDay', 'notHome', 'noDemo', 'leads'];
const columns = [
  ['Contacts', 'contacts'], ['Appointments set', 'sets'], ['Canceled', 'canceled'],
  ['Cancel rate', 'cancelRate'], ['Net issued', 'netIssued'], ['Demos', 'demos'],
  ['Net orders', 'orders'], ['Revenue', 'revenue'],
];
const count = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const percent = new Intl.NumberFormat('en-US', {style: 'percent', maximumFractionDigits: 1});
const format = (field, value) => value == null ? '—' :
  (field === 'revenue' ? money : field === 'cancelRate' ? percent : count).format(value);
const reportDateFormat=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
const dateLabel=date=>reportDateFormat.format(new Date(date+'T00:00:00Z'));

let sharedRows = null;
async function loadSharedReporting() {
  try {
    const response = await fetch(departmentApi('/api/team-data'), {cache: 'no-store'});
    if (response.ok) {
      const data = await response.json();
      sharedRows = data.rows.length ? data.rows : null;
    }
  } catch {
    // The browser copy remains available when the network is unavailable.
  }
}

function readRows() {
  try {
    const data = sharedRows ? null : JSON.parse(localStorage.getItem(departmentKey('cxlsave.v1')));
    return (sharedRows ?? data?.rows ?? []).filter(row => !row.sample && row.rep !== '(team total)' &&
      /^\d{4}-\d{2}-\d{2}$/.test(row.date) && row.rep);
  } catch {
    return [];
  }
}

function summarize(rows) {
  const totals = Object.fromEntries(fields.map(field => {
    const values = rows.map(row => row[field]).filter(value =>
      value != null && value !== '' && Number.isFinite(Number(value)));
    return [field, values.length ? values.reduce((sum, value) => sum + Number(value), 0) : null];
  }));
  totals.cancelRate = totals.sets > 0 && totals.canceled != null ? totals.canceled / totals.sets : null;
  return totals;
}

function groupBy(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[field])) groups.set(row[field], []);
    groups.get(row[field]).push(row);
  }
  return groups;
}

function addText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderTable(id, firstColumn, entries) {
  const table = byId(id);
  table.replaceChildren();
  const heading = table.createTHead().insertRow();
  for (const label of [firstColumn, ...columns.map(([name]) => name)]) {
    addText(heading, 'th', label).scope = 'col';
  }
  const body = table.createTBody();
  for (const [name, totals] of entries) {
    const row = body.insertRow();
    addText(row, 'th', name).scope = 'row';
    for (const [, field] of columns) addText(row, 'td', format(field, totals[field]));
  }
}

function renderReport(day, dates, groups) {
  const index = dates.indexOf(day);
  const previousDay = dates[index - 1];
  const rows = groups.get(day);
  const totals = summarize(rows);
  const previous = previousDay ? summarize(groups.get(previousDay)) : null;
  const previousLabel = previousDay ? dateLabel(previousDay) : '';
  byId('comparison').textContent = previousDay ? 'Previous reporting date ' + previousLabel : 'First reporting date';
  const cards = byId('metrics');
  cards.replaceChildren();
  for (const [label, field] of columns) {
    const card = addText(cards, 'div', '');
    addText(card, 'dt', label);
    addText(card, 'dd', format(field, totals[field]));
  }

  renderTable('trend', 'Date', dates.slice(Math.max(0, index - 6), index + 1).reverse()
    .map(date => [dateLabel(date), summarize(groups.get(date))]));
  const visibleRows = rows.filter(row => siteDepartment.code!=='cancel' || /^(abigail castillo|michael ferrante|crystal koontz)$/i.test(row.rep.trim()));
  const reps = [...groupBy(visibleRows, 'rep')].map(([rep, records]) => [rep, summarize(records)])
    .sort((a, b) => (b[1].revenue ?? -Infinity) - (a[1].revenue ?? -Infinity) || a[0].localeCompare(b[0]));
  renderTable('reps', 'Representative', reps);

  const lines = [siteDepartment.name+' daily briefing | ' + dateLabel(day),
    ...columns.map(([label, field]) => label + ': ' + format(field, totals[field]))];
  if (previous) {
    lines.push('', 'Compared with ' + previousLabel);
    const comparable = columns.filter(([, field]) => ['revenue', 'sets', 'orders', 'cancelRate'].includes(field) &&
      previous[field] != null && totals[field] != null);
    for (const [label, field] of comparable) {
      const delta = totals[field] - previous[field];
      const value = field === 'cancelRate' ? (Math.abs(delta) * 100).toFixed(1) + ' pp' : format(field, Math.abs(delta));
      lines.push(label + ': ' + (delta > 0 ? '+' : delta < 0 ? '−' : '') + value);
    }
    if (!comparable.length) lines.push('No comparable metrics for these dates.');
  }
  const withCancellations = reps.filter(([, rep]) => rep.canceled > 0)
    .sort((a, b) => b[1].canceled - a[1].canceled || a[0].localeCompare(b[0]));
  lines.push('', 'Suggested follow-up');
  if (withCancellations.length) {
    lines.push('Review canceled appointments for ' + withCancellations.slice(0, 3)
      .map(([rep, data]) => rep + ' (' + count.format(data.canceled) + ')').join(', ') +
      ' and identify any cases eligible for a save follow-up.');
  } else {
    lines.push(totals.canceled > 0 ? 'Review team cancellations for eligible save follow-ups.' :
      totals.canceled == null ? 'Check whether the export includes cancellation counts.' :
      'No cancellations were recorded for this reporting date.');
  }
  lines.push('', 'Source: department reporting data. Cancel rate = canceled ÷ appointments set.');
  byId('brief').textContent = lines.join('\n');
  byId('copy-status').textContent = '';
}

function refresh() {
  const groups = groupBy(readRows(), 'date');
  const dates = [...groups.keys()].sort();
  const picker = byId('day');
  const selected = dates.includes(picker.value) ? picker.value : dates.at(-1);
  byId('empty').hidden = dates.length > 0;
  byId('report').hidden = dates.length === 0;
  picker.replaceChildren();
  for (const date of [...dates].reverse()) addText(picker, 'option', dateLabel(date)).value = date;
  if (!selected) return;
  picker.value = selected;
  picker.onchange = () => renderReport(picker.value, dates, groups);
  renderReport(selected, dates, groups);
}

if (byId('day')) {
  byId('ren-dashboard-link').href=siteDepartment.path;
  byId('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(byId('brief').textContent);
      byId('copy-status').textContent = 'Briefing copied.';
    } catch {
      byId('copy-status').textContent = 'Clipboard unavailable. Select and copy the briefing text.';
    }
  });
  window.addEventListener('storage', event => {
    if (event.key === departmentKey('cxlsave.v1') || event.key === null) refresh();
  });
  window.addEventListener('pageshow', () => loadSharedReporting().then(refresh));
  refresh();
}

const chat = byId('cosmo-chat');
const launch = byId('cosmo-launch');
const messages = byId('chat-messages');
const questionField = byId('ask-question');
const askStatus = byId('ask-status');
const submit = byId('ask-submit');
const history = [];
const managerChat = document.body.dataset.renScope === 'manager';
const greeting = byId('ren-greeting');
const gazeMotion = matchMedia('(prefers-reduced-motion: reduce)');
const greetings = [
  'Need a quick summary?',
  'Want to review the latest numbers?',
  'I can help draft a follow-up.',
];
if (byId('ren-dashboard-actions') && byId('huddle-dialog')) {
  greetings.push('Your huddle is one tap away.', 'Want to check Appointments Issued?');
}
const greetingInterval = 10000;
let nextGreeting = 0;
let greetingTimers = [];
let greetingAnimation;

function stopGreeting() {
  greetingTimers.forEach(clearTimeout);
  greetingTimers = [];
  greetingAnimation?.cancel();
  greetingAnimation = undefined;
  if (greeting) greeting.hidden = true;
}

function startGreeting() {
  if (!greeting) return;
  stopGreeting();
  if (questionField.value.trim() || submit.disabled) return;
  greeting.textContent = history.length||lastBrief?'Welcome back!':'Hi!';
  greeting.hidden = false;
  const tip = greetings[nextGreeting++ % greetings.length];
  if(gazeMotion.matches){greetingTimers=[setTimeout(stopGreeting,greetingInterval)];return}
  function show(text) {
    if (!chat.open || greeting.hidden) return;
    greeting.textContent = text;
    if (!gazeMotion.matches && typeof greeting.animate === 'function') {
      greetingAnimation?.cancel();
      greetingAnimation = greeting.animate(
        [{opacity:.35,transform:'translateX(3px)'},{opacity:1,transform:'none'}],
        {duration:200,easing:'ease-out'},
      );
    }
  }
  greetingTimers = [
    setTimeout(() => show(managerChat?'Comparing teams?':'How’s your shift?'),greetingInterval),
    setTimeout(() => show(tip),2*greetingInterval),
    setTimeout(stopGreeting,3*greetingInterval),
  ];
}

function openChat() {
  chat.returnValue = '';
  resetGaze();
  chat.showModal();
  startGreeting();
  messages.scrollTop = messages.scrollHeight;
}
launch.addEventListener('click', openChat);
const quickReport=byId('ren-range');
let lastBrief;
quickReport?.addEventListener('click',()=>{
  if(submit.disabled||!window.renRangeBrief)return;
  stopGreeting();
  const {label,text}=window.renRangeBrief();
  if(lastBrief?.label===label&&lastBrief.text===text&&messages.lastElementChild===lastBrief.el){
    messages.scrollTop=messages.scrollHeight;
    return;
  }
  askStatus.textContent='';
  lastBrief={label,text,el:addMessage('assistant',text,label)};
});
if(managerChat) document.addEventListener('manager-ren-question',event=>{
  if(!chat.open) openChat();
  if(submit.disabled) return;
  questionField.value=event.detail;
  byId('ask-form').requestSubmit();
});
byId('chat-close').addEventListener('click', () => chat.close());
chat.addEventListener('close', () => {
  stopGreeting();
  if (chat.returnValue !== 'dashboard-shortcut') launch.focus();
});

questionField.addEventListener('input',stopGreeting);
let gazeFrame=0, mouseX, mouseY;
window.addEventListener('pointermove', event => {
  if(event.pointerType!=='mouse'||chat.open||gazeMotion.matches)return;
  mouseX=event.clientX;mouseY=event.clientY;
  if(!gazeFrame)gazeFrame=requestAnimationFrame(updateGaze);
},{passive:true});
function updateGaze(){
  gazeFrame=0;
  if(gazeMotion.matches||chat.open||document.hidden)return;
  const bounds = launch.getBoundingClientRect();
  const x = mouseX - (bounds.left + bounds.width / 2);
  const y = mouseY - (bounds.top + bounds.height / 2);
  const distance = Math.max(70, Math.hypot(x, y));
  launch.style.setProperty('--gaze-x', (5 * x / distance).toFixed(2) + 'px');
  launch.style.setProperty('--gaze-y', (4 * y / distance).toFixed(2) + 'px');
}
window.addEventListener('blur',resetGaze);
function resetGaze() {
  cancelAnimationFrame(gazeFrame);gazeFrame=0;
  launch.style.removeProperty('--gaze-x');
  launch.style.removeProperty('--gaze-y');
}
document.documentElement.addEventListener('pointerleave', resetGaze);
gazeMotion.addEventListener('change', resetGaze);

function renderDiagram(parent, diagram) {
  const figure = document.createElement('figure');
  figure.className = 'chat-diagram';
  addText(figure, 'figcaption', diagram.title);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  function draw(tag, attributes, label) {
    const element = document.createElementNS(svg.namespaceURI, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (label != null) element.textContent = label;
    svg.append(element);
  }
  function wrap(text, limit) {
    const lines = [];
    let line = '';
    for (const word of text.match(/\S+/g) ?? []) {
      if (line && line.length + word.length + 1 > limit) {
        lines.push(line);
        line = '';
      }
      const chunks = word.match(new RegExp('.{1,' + limit + '}', 'gu'));
      lines.push(...chunks.slice(0, -1));
      line = line ? line + ' ' + chunks.at(-1) : chunks.at(-1);
    }
    if (line) lines.push(line);
    return lines;
  }
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', diagram.steps.map(step => step.label + '. ' + step.detail).join(' → '));
  svg.setAttribute('font-family', 'system-ui, sans-serif');
  let top = 4;
  for (const [index, step] of diagram.steps.entries()) {
    const labels = wrap(step.label, 27);
    const details = wrap(step.detail, 37);
    const height = 22 + labels.length * 19 + details.length * 16;
    draw('rect', {x: 2, y: top, width: 296, height, rx: 9, fill: '#f4f9f8', stroke: '#b8d8d2'});
    draw('text', {x: 14, y: top + 23, fill: '#007b70', 'font-size': 12, 'font-weight': 700}, String(index + 1));
    labels.forEach((line, row) => draw('text', {x: 38, y: top + 23 + row * 19, fill: '#132238', 'font-size': 14, 'font-weight': 700}, line));
    details.forEach((line, row) => draw('text', {x: 38, y: top + 21 + labels.length * 19 + row * 16, fill: '#526477', 'font-size': 12}, line));
    top += height;
    if (index < diagram.steps.length - 1) {
      draw('path', {d: 'M150 ' + (top + 2) + ' v16 m-4 -4 l4 4 l4 -4', fill: 'none', stroke: '#007b70', 'stroke-width': 1.5});
      top += 22;
    }
  }
  svg.setAttribute('viewBox', '0 0 300 ' + (top + 4));
  figure.append(svg);
  parent.append(figure);
}

function addMessage(role, content, range = '', diagram = null) {
  const message = addText(messages, 'div', content);
  message.className = 'chat-message ' + role;
  message.setAttribute('aria-label', role === 'user' ? 'You' : 'Ren');
  if (role === 'assistant') {
    if (diagram) renderDiagram(message, diagram);
    if (range) addText(message, 'small', range).className = 'chat-date';
    const copy = addText(message, 'button', 'Copy response');
    copy.type = 'button';
    copy.className = 'chat-copy';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(content);
        askStatus.textContent = 'Response copied.';
      } catch {
        askStatus.textContent = 'Select and copy the response text.';
      }
    });
  }
  messages.scrollTop = messages.scrollHeight;
  return message;
}

byId('chat-messages').addEventListener('click', event => {
  const starter = event.target.closest('[data-cosmo-prompt]');
  if (!starter || submit.disabled) return;
  stopGreeting();
  questionField.value = starter.dataset.cosmoPrompt;
  questionField.focus();
  if(managerChat) byId('ask-form').requestSubmit();
});

questionField.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!submit.disabled) byId('ask-form').requestSubmit();
  }
});

async function readManagerDraft(response) {
  const start = response.headers.get('x-report-start');
  const end = response.headers.get('x-report-end');
  const preview = addText(messages,'div','');
  preview.className='chat-message assistant';
  preview.setAttribute('aria-label','Ren is drafting');
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='',report='',complete=false;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      buffer+=value;
      const lines=buffer.split('\n');
      buffer=lines.pop();
      for(const line of lines) {
        if(!line.startsWith('data:')) continue;
        const event=JSON.parse(line.slice(5));
        if(event.type==='error') throw new Error('Ren could not finish the draft. Try again.');
        if(event.type==='message_stop') complete=true;
        if(event.type==='content_block_delta'&&event.delta?.type==='text_delta') {
          report+=event.delta.text;
          preview.textContent=report;
          messages.scrollTop=messages.scrollHeight;
        }
      }
    }
    if(!complete||!report.trim()) throw new Error('Ren could not finish the draft. Try again.');
    return {report:report.trim(),start,end};
  } finally {
    preview.remove();
    await reader.cancel().catch(()=>{});
  }
}

byId('ask-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const question = questionField.value.trim();
  if (!question) {
    askStatus.textContent = 'Enter a message for Ren.';
    return;
  }
  const year = new Date().getFullYear();
  const start = year + '-01-01';
  const end = year + '-12-31';
  stopGreeting();
  submit.disabled = true;
  askStatus.textContent = 'Ren is preparing a reply…';
  const message = addMessage('user', question);

  questionField.value = '';
  try {
    let days = [];
    if (!managerChat) {
      await loadSharedReporting();
      const groups = groupBy(readRows().filter(row => row.date >= start && row.date <= end), 'date');
      days = [...groups.keys()].sort().map(date => ({date, ...summarize(groups.get(date))}));
    }
    const response = await fetch(managerChat ? '/api/manager/ask' : departmentApi('/api/cosmo/ask'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(managerChat ? {question, history} : {question, start, end, days, history}),
    });
    const result = response.ok && managerChat && response.headers.get('content-type')?.includes('text/event-stream')
      ? await readManagerDraft(response) : await response.json();
    if (!response.ok) throw new Error(result.error);
    const range = managerChat
      ? dateLabel(result.start) + ' – ' + dateLabel(result.end)
      : days.length ? year + ' data · latest reporting date ' + dateLabel(days.at(-1).date) : '';
    addMessage('assistant', result.report, result.instant ? 'Dashboard data · '+range : range, result.diagram);
    history.push({question, answer: result.report.slice(0, 5000), start:result.start ?? start, end:result.end ?? end});
    if (history.length > 4) history.shift();
    askStatus.textContent = '';
  } catch (error) {
    message.remove();

    if (!questionField.value) questionField.value = question;
    askStatus.textContent = error.message || 'Ren could not complete your request.';
  } finally {
    submit.disabled = false;
  }
});
