import {art,loot,tiers,treasure} from './treasures.js';
const box=`<svg viewBox="0 0 120 100" aria-hidden="true"><defs>
<linearGradient id="gold" x2=".2" y2="1"><stop stop-color="#fffbc1"/><stop offset=".5" stop-color="#ffb532"/><stop offset="1" stop-color="#bb571b"/></linearGradient>
<linearGradient id="lapis" x2="0" y2="1"><stop stop-color="#54eaff"/><stop offset=".37" stop-color="#3565e8"/><stop offset="1" stop-color="#331667"/></linearGradient></defs>
<g stroke="#201542" stroke-width="3" stroke-linejoin="round">
<path fill="url(#lapis)" d="M13 48V36Q13 15 32 15H88Q107 15 107 36V48ZM15 50H105V86H15Z"/>
<path fill="url(#gold)" fill-rule="evenodd" d="M9 47V34Q9 11 31 11H89Q111 11 111 34V47ZM20 42H100V34Q100 21 87 21H33Q20 21 20 34Z M11 47H109V89H11ZM22 57V79H98V57Z"/>
<path fill="#ffd56d" d="M27 16H37V82H27ZM83 16H93V82H83Z"/><path fill="url(#gold)" d="M7 42H113V55H7ZM60 31L78 48L60 70L42 48Z"/>
<path fill="#63fffd" d="M60 40L69 48L60 59L51 48Z"/></g>
<path fill="white" d="M97 0L100 12L112 15L100 18L97 30L94 18L82 15L94 12ZM12 23L14 30L21 32L14 34L12 41L10 34L3 32L10 30Z"/></svg>`;
const slots={hat:'Headwear',pet:'Companion',charm:'Charm'};
const odds=tiers.map(([name,p,color])=>'<span style="color:'+color+'">'+name+' <b>'+p+'%</b></span>').join('');
const tile=t=>`<div class="loot-tile" style="--rar:${tiers[t.tier][2]}">${art(t)}<strong>${t.name}</strong><small>${tiers[t.tier][0]}</small></div>`;
export function mountChest(panel,player,change,chime,reduced,profileKey){
 const modal=document.createElement('dialog');
 modal.id='daily-reveal';modal.setAttribute('aria-label','Daily chest');
 document.body.append(modal);
 let data,busy=false,timer,disposed=false;
 const find=sel=>modal.querySelector(sel);
 function close(){modal.close();modal.replaceChildren()}
 function render(){
  const item=treasure(data.item);
  panel.innerHTML=`<div class="box-art">${box}</div><div class="drop-info"><strong>Daily chest</strong><div>${item?'Today · '+item.name:'One free item per day'} · Resets at midnight ET</div></div>
  <button class="gold-action">${item?'View reward':'Open chest'}</button><button class="shelf-btn">Collection log · ${data.owned.length}/${loot.length}</button><div class="drop-odds">${odds}</div>`;
  panel.querySelector('.gold-action').onclick=()=>item?reveal(item):open();
  panel.querySelector('.shelf-btn').onclick=collection;
  if(item){
   panel.querySelector('.box-art').innerHTML=art(item);
   panel.querySelector('.drop-odds').hidden=true;
   panel.querySelector('.box-art').style.gridRow='auto';
   panel.querySelector('.gold-action').className='view-drop';
  }
 }
 function show(html){
  modal.setAttribute('aria-label','Daily chest');
  modal.scrollTop=0;
  modal.innerHTML='<button class="drop-close" aria-label="Close">×</button>'+html;
  find('.drop-close').onclick=close;
  if(!modal.open)modal.showModal();
 }
 function equip(t){
  const active=player.prefs[t.slot]===t.id;
  change({[t.slot]:active?null:t.id},active?'Removed '+t.name:'Equipped '+t.name);
 }
 function collection(){
  const owned=new Set(data.owned);
  const groups={hat:'Headwear',pet:'Companions',charm:'Charms'};
  const key='ren.collect.target.'+profileKey;
  let target;
  try{target=treasure(localStorage.getItem(key))}catch{}
  if(target&&owned.has(target.id))target=null;
  let slot=target?.slot||'hat',mode='All',chosen=target||treasure(data.item);
  if(chosen)slot=chosen.slot;
  show(`<section class="ledger">
   <header><h2>Collection log</h2><div><strong>${owned.size} / ${loot.length}</strong> collected</div>
    <progress aria-label="Total collected" max="${loot.length}" value="${owned.size}"></progress></header>
   <div class="chapters" role="group" aria-label="Categories"></div>
   <div class="log-body"><div class="log-page">
    <div class="log-filters" role="group" aria-label="Show items"></div>
    <div class="log-grid"></div></div>
    <aside aria-live="polite"></aside></div></section>`);
  modal.setAttribute('aria-label','Collection log');
  const grid=find('.log-grid'),detail=find('aside');
  const set=(s)=>loot.filter(t=>t.slot===s);
  function control(parent,title,click){
   const b=document.createElement('button');b.textContent=title;b.onclick=click;parent.append(b);return b;
  }
  for(const [s,label] of Object.entries(groups)){
   const count=set(s).filter(t=>owned.has(t.id)).length;
   const b=control(find('.chapters'),label,()=>{slot=s;chosen=null;draw()});
   b.setAttribute('aria-label',label+', '+count+' of '+set(s).length+' collected');b.value=s;b.innerHTML+='<small>'+count+'/'+set(s).length+(count===set(s).length?' ✓':'')+'</small>';
  }
  for(const label of ['All','Owned','Missing']){
   control(find('.log-filters'),label,()=>{mode=label;draw()}).value=label;
  }
  function inspect(){
   for(const b of grid.children){
    b.setAttribute('aria-pressed',String(chosen?.id===b.value));
    b.classList.toggle('worn',player.prefs[slot]===b.value);
    b.classList.toggle('wanted',target?.id===b.value);
   }
   if(!chosen){detail.innerHTML='<strong>'+(mode==='Owned'?'No finds yet':'Set complete!')+'</strong>';return}
   const t=chosen,found=owned.has(t.id),active=player.prefs[slot]===t.id;
   const [rarity,rate,color]=tiers[t.tier];
   detail.style.setProperty('--rar',color);
   detail.innerHTML=`<div class="specimen">${art(t)}</div><div class="log-info"><small>${rarity} · ${slots[slot]}</small><h3>${t.name}</h3><span>${found?(active?'Equipped':'Collected'):'Daily chest · '+rate+'% tier chance'}</span></div>`;
   const action=control(detail,found?(active?'Unequip':'Equip on Ren'):(target===t?'Unpin goal':'Pin as goal'),()=>{
    if(found)equip(t);
    else{
     target=target===t?null:t;
     try{if(target)localStorage.setItem(key,t.id);else localStorage.removeItem(key)}catch{}
    }
    inspect();detail.querySelector('button').focus({preventScroll:true});
   });
   action.setAttribute('aria-pressed',String(found?active:target===t));
  }
  function draw(){
   for(const b of modal.querySelectorAll('.chapters button,.log-filters button'))b.setAttribute('aria-pressed',String(b.value===slot||b.value===mode));
   grid.replaceChildren();
   const items=set(slot).filter(t=>mode==='All'||owned.has(t.id)===(mode==='Owned'));
   if(!items.includes(chosen))chosen=items.find(t=>t.id===player.prefs[slot])||items.find(t=>owned.has(t.id))||items[0];
   for(const t of items){
    const found=owned.has(t.id);
    const b=control(grid,'',()=>{chosen=t;inspect()});
    b.className=found?'found':'unfound';b.value=t.id;
    b.style.setProperty('--rar',tiers[t.tier][2]);
    b.title=t.name+' · '+tiers[t.tier][0]+' · '+(found?'Collected':'Missing');
    b.setAttribute('aria-label',b.title);
    b.innerHTML=art(t);
   }
   if(!items.length)grid.textContent=mode==='Owned'?'Open the daily chest to collect items.':'Every item in this category is yours.';
   inspect();
  }
  draw();
 }
 function reveal(t,animate=false){
  show(`<div class="drop-win" style="--rar:${tiers[t.tier][2]}"><p>${data.repeat?'Already collected':'Daily reward'} · ${slots[t.slot]}</p>${tile(t)}
  <button class="gold-action"></button><button class="browse">Collection log</button></div>`);
  const b=find('.gold-action');
  function sync(){b.textContent=player.prefs[t.slot]===t.id?'Equipped ✓':'Equip on Ren';b.disabled=player.prefs[t.slot]===t.id}
  sync();b.onclick=()=>{equip(t);sync();find('p').textContent='Equipped · '+slots[t.slot];close()};
  find('.browse').onclick=collection;
  if(!animate)return;
  chime([523,659,784,1047,...(t.tier>=3?[1319,1568]:[])]);
  find('.loot-tile').animate([{transform:'scale(.55)',opacity:0},{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:480});
  for(let i=0;i<28;i++){
   const spark=document.createElement('i');find('.drop-win').append(spark);
   spark.animate([{transform:'rotate('+i*137+'deg) translateY(-60px)'},{transform:'rotate('+i*137+'deg) translateY(-'+(120+Math.random()*150)+'px)',opacity:0}],{duration:650+Math.random()*550,fill:'forwards'});
  }
 }
 function spin(t){
  if(reduced.matches)return reveal(t);
  const stop=34;
  const cards=Array.from({length:stop+5},(_,i)=>tile(i===stop?t:loot[Math.floor(Math.random()*loot.length)]));
  show('<h2>Daily chest</h2><div class="drop-window" aria-hidden="true"><div class="drop-track">'+cards.join('')+'</div></div><button class="skip">Skip animation</button>');
  const track=find('.drop-track'),step=track.children[1].offsetLeft-track.children[0].offsetLeft;
  const start=-2*step-step/2,end=-stop*step-step/2;
  const anim=track.animate([{transform:'translateX('+start+'px)'},{transform:'translateX('+end+'px)'}],{duration:4650,easing:'cubic-bezier(.12,.5,.14,1)',fill:'forwards'});
  let last=-1;
  function tick(){
   if(!track.isConnected||!modal.open){anim.cancel();return}
   const progress=anim.effect.getComputedTiming().progress;
   const index=Math.round(2+progress*(stop-2));
   if(index!==last){track.children[last]?.classList.remove('selected');track.children[index].classList.add('selected');last=index;chime([390+index*7])}
   if(anim.playState==='running'||anim.pending)requestAnimationFrame(tick);
  }
  tick();find('.skip').onclick=()=>anim.finish();
  anim.onfinish=()=>{if(modal.open&&track.isConnected)reveal(t,true)};
 }
 async function refresh(opening=false){
  if(busy||disposed)return;
  busy=true;
  try{
   const r=await fetch('/api/daily-chest',{method:opening?'POST':'GET',cache:'no-store'});
   if(!r.ok)throw Error();
   data=await r.json();
   if(disposed)return;
   render();
   if(opening)spin(treasure(data.item));
  }catch{
   if(disposed)return;
   panel.innerHTML='<strong>Couldn’t load your daily chest.</strong><button>Try again</button>';
   panel.querySelector('button').onclick=()=>refresh();
  }finally{busy=false}
 }
 function open(){
  panel.querySelectorAll('button').forEach(b=>b.disabled=true);
  panel.querySelector('button').textContent='Opening…';chime([330,494]);refresh(true);
 }
 const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 function check(){if(!document.hidden&&!modal.open&&data&&data.day!==calendar.format(new Date()))refresh()}
 timer=setInterval(check,15000);document.addEventListener('visibilitychange',check);
 panel.textContent='Loading daily chest…';refresh();
 return ()=>{disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',check);modal.remove()};
}
