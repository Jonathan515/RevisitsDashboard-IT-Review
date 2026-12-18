import {dressRen,checkLevelUp,xpPerLevel,badges,colors,medal,profile,taskIcon} from './rewards.js';
const trophyDuration = 10000;
const dateFormat = new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
const dateLabel = value => dateFormat.format(new Date(value+'T00:00:00Z'));

export function mountSupervisorQuest({openIssued,openHuddle,openSection,endpoint = '/api/supervisor-quest'}) {
  const get=id=>document.getElementById(id);
  const list=get('quest-tasks'), status=get('quest-status'), jump=get('quest-jump');
  const panel=get('supervisor-quest'), ren=get('cosmo-launch'), announcement=get('quest-announcement');
  const trophy=ren?.querySelector('.bot-trophy');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const toggle=get('task-toggle');
  function expand(open){
    panel.classList.toggle('folded',!open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'Hide tasks':'Show tasks';
  }
  expand(false);
  const foldKey=departmentKey('ren.tasks.expanded');
  toggle.onclick=()=>{
    const open=panel.classList.contains('folded');
    expand(open);
    try{localStorage.setItem(foldKey,String(open))}catch{}
  };
  const dept=new URL(endpoint,location.href).searchParams.get('department')||'cancel';
  const seasonURL='/seasons?department='+dept;
  const levelCard=get('quest-level');
  const badgeLink=document.createElement('a');
  badgeLink.href=seasonURL;
  badgeLink.className='quest-profile-link';
  badgeLink.title='Customize Ren and view rewards';
  jump.after(badgeLink);
  const toast=document.createElement('a');
  toast.href=seasonURL;
  toast.className='quest-reward';
  toast.hidden=true;
  document.body.append(toast);
  let timer,requested=location.hash.match(/^#task-(issued|performance|huddle)$/)?.[1];
  function showReward(previous,next){
    const gain=next.xp-previous.xp;
    if(gain<=0) return;
    const {level,top}=profile(next,dept);
    const up=level>Math.floor(previous.xp/xpPerLevel);
    const title=up?'Level '+level+(level<badges.length?' · '+badges[top][0]+' unlocked':' reached'):next.checked.length===3?'Daily tasks complete':'Task complete';
    toast.innerHTML=medal(top)+'<span><strong>'+title+'</strong>+'+gain+' XP · View rewards</span>';
    toast.hidden=up;
    announcement.textContent=title+'. You earned '+gain+' XP.';
    clearTimeout(timer);
    timer=setTimeout(()=>{toast.hidden=true},up?8000:4500);
  }
  const visited=new Set();
  let state, busy=false, refreshing=false, collapsing=false, trophyTimeout;

  function render() {
    const count=state.checked.length;
    const active=Object.keys(state.available).filter(task=>state.available[task]||state.checked.includes(task)).length;
    const complete=count===3;
    const earned=count*25+(complete?25:0);
    panel.hidden=complete&&!collapsing;
    get('quest-date-label').textContent=dateLabel(state.today);
    const level = Math.floor(state.xp/xpPerLevel);
    const levelXp = state.xp%xpPerLevel;
    get('quest-level').hidden=false;
    const player=profile(state,dept);
    const {prefs,rank,badge}=player;
    dressRen(ren,player,dept,state);
    panel.style.setProperty('--reward',colors[prefs.color]);
    if(badgeLink.dataset.badge!==String(badge)){
      levelCard.querySelector('.quest-level-emblem').innerHTML=medal(badge);
      badgeLink.innerHTML=medal(badge)+'<span>Ren’s Quest Hub</span><span class="quest-profile-level"></span>';
      badgeLink.dataset.badge=badge;
    }
    badgeLink.lastChild.textContent='Lv '+level;
    badgeLink.setAttribute('aria-label','Ren’s Quest Hub · Level '+level+' · '+rank[1]+' · '+badges[badge][0]+' badge');
    get('quest-level-rank').textContent='Lv '+level+' · '+rank[1];
    get('quest-xp').textContent=state.xp.toLocaleString()+' XP total';
    const levelProgress=get('quest-level-progress');
    levelProgress.max=xpPerLevel;
    levelProgress.value=levelXp;
    get('quest-level-next').textContent=(xpPerLevel-levelXp)+' XP to level '+(level+1);
    jump.textContent=complete ? 'Quest complete · '+earned+' XP' : 'Daily Tasks · '+count+'/3';
    jump.setAttribute('aria-label',complete ? jump.textContent+'. Open huddle recap.' : jump.textContent);
    jump.hidden=false;
    get('quest-earned').textContent='+'+earned+' XP today';
    get('quest-progress').value=count;
    get('quest-progress').max=3;
    get('quest-progress').style.setProperty('--quest-step',100/3+'%');
    get('quest-progress-label').textContent=active ? count+' of 3 tasks complete' : 'Waiting for recent reporting data';
    get('quest-recap').hidden=!active || count!==active;
    get('quest-recap').textContent=count===3 ? 'Quest complete · 25 XP bonus earned' : 'All available tasks complete. Waiting for the remaining report.';
    get('quest-recap-button').hidden=!active || count!==active;
    get('quest-days').textContent=state.completedDays ? state.completedDays+' '+(state.completedDays===1?'quest day':'quest days')+' completed' : '';
    for(const row of list.children) {
      const task=row.dataset.task;
      const completed=state.checked.includes(task);
      const available=state.available[task];
      const checkbox=row.querySelector('input');
      const launch=row.querySelector('button');
      checkbox.checked=completed;
      checkbox.disabled=busy||completed||!available||!visited.has(task);
      launch.disabled=!available;
      row.dataset.state=completed?'complete':!available?'waiting':visited.has(task)?'reviewed':'available';
      const taskStatus=row.querySelector('.quest-task-status');
      taskStatus.textContent=completed?'Complete':!available?'Waiting for report':visited.has(task)?'Ready to check off':'Open to review';
      if(task==='performance') {
        const reps=state.focus==='representatives';
        row.querySelector('.quest-task-area').textContent=reps?'Representatives':'Performance';
        row.querySelector('.quest-task-name').textContent=reps?'Check Representative Performance':'Compare Team Performance';
        row.querySelector('.quest-task-help').textContent=reps?'Review the rep results for the reporting day.':'Review the current and comparison months.';
        launch.textContent=reps?'Open Representatives':'Open Performance';
      }
    }
  }

  function apply(next) {
    checkLevelUp(next,dept,state);
    if(!state||state.today!==next.today){
      let open=false;
      try{open=localStorage.getItem(foldKey)==='true'}catch{}
      expand(open);
    }
    if(state?.today!==next.today || state.checked.length>next.checked.length) {
      visited.clear();
      lowerTrophy();
    }
    state=next;
    if(window.deskProfile!==next.profileKey){
      window.deskProfile=next.profileKey;window.dispatchEvent(new Event("desk-profile"));
    }
    render();
    if(requested){
      const row=list.querySelector('[data-task="'+requested+'"]');
      requested=null;
      if(row&&!panel.hidden){
        expand(true);
        row.scrollIntoView({block:'center'});
        row.querySelector('button').focus({preventScroll:true});
      }
    }
  }
  async function load() {
    if(busy||refreshing) return;
    refreshing=true;
    try {
      const response=await fetch(endpoint,{cache:'no-store'});
      const next=await response.json();
      if(!response.ok) throw new Error(next.error);
      apply(next);
    } catch(error) {
      status.textContent=error.message||'Could not load Daily Quest.';
    } finally {
      refreshing=false;
    }
  }

  function lowerTrophy() {
    clearTimeout(trophyTimeout);
    ren?.classList.remove('quest-trophy-raised');
    if(trophy) trophy.hidden=true;
  }

  function celebrate() {
    announcement.textContent='Daily quest complete. You earned 100 XP today.';
    jump.focus({preventScroll:true});
    if(trophy) {
      lowerTrophy();
      trophy.hidden=false;
      ren.classList.add('quest-trophy-raised');
      trophyTimeout=setTimeout(lowerTrophy,trophyDuration);
    }
    if(!motion.matches) document.dispatchEvent(new Event('supervisor-quest-complete'));
  }

  function collapse(completedDay) {
    if(!collapsing) return;
    const finish=()=>{
      collapsing=false;
      if(state?.today===completedDay) render();
    };
    const animation=panel.animate([
      {height:panel.getBoundingClientRect().height+'px',opacity:1},
      {height:'0px',opacity:0,paddingBlock:0,marginBlock:0,borderWidth:0},
    ],{duration:480,delay:500,easing:'ease-in-out'});
    animation.finished.then(finish,finish);
  }

  async function check(task) {
    if (!state || busy || !state.available[task] || !visited.has(task) || state.checked.includes(task)) return;
    busy=true;
    render();
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({task,date:state.today})});
      const next=await response.json();
      if(!response.ok) throw new Error(next.error);
      const finished=next.checked.length===3;
      collapsing=finished&&!motion.matches&&typeof panel.animate==='function';
      const previous=state;
      apply(next);
      if(finished) {
        celebrate();
        collapse(next.today);
      } else {
        status.textContent='Task complete. You earned 25 XP.';
      }
      showReward(previous,next);
    } catch(error) {
      status.textContent=error.message||'Could not save the check.';
    } finally {
      busy=false;
      render();
      load();
    }
  }

  for(const row of list.children) {
    const task=row.dataset.task;
    row.querySelector('.quest-task-area').insertAdjacentHTML('beforebegin',taskIcon(task));
    if(task==='issued'){
      row.querySelector('.quest-task-area').textContent='Appointments';
      row.querySelector('button').textContent='Review issued';
    }
    row.querySelector('input').onchange=()=>check(task);
    row.querySelector('button').onclick=()=>{
      if(!state?.available[task]) return;
      if(task==='issued') openIssued(state.reportDate);
      else if(task==='performance') openSection(state.focus,state.reportDate);
      else if(!openHuddle(state.reportDate)) {
        status.textContent='The report is ready, but the huddle needs refreshed dashboard data.';
        return;
      }
      visited.add(task);
      render();
    };
  }

  jump.onclick=()=>{
    if(state?.checked.length===3) {
      openHuddle(state.reportDate);
      return;
    }
    expand(true);
    panel.scrollIntoView({block:'start'});
    get('quest-title').focus({preventScroll:true});
  };
  get('quest-recap-button').onclick=()=>openHuddle(state.reportDate);
  window.addEventListener('pageshow',event=>{if(event.persisted) load()});
  window.addEventListener('storage',event=>{if(state&&(event.key?.startsWith('ren-style:')||event.key?.startsWith('ren-vault:'))) render()});
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) load(); });
  document.addEventListener('team-reporting-updated',load);
  setInterval(()=>{ if(!document.hidden) load(); },60000);
  load();
}
