import {mountChest} from './chest.js';
import {wear} from './treasures.js';
let disposeChest;
import {dressRen,checkLevelUp,badges,colors,gear,medal,profile,xpPerLevel,taskIcon,cosmetics} from './rewards.js';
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

let state, request, player;
const selected=new URLSearchParams(location.search).get('department');
if(Object.hasOwn(paths,selected)) department.value=selected;

function stylePlayer(message){
  const {prefs,rank,badge,level}=player;
  const color=colors[prefs.color];
  previewStyle();
  wear(renStage.querySelector(".ren-character"),prefs);
  content.style.setProperty('--accent',color);
  content.dataset.gear=prefs.suit==='auto'?rank[0]:prefs.suit;
  document.body.dataset.look=prefs.look;
  get('breakdown').hidden=prefs.look!=='scorecard';
  for(const button of document.querySelectorAll('[data-look-button]')){
    const active=button.dataset.lookButton===prefs.look;
    button.setAttribute('aria-pressed',active);
    if(active) get('season-mode').textContent=button.textContent+' · Level '+level;
  }
  get('worn').innerHTML=medal(badge);
  content.querySelector('.ren-shield').innerHTML=medal(badge);
  get('worn').title=badges[badge][0];
  for(const slot of ['suit',...Object.keys(cosmetics)]){
    content.dataset[slot]=prefs[slot];
    for(const button of get(slot).children){
      button.setAttribute('aria-pressed',String(!button.disabled&&button.value===prefs[slot]));
    }
  }
  for(const button of get('swatches').children) button.setAttribute('aria-pressed',button.title===prefs.color);
  for(const [i,item] of [...get('season-badge-list').children].entries()){
    if(i<=level){
      item.firstChild.setAttribute('aria-pressed',i===badge);
      item.querySelector('small').textContent=i===badge?'Equipped':'Equip';
    }
  }
  get('auto-pin').hidden=prefs.pin===null;
  get('badge-tip').textContent=message||('Wearing '+badges[badge][0]+(prefs.pin===null?' · New badges equip automatically.':' · Pinned to your profile.'));
}
function change(values,message){
  if(soundOn)chime([540,720]);
  if(!reducedMotion.matches && !values.look){
    renStage.animate([{scale:1},{scale:1.07,offset:.4},{scale:1}],{duration:330});
  }
  if(!values.look){
    get('undo-ren').hidden=false;
    const previous={...player.prefs};
    get('undo-ren').onclick=()=>{change(previous);get('undo-ren').hidden=true};
    burst();
  }
  Object.assign(player.prefs,values);
  const saved=player.save();
  stylePlayer(saved?message:'Browser storage unavailable. This style lasts until refresh.');
  get('saved').textContent=saved?'Saved in this browser for '+department.selectedOptions[0].textContent+'.':'Browser storage unavailable.';
}
function renderBadges(level){
  get('season-badge-count').textContent=(player.top+1)+' / '+badges.length+' earned';
  get('season-badge-list').replaceChildren(...badges.map(([name],i)=>{
    const item=document.createElement('li'),button=document.createElement('button');
    const locked=i>level;
    button.innerHTML=medal(locked?-1:i)+'<strong>'+(locked?'Level '+i:name)+'</strong><small>'+number.format(i*xpPerLevel)+' XP</small>';
    button.setAttribute('aria-label',locked?'Locked level '+i+', '+(i*xpPerLevel)+' XP':'Equip '+name+', level '+i);
    if(locked) button.dataset.locked='true';
    button.onclick=()=>{
      if(locked) get('badge-tip').textContent='Level '+i+' · '+number.format(i*xpPerLevel-state.xp)+' more XP to reveal this badge.';
      else change({pin:i});
    };
    item.append(button);
    return item;
  }));
}
const tabs=get('workshop-tabs');
for(const id of ['swatches','suit','eyes','accessory','aura','finish']){
  const section=get(id).parentElement;
  const tab=document.createElement('button');
  tab.textContent=section.querySelector('strong').textContent;
  section.querySelector('strong').hidden=true;
  tab.onclick=()=>{
    for(const button of tabs.children) button.setAttribute('aria-pressed',button===tab);
    for(const panel of tabs.parentElement.querySelectorAll(':scope > div:not(#workshop-tabs)')) panel.hidden=panel!==section;
  };
  tabs.append(tab);
}
tabs.firstChild.click();
get('customize').onclick=()=>{
  const box=get('wardrobe');
  box.hidden=!box.hidden;
  get('customize').setAttribute('aria-expanded',!box.hidden);
  get('customize').textContent=box.hidden?'Customize Ren':'Done';
};
for(const [name,color] of Object.entries(colors)){
  const b=document.createElement('button');
  b.title=name;
  b.setAttribute('aria-label',name);
  b.style.setProperty('--swatch',color);
  b.onclick=()=>change({color:name});
  get('swatches').append(b);
}

get('auto-pin').onclick=()=>change({pin:null});
get('reset-style').onclick=()=>change({hat:null,pet:null,charm:null,suit:'auto',color:'Jade',eyes:'classic',accessory:'none',aura:'none',finish:'smooth'});
function render(){
  disposeChest?.();
  content.hidden=!state;
  if(!state) return;
  greeting=0;
  player=profile(state,department.value);
  checkLevelUp(state,department.value);
  const {level,rank}=player;
  const progress=state.xp%xpPerLevel;
  renderBadges(level);
  renderVault();
  disposeChest=mountChest(get("daily-box"),player,change,chime,reducedMotion,state.profileKey);
  const pages=get('badge-pages');
  pages.replaceChildren();
  for(let start=0;start<badges.length;start+=5){
    const button=document.createElement('button');
    button.textContent='Levels '+start+'–'+Math.min(start+4,badges.length-1);
    button.onclick=()=>{
      for(const tab of pages.children) tab.setAttribute('aria-pressed',tab===button);
      [...get('season-badge-list').children].forEach((item,index)=>item.hidden=index<start||index>=start+5);
    };
    pages.append(button);
  }
  pages.children[Math.floor(player.top/5)].click();
  const options={suit:[['auto','Auto',0],...gear],...cosmetics};
  for(const [slot,choices] of Object.entries(options)){
    get(slot).replaceChildren(...choices.map(([value,title,requiredLevel])=>{
      const button=document.createElement('button');
      button.type='button';
      const locked=level<requiredLevel;
      button.disabled=locked;
      button.textContent=locked?'Mystery':title;
      if(locked) button.className='sealed';
      const detail=document.createElement('small');
      detail.textContent=locked?'Unlocks at level '+requiredLevel:requiredLevel?'Unlocked':'Free';
      button.append(detail);
      if(!locked){
        button.value=value;
        button.onclick=()=>change(slot==='accessory'?{accessory:value,hat:null}:{[slot]:value});
      }
      return button;
    }));
  }
  get('saved').textContent='Preferences are saved in this browser for this department.';
  get('season-date').textContent=state.reportDate?'Latest report · '+label(state.reportDate):'Waiting for a recent report';
  get('ren-rank').textContent='Ren · '+rank[1];
  const bonus=state.approvedMissions*100, clears=state.completedDays*25;
  get('breakdown').querySelector('dl').replaceChildren(...[
    ['Tasks',state.xp-bonus-clears],['Daily bonuses',clears],['Approved missions',bonus]
  ].flatMap(([name,value])=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=name;dd.textContent=number.format(value)+' XP';
    return [dt,dd];
  }));
  stylePlayer();
  get('season-xp').textContent=number.format(state.xp)+' XP';
  get('season-meter').value=progress;
  get('season-gain').hidden=true;
  get('season-next').textContent=(xpPerLevel-progress)+' XP to level '+(level+1);
  const next=tasks.find(([id])=>state.available[id]&&!state.checked.includes(id));
  const action=get('next-mission');
  action.hidden=!next;
  if(next){
    action.textContent='Next · '+(next[0]==='issued'?'Appointments issued':next[0]==='huddle'?'Huddle':state.focus==='representatives'?'Rep results':'Performance')+'   +25 XP';
    action.href=paths[department.value]+'#task-'+next[0];
  }
  get('season-days').textContent=state.completedDays+(state.completedDays===1?' day':' days')+' completed';
  get('season-dashboard').href=paths[department.value];
  get('season-mission-count').textContent=state.checked.length+' / '+tasks.length+' complete';
  get('season-bonus').textContent=state.checked.length===tasks.length
    ? 'Tasks complete · 25 bonus XP earned' : 'Finish all three tasks to earn 25 bonus XP';
  content.classList.toggle('season-cleared',state.checked.length===tasks.length);
  const list=get('season-tasks');
  list.replaceChildren(...tasks.map(([id,title],index)=>{
    const item=document.createElement('li');
    const checked=state.checked.includes(id);
    item.dataset.state=checked?'complete':state.available[id]?'ready':'waiting';
    const ready=!checked&&state.available[id];
    const description=document.createElement(ready?'a':'span');
    if(ready) description.href=paths[department.value]+'#task-'+id;
    description.textContent=id==='performance'&&state.focus==='representatives'?'Review rep performance':title;
    const badge=document.createElement('span');
    badge.className='season-state';
    badge.textContent=checked?'Complete':state.available[id]?'+25 XP':'Waiting for report';
    const marker=document.createElement('span');
    marker.className='mission-node';
    marker.setAttribute('aria-hidden','true');
    marker.innerHTML=checked?'✓':taskIcon(id);
    item.append(marker,description,badge);
    return item;
  }));
  celebrateMissionProgress(list);
}

function celebrateMissionProgress(list){
  const key='ren-missions:'+state.profileKey+':'+department.value;
  let previous;
  try{
    previous=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({today:state.today,xp:state.xp,checked:state.checked}));
  }catch{}
  const gain=state.xp-(previous?.xp??state.xp);
  if(!(gain>0)) return;
  const meter=get('season-meter');
  const notice=get('season-gain');
  notice.textContent='+'+number.format(gain)+' XP earned';
  notice.hidden=false;
  if(reducedMotion.matches) return;
  const start=Math.floor(previous.xp/xpPerLevel)===player.level?previous.xp%xpPerLevel:0;
  const end=state.xp%xpPerLevel;
  const started=performance.now();
  function fill(now){
    if(!meter.isConnected||state?.xp!==previous.xp+gain||content.hidden) return;
    const elapsed=Math.min(1,(now-started)/550);
    meter.value=start+(end-start)*(1-(1-elapsed)**3);
    if(elapsed<1) requestAnimationFrame(fill);
  }
  requestAnimationFrame(fill);
  if(previous.today!==state.today||!Array.isArray(previous.checked)) return;
  tasks.forEach(([id],index)=>{
    if(state.checked.includes(id)&&!previous.checked.includes(id)){
      list.children[index].animate([
        {transform:'rotateX(-24deg) translateY(5px)',opacity:.55},
        {transform:'rotateX(0) translateY(0)',opacity:1}
      ],{duration:420,easing:'ease-out'});
    }
  });
}

async function load() {
  request?.abort();
  const controller=new AbortController();
  request=controller;
  get('undo-ren').hidden=true;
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
    updateLeague();
    status.textContent='';
    render();
  } catch(error) {
    if(!controller.signal.aborted) status.textContent='Could not load supervisor task progress. Refresh to try again.';
  }
}

for(const button of document.querySelectorAll('[data-look-button]')) {
  button.onclick=()=>{if(state) change({look:button.dataset.lookButton})};
}
get('bonus-department').addEventListener('change',event=>{
  const code=event.target.value;
  if(code&&code!==department.value){
    department.value=code;
    history.replaceState(null,'','?department='+code);
    load();
  }
});
department.onchange=()=>{
  if(get('bonus-file').files.length&&!confirm('Switch departments and clear your selected file?')){
    department.value=new URLSearchParams(location.search).get('department')||'cancel';
    return;
  }
  history.replaceState(null,'','?department='+department.value);
  const bonus=get('bonus-department');
  if(bonus.value){bonus.value='';bonus.dispatchEvent(new Event('change'));}
  load();
};
load();
window.addEventListener('pageshow',event=>{if(event.persisted) load()});
window.addEventListener('bonus-xp-changed',load);


const renStage=document.querySelector('.ren-stage');
const renHead=renStage.querySelector('.ren-head');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let gazeFrame=0,renVisible=true;
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
  renVisible=entry.isIntersecting;
  renStage.classList.toggle('resting',!renVisible);
  if(!renVisible)centerEyes();
}).observe(renStage);
function centerEyes(){
  cancelAnimationFrame(gazeFrame);
  renStage.style.removeProperty('--gaze-x');
  renStage.style.removeProperty('--gaze-y');
}
function trackPointer(event){
  if(!renVisible||content.hidden||reducedMotion.matches||document.querySelector('dialog[open]'))return;
  cancelAnimationFrame(gazeFrame);
  gazeFrame=requestAnimationFrame(()=>{
    const bounds=renHead.getBoundingClientRect();
    const dx=event.clientX-bounds.left-bounds.width/2;
    const dy=event.clientY-bounds.top-bounds.height/2;
    const distance=Math.max(85,Math.hypot(dx,dy));
    renStage.style.setProperty('--gaze-x', (dx/distance*8)+'px');
    renStage.style.setProperty('--gaze-y', (dy/distance*6)+'px');
  });
}
document.addEventListener('pointermove',event=>{
  if(event.pointerType!=='touch') trackPointer(event);
},{passive:true});
document.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch') trackPointer(event);
},{passive:true});
document.documentElement.addEventListener('pointerleave',centerEyes);
window.addEventListener('blur',centerEyes);
reducedMotion.addEventListener('change',centerEyes);

let soundOn=false,audio;
function chime(tones){
  if(!soundOn||!window.AudioContext)return;
  try{
    audio??=new AudioContext();
    audio.resume().catch(()=>{});
    tones.forEach((tone,i)=>{
      const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.085;
      o.frequency.value=tone;g.gain.setValueAtTime(.04,t);g.gain.exponentialRampToValueAtTime(.0001,t+.2);
      o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.21);
    });
  }catch{}
}
function renderVault(){
  const vault=get('quest-vault');
  const {today,teamTasks,weekTasks,profileKey}=state;
  const key='ren-vault:'+profileKey+':'+department.value;
  let bag={};
  try{bag=JSON.parse(localStorage.getItem(key))||{}}catch{}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(bag));localStorage.setItem('ren-recent:'+profileKey,department.value)}catch{get('badge-tip').textContent='Browser storage unavailable.'}};
  const themes=['Tidal','Solar','Nebula','Jade'];
  const season=Math.floor((Number(today.slice(5,7))%12)/3);
  const tier=Math.min(3,Math.floor(player.level/2));
  const start=new Date(today+'T00:00:00Z');
  start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  const stamp=start.toISOString().slice(0,10);
  const current=themes[season];
  if(teamTasks>=30&&!bag[current]){bag[current]=true;save()}
  const unlocked=bag.week===stamp;
  const ready=weekTasks>=9&&!unlocked;
  const pins=Array.isArray(bag.pins)?bag.pins.filter(i=>badges[i]&&i<=player.top).slice(0,3):[];
  document.body.dataset.tier=tier;
  document.body.dataset.prize=bag.theme||'';
  vault.innerHTML='<div><strong></strong><small>Last 7 days · Personal / department</small><div class="vault-totals"></div></div><span class="sky-reward"></span><div class="vault-controls"><button class="showcase">Showcase</button><button class="sound"></button></div><div class="collection" hidden></div>';
  vault.querySelector('strong').textContent=current+' season';
  vault.querySelector('.vault-totals').textContent=(weekTasks??0)+' / 9 tasks   ·   '+(teamTasks??0)+' / 30 team'+(teamTasks>=30?' ✓':'');
  const prize=themes[(Math.floor(Date.parse(stamp)/604800000)+season)%4];
  if(ready){bag.week=stamp;bag[prize]=true;save()}
  vault.querySelector('.sky-reward').textContent=ready||unlocked?prize+' sky unlocked':'Weekly sky · '+(9-(weekTasks??0))+' tasks left';
  const sound=vault.querySelector('.sound');
  function sync(){sound.textContent=soundOn?'Sound on':'Sound off';sound.setAttribute('aria-pressed',String(soundOn))}
  sync();sound.onclick=()=>{soundOn=!soundOn;sync();chime([523,659])};
  const list=vault.querySelector('.collection'),toggle=vault.querySelector('.showcase');
  toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{list.hidden=!list.hidden;toggle.setAttribute('aria-expanded',String(!list.hidden))};
  const display=document.createElement('div');display.className='vault-pins';vault.firstChild.append(display);
  function paint(){
    display.innerHTML=pins.map(i=>medal(i)).join('');
    list.replaceChildren();
    const text=document.createElement('small');text.textContent='Choose up to three earned badges · Skies unlock with 9 personal tasks or 30 team tasks in 7 days.';list.append(text);
    badges.slice(0,player.top+1).forEach(([title],i)=>{
      const b=document.createElement('button');b.textContent=title;b.setAttribute('aria-pressed',String(pins.includes(i)));
      b.disabled=pins.length===3&&!pins.includes(i);
      b.onclick=()=>{if(pins.includes(i))pins.splice(pins.indexOf(i),1);else pins.push(i);bag.pins=pins;save();paint();chime([640])};
      list.append(b);
    });
    for(const theme of ['Default',...themes]){
      const b=document.createElement('button');b.textContent=theme+' sky';
      b.disabled=theme!=='Default'&&!bag[theme]&&!(theme===current&&teamTasks>=30);
      b.setAttribute('aria-pressed',String(theme===(bag.theme||'Default')));
      b.onclick=()=>{bag.theme=theme==='Default'?'':theme;if(bag.theme)bag[theme]=true;document.body.dataset.prize=bag.theme;save();paint();previewStyle();chime([660,880])};
      list.append(b);
    }
  }
  paint();
}

function previewStyle(){
  dressRen(get('mini-ren'),player,department.value,state);
  get('loadout').textContent=player.prefs.color+' · '+badges[player.badge][0];
}
get('shuffle').onclick=()=>{
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const values={color:pick(Object.keys(colors))};
  for(const [slot,choices] of Object.entries({...cosmetics,suit:gear})){
    values[slot]=pick(choices.filter(c=>c[2]<=player.level))[0];
  }
  change(values,'New outfit equipped');
};
let leagueRequest,period='week';
const dlg=get('league');
get('ranking').onclick=()=>{dlg.showModal();updateLeague()};
get('league-refresh').onclick=()=>updateLeague();
for(const b of get('periods').children)b.onclick=()=>{period=b.value;updateLeague()};
async function updateLeague(){
  leagueRequest?.abort();
  const controller=leagueRequest=new AbortController();
  const dept=department.value;
  const rows=get('standings'),summary=get('league-summary');
  for(const b of get('periods').children)b.setAttribute('aria-pressed',b.value===period);
  get('league-dept').textContent=department.selectedOptions[0].textContent;
  get('league-info').textContent=period==='week'?'Task XP and daily bonuses over the last 7 days.':'Lifetime quest XP including approved missions.';
  get('league-count').textContent='';
  summary.textContent='';rows.textContent='Loading ranks…';
  try{
    const res=await fetch('/api/quest-league?period='+period+(dept==='cancel'?'':'&department='+dept),{cache:'no-store',signal:controller.signal});
    if(!res.ok)throw Error();
    const {entries,players}=await res.json();
    if(controller.signal.aborted||dept!==department.value)return;
    const mine=entries.find(e=>e.me);
    summary.textContent=mine?(period==='week'?'7-day rank':'All-time rank')+' · #'+mine.place+'  /  '+players+' · '+mine.points+' XP':'Complete a task to join the leaderboard';
    get('league-count').textContent=players+' active '+(players===1?'player':'players')+' · Shared ranks for ties';
    rows.replaceChildren();
    if(!players){
      rows.innerHTML='<li class="empty">'+medal(0)+'<strong>First place is open</strong><span>Earn 25 XP with a daily task to take the lead.</span></li>';
    }
    for(const [i,e] of entries.entries()){
      const row=document.createElement('li');
      row.dataset.mine=e.me;row.dataset.place=e.place;
      row.style.setProperty('--delay',i*38+'ms');
      row.innerHTML='<strong></strong>'+medal(Math.min(badges.length-1,e.level))+'<span><b></b><small></small></span><strong></strong>';
      row.firstChild.textContent='#'+e.place;
      row.querySelector('b').textContent=e.me?'You · '+e.alias:e.alias;
      row.querySelector('small').textContent='Level '+e.level;
      row.lastChild.textContent=number.format(e.points)+' XP';
      rows.append(row);
    }
  }catch{
    if(!controller.signal.aborted)rows.textContent='Ranks unavailable. Tap Refresh to retry.';
  }
}

let greeting=0;
function burst(){
  if(reducedMotion.matches)return;
  for(let i=0;i<10;i++){
    const spark=document.createElement('i'),angle=2*Math.PI*i/10;
    spark.className='ren-glint';
    renStage.append(spark);
    const fly=r=>'translate('+Math.cos(angle)*r+'px,'+Math.sin(angle)*r+'px)';
    spark.animate([{transform:fly(58)+' scale(.4)',opacity:0},{opacity:1,offset:.31},{transform:fly(117)+' rotate(110deg)',opacity:0}],{duration:590,delay:i*15}).onfinish=()=>spark.remove();
  }
}
function sayHi(){
  if(!state||!player)return;
  const remaining=tasks.length-state.checked.length;
  const phrases=[
    remaining===0?'All three done!':remaining===1?'One task to go!':'Hi, teammate!',
    (xpPerLevel-state.xp%xpPerLevel)+' XP to level '+(player.level+1)+'!',
    player.prefs.pet?'I love my new friend!':'Looking sharp!',
    remaining?'Let’s check the numbers!':'Great work today!'
  ];
  const note=document.createElement('span');
  renStage.querySelector('.ren-hello')?.remove();
  note.className='ren-hello';note.textContent=phrases[greeting++%phrases.length];
  renStage.append(note);setTimeout(()=>note.remove(),1900);
  chime([660,880]);burst();
  if(!reducedMotion.matches)renStage.animate([{translate:'0 0'},{translate:'0 -8px',rotate:'-4deg'},{translate:'0 0'}],{duration:380});
}
renStage.onclick=sayHi;
renStage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sayHi()}};
