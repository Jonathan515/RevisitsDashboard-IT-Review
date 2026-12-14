const get=id=>document.getElementById(id);
const department=get('season-department');
const status=get('season-status'), content=get('season-content');
const paths={cancel:'/cancel-save',resale:'/resale',revisits:'/revisits'};
const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const label=value=>date.format(new Date(value+'T00:00:00Z'));
const number=new Intl.NumberFormat('en-US');
const tasks=[
  ['issued','Review Appointments Issued'],
  ['performance','Compare performance'],
  ['huddle','Review the huddle'],
];
const xpPerLevel=300;
const ranks=[
  {level:0,title:'Cadet',gear:'cadet'},
  {level:1,title:'Guardian',gear:'shield',reward:'Shield'},
  {level:3,title:'Vanguard',gear:'blade',reward:'Energy blade'},
  {level:6,title:'Champion',gear:'crown',reward:'Crown'},
];
const badgeThemes=[
  ['Starter','✦',43,'crest'],
  ['Guardian','◆',158,'shield'],
  ['Trailblazer','↗',27,'diamond'],
  ['Vanguard','⚡︎',194,'kite'],
  ['Navigator','✧',224,'compass'],
  ['Pathfinder','▲',11,'peak'],
];
let state, request;

function renderBadges(level) {
  const earned=Math.min(level+1,badgeThemes.length);
  get('season-badge-count').textContent=earned+' / '+badgeThemes.length+' earned';
  const badges=document.createDocumentFragment();
  for(const [badgeLevel,[theme,glyph,hue,shape]] of badgeThemes.entries()) {
    const locked=badgeLevel>level;
    const item=document.createElement('li');
    item.dataset.badge=locked?'locked':badgeLevel===0?'starter':badgeLevel===level?'current':'earned';
    const emblem=document.createElement('span');
    emblem.className='season-emblem';
    emblem.setAttribute('aria-hidden','true');
    emblem.textContent=locked?'?':glyph;
    if(!locked) {
      emblem.dataset.shape=shape;
      emblem.style.setProperty('--badge-hue',String(hue));
    }
    const name=document.createElement('strong');
    name.textContent=(locked?'Locked':theme)+' · Lv '+badgeLevel;
    const caption=document.createElement('span');
    caption.textContent=(locked?'Unlocks at ':'')+number.format(badgeLevel*xpPerLevel)+' XP';
    item.append(emblem,name,caption);
    badges.append(item);
  }
  get('season-badge-list').replaceChildren(badges);
}

function render() {
  content.hidden=!state;
  if(!state) return;
  const level=Math.floor(state.xp/xpPerLevel);
  const progress=state.xp%xpPerLevel;
  renderBadges(level);
  get('season-date').textContent=state.reportDate
    ? 'Latest quest report · '+label(state.reportDate) : 'Waiting for a recent report';
  const rank=ranks.findLast(entry=>entry.level<=level);
  const nextRank=ranks.find(entry=>entry.level>level);
  content.dataset.gear=rank.gear;
  get('ren-rank').textContent='Ren · Level '+level+' '+rank.title;
  get('ren-unlock').textContent=nextRank
    ? nextRank.reward+' unlocks at level '+nextRank.level+' · '+number.format(nextRank.level*xpPerLevel-state.xp)+' XP to go'
    : 'All gear unlocked';
  get('season-level').textContent='Level '+level;
  get('season-xp').textContent=number.format(state.xp)+' XP';
  get('season-meter').value=progress;
  get('season-next').textContent=(xpPerLevel-progress)+' XP to level '+(level+1);
  get('season-days').textContent=state.completedDays+' completed quest '+(state.completedDays===1?'day':'days');
  get('season-dashboard').href=paths[department.value];
  get('season-mission-count').textContent=state.checked.length+' / '+tasks.length+' complete';
  get('season-bonus').textContent=state.checked.length===tasks.length
    ? 'Quest cleared · 25 bonus XP earned' : 'Clear all three missions to earn 25 bonus XP';
  content.classList.toggle('season-cleared',state.checked.length===tasks.length);
  const list=get('season-tasks');
  list.replaceChildren(...tasks.map(([id,title],index)=>{
    const item=document.createElement('li');
    const checked=state.checked.includes(id);
    item.dataset.state=checked?'complete':state.available[id]?'ready':'waiting';
    const description=document.createElement('span');
    description.textContent=id==='performance'&&state.focus==='representatives'?'Review rep performance':title;
    const badge=document.createElement('span');
    badge.className='season-state';
    badge.textContent=checked?'Complete':state.available[id]?'Ready':'Waiting for report';
    const marker=document.createElement('span');
    marker.className='mission-node';
    marker.setAttribute('aria-hidden','true');
    marker.textContent=checked?'✓':String(index+1);
    item.append(marker,description,badge);
    return item;
  }));
}

async function load() {
  request?.abort();
  const controller=new AbortController();
  request=controller;
  state=undefined;
  render();
  status.textContent='Loading supervisor tasks…';
  try {
    const endpoint='/api/supervisor-quest'+(department.value==='cancel'?'':'?department='+department.value);
    const response=await fetch(endpoint,{cache:'no-store',signal:controller.signal});
    if(!response.ok) throw new Error('Could not load supervisor task progress.');
    const data=await response.json();
    if(controller.signal.aborted) return;
    state=data;
    status.textContent='';
    render();
  } catch(error) {
    if(!controller.signal.aborted) status.textContent='Could not load supervisor task progress. Refresh to try again.';
  }
}

for(const button of document.querySelectorAll('[data-look-button]')) {
  button.onclick=()=>{
    document.body.dataset.look=button.dataset.lookButton;
    for(const peer of document.querySelectorAll('[data-look-button]')) {
      peer.setAttribute('aria-pressed',String(peer===button));
    }
    get('season-mode').textContent=button.textContent;
  };
}
department.onchange=load;
load();
window.addEventListener('bonus-xp-changed',load);
