const xpPerLevel = 300;
const trophyDuration = 10000;
const dateFormat = new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
const dateLabel = value => dateFormat.format(new Date(value+'T00:00:00Z'));

export function mountSupervisorQuest({openIssued,openHuddle,openSection,endpoint = '/api/supervisor-quest'}) {
  const get=id=>document.getElementById(id);
  const list=get('quest-tasks'), status=get('quest-status'), jump=get('quest-jump');
  const panel=get('supervisor-quest'), ren=get('cosmo-launch'), announcement=get('quest-announcement');
  const trophy=ren?.querySelector('.bot-trophy');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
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
    get('quest-level-rank').textContent='Level '+level;
    get('quest-xp').textContent=state.xp.toLocaleString()+' XP total';
    const levelProgress=get('quest-level-progress');
    levelProgress.max=xpPerLevel;
    levelProgress.value=levelXp;
    get('quest-level-next').textContent=(xpPerLevel-levelXp)+' XP to level '+(level+1);
    jump.textContent=complete ? 'Quest complete · '+earned+' XP' : active ? 'Daily Quest · '+count+'/'+active : 'Daily Quest';
    jump.setAttribute('aria-label',complete ? jump.textContent+'. Open huddle recap.' : jump.textContent);
    jump.hidden=false;
    get('quest-earned').textContent='+'+earned+' XP today';
    get('quest-progress').value=count;
    get('quest-progress').max=Math.max(active,1);
    get('quest-progress').style.setProperty('--quest-step',100/Math.max(active,1)+'%');
    get('quest-progress-label').textContent=active ? count+' of '+active+' available tasks complete' : 'Waiting for recent reporting data';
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
    if(state?.today!==next.today || state.checked.length>next.checked.length) {
      visited.clear();
      lowerTrophy();
    }
    state=next;
    render();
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
      apply(next);
      if(finished) {
        celebrate();
        collapse(next.today);
      } else {
        status.textContent='Task complete. You earned 25 XP.';
      }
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
    panel.scrollIntoView({block:'start'});
    get('quest-title').focus({preventScroll:true});
  };
  get('quest-recap-button').onclick=()=>openHuddle(state.reportDate);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) load(); });
  document.addEventListener('team-reporting-updated',load);
  setInterval(()=>{ if(!document.hidden) load(); },60000);
  load();
}
