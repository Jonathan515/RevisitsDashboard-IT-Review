const statuses = ['Open', 'Keep', 'Adjust', 'Close'];
let loadStore;
const getStore = () => loadStore ??= import('./huddle-canvas-store.js');
const encode = data => btoa(Array.from(data, byte => String.fromCharCode(byte)).join(''));
const decode = text => Uint8Array.from(atob(text), character => character.charCodeAt(0));

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function action(text, click) {
  const button = element('button', text, 'btn');
  button.type = 'button';
  button.onclick = click;
  return button;
}

function field(label, input) {
  const group = element('label', label);
  group.append(input);
  return group;
}

export function mountCanvas(host, setVisible, storagePrefix = 'cancelsave.huddle-canvas.v1.') {
  let generation = 0;
  let release;
  function close() {
    if (host.hidden) return;
    generation++;
    release?.();
    release = undefined;
    host.replaceChildren();
    host.hidden = true;
    setVisible(false);
  }

  async function open(evidence, latest) {
    close();
    const request = ++generation;
    host.hidden = false;
    setVisible(true);
    host.replaceChildren(element('p', 'Loading the huddle board…'));
    try {
      const {Y} = await getStore();
      if (request !== generation) return;
      const doc = new Y.Doc();
      release = () => doc.destroy();
      const storageKey = storagePrefix + evidence.week + (evidence.days===7?"":".n"+evidence.days) + (evidence.sample ? '.sample' : '');
      let storageAvailable = true;
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) Y.applyUpdate(doc, decode(saved));
      } catch {
        storageAvailable = false;
      }
      const board = doc.getMap('weekly-board');
      const notice = element('p', storageAvailable ? 'Stored in this browser' : 'Browser storage unavailable', 'hc-meta');
      notice.setAttribute('role', 'status');
      const save = () => {
        try {
          if (!storageAvailable) throw new Error('Storage unavailable');
          localStorage.setItem(storageKey, encode(Y.encodeStateAsUpdate(doc)));
          notice.textContent = 'Saved in this browser';
        } catch {
          notice.textContent = 'Could not save this board to this browser.';
        }
      };

      const toolbar = element('div', '', 'hc-toolbar');
      const heading = element('div');
      heading.append(element('strong', evidence.range + (evidence.sample ? ' · Sample data' : '')), notice);
      const back = action('Back to briefing', close);
      toolbar.append(heading, back);

      const lanes = element('div', '', 'hc-board');
      const evidenceLane = element('section', '', 'hc-evidence');
      const decisionsLane = element('section', '', 'hc-decisions');
      evidenceLane.append(element('h3', 'Appointments Issued', 'hc-section-title'));
      decisionsLane.append(element('h3', 'Decisions & follow-ups', 'hc-section-title'));
      const evidenceCards = element('div', '', 'hc-comparison');
      evidenceLane.append(evidenceCards);

      function metricCard(label, snapshot, variant, context) {
        const card = element('article', '', 'hc-metric hc-metric-' + variant);
        card.append(element('h4', label), element('strong', snapshot.value, 'hc-value'),
          element('p', snapshot.range, 'hc-period'));
        if (context) card.append(element('p', context, 'hc-meta'));
        const details = element('details');
        details.append(element('summary', 'Reporting dates'),
          element('p', 'Included: ' + (snapshot.dates.join(', ') || 'None')),
          element('p', 'Matched to prior period: ' + (snapshot.matched.join(', ') || 'None')),
          element('p', 'Change on matched dates: ' + snapshot.change));
        card.append(details);
        return card;
      }
      function showEvidence() {
        const pinned = board.get('pinned');
        const newest = latest && latest.week > evidence.week && latest.sample === evidence.sample ? latest : null;
        const current = newest || evidence;
        let before;
        if (pinned) {
          before = metricCard('Before · Pinned', pinned, 'before', 'Saved with this board.');
        } else {
          before = element('article', '', 'hc-metric hc-metric-empty');
          before.append(element('h4', 'Before · No pinned count'),
            element('p', 'Pin the selected briefing to preserve its count and reporting dates.'),
            action('Pin selected briefing', () => {
              board.set('pinned', evidence);
              save();
              showEvidence();
              evidenceCards.querySelector('summary')?.focus();
            }));
        }
        const now = metricCard('Now · ' + (newest ? 'Latest reporting period' : 'Selected reporting period'), current, 'now');
        const selected = newest && (!pinned || pinned.week !== evidence.week ||
          pinned.value !== evidence.value || pinned.dates.join() !== evidence.dates.join())
          ? metricCard('Selected briefing', evidence, 'selected')
          : null;
        evidenceCards.replaceChildren(before, now);
        if (selected) evidenceCards.append(selected);
      }

      const decisionList = element('div', '', 'hc-list');
      const changes = () => board.get('decisions') || [];
      function addDecisionCard(decision) {
        const card = element('article', '', 'hc-card');
        const title = element('h4', decision.text);
        const metadata = element('p', decision.owner + ' · Review ' + new Intl.DateTimeFormat('en-US', {dateStyle:'medium',timeZone:'UTC'}).format(new Date(decision.date + 'T00:00:00Z')), 'hc-meta');
        const select = element('select');
        for (const status of statuses) {
          const option = element('option', status);
          option.value = status;
          select.append(option);
        }
        select.value = decision.status;
        select.onchange = () => {
          board.set('decisions', changes().map(item => item.id === decision.id ? {...item, status: select.value} : item));
          save();
        };
        const content = element('div');
        content.append(title, metadata);
        card.append(content, field('Follow-up status', select));
        return card;
      }
      function showDecisions() {
        const items = changes();
        decisionList.replaceChildren(...(items.length
          ? items.map(addDecisionCard)
          : [element('p', 'No decisions recorded for this period.', 'hc-empty')]));
      }

      const form = element('form', '', 'hc-form');
      const note = element('textarea');
      note.required = true;
      note.maxLength = 500;
      const owner = element('input');
      owner.required = true;
      owner.maxLength = 80;
      const date = element('input');
      date.type = 'date';
      date.required = true;
      const fields = element('div', '', 'hc-fields');
      fields.append(field('Owner', owner), field('Review date', date));
      const submit = element('button', 'Record decision', 'btn');
      submit.type = 'submit';
      form.append(element('h4', 'Record a decision'), field('What will we do?', note), fields, submit);
      form.onsubmit = event => {
        event.preventDefault();
        const text = note.value.trim(), name = owner.value.trim();
        if (!text || !name || !date.value) {
          notice.textContent = 'Enter a decision, an owner, and a review date.';
          return;
        }
        doc.transact(() => {
          if (!board.has('pinned')) board.set('pinned', evidence);
          board.set('decisions', [...changes(), {
            id: crypto.randomUUID(), text, owner: name, date: date.value, status: 'Open',
          }]);
        });
        save();
        form.reset();
        showEvidence();
        showDecisions();
        note.focus();
      };
      const carry=element('div','','hc-list');
      decisionsLane.append(carry,decisionList, form);
      pendingBoards(storagePrefix,evidence.week,evidence.sample).then(items=>{
        if(request!==generation||!items.length)return;
        carry.append(element('h4','From earlier huddles'));
        for(const item of items){
          const card=element('div','','hc-form');
          card.append(element('strong',item.text),element('p',item.owner+' · Review '+item.date));
          const base=item.baseline;
          if(base?.days===evidence.days&&base.dates.length===evidence.dates.length&&Number.isFinite(base.raw)&&Number.isFinite(evidence.raw)){
            const change=evidence.raw-base.raw;
            card.append(element('small','Issued vs pinned period · '+(change>0?'+':'')+change));
          }
          card.append(action('Mark closed',()=>{
            const original=new Y.Doc();
            try{
              Y.applyUpdate(original,decode(localStorage.getItem(item.key)));
              const map=original.getMap('weekly-board');
              map.set('decisions',map.get('decisions').map(d=>d.id===item.id?{...d,status:'Close'}:d));
              localStorage.setItem(item.key,encode(Y.encodeStateAsUpdate(original)));card.remove();
            }catch{notice.textContent='Unable to update follow-up.'}finally{original.destroy()}
          }));
          carry.append(card);
        }
      }).catch(()=>{notice.textContent='Earlier boards unavailable.'});
      lanes.append(evidenceLane, decisionsLane);
      showEvidence();
      showDecisions();
      host.replaceChildren(toolbar, lanes);
      back.focus();
    } catch {
      if (request !== generation) return;
      host.replaceChildren(element('p', 'Could not load the canvas.'), action('Back to briefing', close));
    }
  }
  return {open, close};
}

// Read other date boards without copying decisions into the current one.
export async function pendingBoards(prefix,before,sample) {
  const items=[];
  for(const key of Object.keys(localStorage)){
    if(!key.startsWith(prefix))continue;
    const suffix=key.slice(prefix.length),end=suffix.slice(0,10);
    if(!/^\d{4}-\d\d-\d\d(\.n\d+)?(\.sample)?$/.test(suffix)||end>=before||suffix.endsWith('.sample')!==sample)continue;
    const {Y}=await getStore(),doc=new Y.Doc();
    try{
      Y.applyUpdate(doc,decode(localStorage.getItem(key)));
      const board=doc.getMap('weekly-board');
      for(const decision of board.get('decisions')||[])if(decision.status!=='Close'){
        items.push({...decision,end,key,baseline:board.get('pinned')});
      }
    }catch{}finally{doc.destroy()}
  }
  return items.sort((a,b)=>a.date.localeCompare(b.date));
}
