import {wear,treasure} from './treasures.js';
export const xpPerLevel=300;
export const badges=[
  ['Starter','#ffd472','#a45a15','M40 20 46 33 60 35 50 45 52 59 40 52 28 59 30 45 20 35 34 33Z'],
  ['Guardian','#7affa9','#00845d','M40 19 58 26V38Q58 51 40 62Q22 51 22 38V26ZM40 27V53Q51 46 51 38V31Z'],
  ['Trailblazer','#ff9964','#b23336','M41 16Q55 33 48 39L56 33Q64 53 44 61Q49 51 39 44L34 60Q15 51 26 34L31 39Q29 29 41 16Z'],
  ['Vanguard','#6fe7ff','#1761ab','M41 19H58L45 36H56L29 64 35 45H24Z'],
  ['Navigator','#beb2ff','#5640c5','M55 23 46 46 23 56 33 33ZM40 36A4 4 0 1 0 40 44A4 4 0 1 0 40 36M24 25H30V30H24ZM50 50H56V56H50Z'],
  ['Pathfinder','#ff96c9','#bc3471','M18 53 36 22 45 37 50 30 64 53ZM30 42 36 38 42 42 36 31Z'],
  ['Sovereign','#ffdf70','#bd6013','M19 28 32 37 40 20 48 37 61 28 56 51H24ZM25 55H55V60H25Z'],
  ['Eclipse','#a7bbff','#4540bc','M51 20A22 22 0 1 0 60 50A20 20 0 0 1 51 20ZM53 27 56 34 63 37 56 40 53 47 50 40 43 37 50 34Z'],
  ['Phoenix','#ff926b','#bb284b','M15 21 35 33 40 23 45 33 65 21 57 41 47 45 40 62 33 45 23 41ZM40 37 36 42 40 49 44 42Z'],
  ['Supernova','#94fff2','#1161bc','M40 13 46 32 63 23 51 40 63 57 46 48 40 67 34 48 17 57 29 40 17 23 34 32ZM40 32 34 40 40 48 46 40Z']
];
export const colors={Jade:'#72f3cd',Glacier:'#80ccff',Orchid:'#c1a1ff',Solar:'#ffcb71',Coral:'#ff9386',Pearl:'#daeaff',Rose:'#ff97c4',Lime:'#bdff70',Cobalt:'#82a4ff',Ember:'#ffa155'};
export const gear=[['cadet','Cadet',0],['shield','Guardian',1],['blade','Vanguard',3],['crown','Champion',6]];
export const cosmetics={
  finish:[['smooth','Smooth',0],['racing','Racing',0],['gold','Gilded',2],['ice','Crystal',4]],
  aura:[['none','Off',0],['spark','Sparks',0],['nova','Sun rays',0],['ripple','Pulse',3],['orbit','Orbit',2],['prism','Prism',5]],
  eyes:[['classic','Classic',0],['round','Round',0],['smile','Happy',0],['heart','Hearts',1],['visor','Visor',2],['star','Starburst',4]],
  accessory:[['none','None',0],['antenna','Antenna',0],['ears','Cat ears',0],['phones','Headset',1],['halo','Halo',3],['crest','Crest',5]]
};
let seq=0;
export function medal(index){
  const locked=index<0;
  const [,light,dark,icon]=badges[index]||['','#7d91a5','#334457','M32 35V31A8 8 0 0 1 48 31V35H52V54H28V35ZM36 35H44V31A4 4 0 0 0 36 31ZM38 41V48H42V41Z'];
  const id='medal'+seq++;
  const frame=['40,4 70,20 70,54 40,74 10,54 10,20','40,5 71,15 67,54 40,76 13,54 9,15','40,2 75,39 40,76 5,39','40,4 73,24 62,61 40,76 18,61 7,24','25,6 55,6 73,24 73,54 55,72 25,72 7,54 7,24','40,2 72,27 72,59 40,75 8,59 8,27','12,14 68,14 68,48 54,65 40,76 26,65 12,48','40,3 66,14 77,40 66,66 40,77 14,66 3,40 14,14','7,10 40,19 73,10 68,50 40,76 12,50','40,2 52,12 68,12 68,28 78,40 68,52 68,68 52,68 40,78 28,68 12,68 12,52 2,40 12,28 12,12 28,12'][index]||'40,6 69,22 69,55 40,73 11,55 11,22';
  return `<svg aria-hidden="true" viewBox="0 0 80 80" width="72" height="72" style="display:block;max-width:100%;height:auto">
    <defs><linearGradient id="${id}" x2=".45" y2="1"><stop stop-color="${locked?light:'#fff8da'}"/><stop offset=".39" stop-color="${light}"/><stop offset=".4" stop-color="${dark}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>
    <polygon points="${frame}" transform="translate(0 3)" fill="${dark}"/>
    <polygon points="${frame}" stroke="${light}" fill="url(#${id})"/>
    <polygon points="${frame}" transform="translate(6 6) scale(.85)" stroke="#071624" stroke-width="2" fill="#102234"/>
    <polygon points="${frame}" transform="translate(9 9) scale(.775)" stroke="${dark}" fill="${dark}" fill-opacity=".27"/>
    <path fill-rule="evenodd" d="${icon}" fill="${light}" stroke="${locked?'none':'#fff9'}" stroke-width=".9"/>
    ${locked?'':'<path fill="#fff" d="M17 11h3v5h5v3h-5v5h-3v-5h-5v-3h5Z"/>'}
  </svg>`;
}
export function profile(data,dept){
  const key='ren-style:'+data.profileKey+':'+dept;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  const level=Math.floor(data.xp/xpPerLevel);
  const top=Math.min(level,badges.length-1);
  const rank=gear.findLast(g=>level>=g[2]);
  const prefs={
    ...Object.fromEntries(['hat','pet','charm'].map(slot=>[slot,treasure(saved?.[slot])?.slot===slot?saved[slot]:null])),
    ...Object.fromEntries(Object.entries(cosmetics).map(([slot,options])=>[
      slot,options.find(([id,,required])=>id===saved?.[slot]&&level>=required)?.[0]??options[0][0]
    ])),
    color:Object.hasOwn(colors,saved?.color)?saved.color:'Jade',
    look:saved?.look==='scorecard'?'scorecard':'quest',
    pin:Number.isInteger(saved?.pin)&&saved.pin>=0&&saved.pin<=top?saved.pin:null,
    suit:gear.some(g=>g[0]===saved?.suit&&level>=g[2])?saved.suit:'auto'
  };
  return {level,top,rank,prefs,get badge(){return prefs.pin??top},
    save(){try{localStorage.setItem(key,JSON.stringify(prefs));localStorage.setItem('ren-recent:'+data.profileKey,dept);return true}catch{return false}}};
}
export function taskIcon(id){
  const path={issued:'M4 20V11H8V20ZM10 20V4H14V20ZM16 20V8H20V20Z',performance:'M3 18L9 11 13 14 21 5M14 5H21V12',huddle:'M3 4H21V17H12L6 21V17H3ZM8 9H16M8 12H13'}[id];
  return `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${path}"/></svg>`;
}

// First visit establishes the baseline. Future visits also catch reviewed missions.
export function checkLevelUp(data,dept,previous){
  const key='ren-level:'+data.profileKey+':'+dept;
  const level=Math.floor(data.xp/xpPerLevel);
  let last=previous ? Math.floor(previous.xp/xpPerLevel) : null;
  try{
    const stored=localStorage.getItem(key);
    if(stored!==null) last=Number(stored);
    localStorage.setItem(key,String(level));
  }catch{}
  if(last===null||last>=level||!Number.isFinite(level)) return;
  document.getElementById('ren-promotion')?.remove();
  const banner=document.createElement('aside');
  banner.id='ren-promotion';
  banner.setAttribute('role','status');
  const reward=badges[level];
  banner.innerHTML=medal(Math.min(level,badges.length-1))+
    '<div><strong>Level '+level+' reached!</strong><span>'+(reward?reward[0]+' badge unlocked':'Ren leveled up')+'</span></div>'+
    '<button aria-label="Dismiss level up">×</button>';
  document.body.append(banner);
  banner.querySelector('button').onclick=()=>banner.remove();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    banner.animate([{opacity:0,translate:'0 -42px'},{opacity:1,translate:'0 6px',offset:.72},{translate:'0 0'}],{duration:460});
    banner.firstChild.animate([{scale:.2,rotate:'-50deg'},{scale:1.26,rotate:'8deg',offset:.66},{scale:1,rotate:'0deg'}],{duration:680});
    for(let i=0;i<24;i++){
      const angle=i*Math.PI/12;
      const spark=document.createElement('i');
      banner.append(spark);
      const radius=65+32*(i%3);
      spark.animate([{opacity:0},{opacity:1,offset:.18},{opacity:0,transform:'translate('+Math.cos(angle)*radius+'px,'+Math.sin(angle)*radius+'px) rotate(165deg)'}],{duration:950,delay:280,fill:'both'});
    }
  }
  setTimeout(()=>banner.remove(),7500);
}

// Both the workshop preview and the real chat control use this renderer.
export function dressRen(root,player,dept,data){
  if(!root)return;
  const {prefs:p,badge,rank}=player;
  const gear=p.suit==='auto'?rank[0]:p.suit;
  let sky='';
  try{sky=JSON.parse(localStorage.getItem('ren-vault:'+data.profileKey+':'+dept))?.theme||''}catch{}
  const signature=JSON.stringify([p,badge,gear,sky]);
  if(root._costume===signature)return;
  root._costume=signature;
  root.classList.add('ren-mini');
  root.style.setProperty('--tint',colors[p.color]);
  for(const slot of Object.keys(cosmetics))root.dataset[slot]=p[slot];
  root.dataset.gear=gear;
  root.dataset.sky=sky;
  let head=root.querySelector('.cosmo-bot');
  if(!head){
    root.innerHTML='<span class="cosmo-bot"><span class="bot-face"><i></i><i></i></span></span>';
    head=root.firstChild;
  }
  wear(head,p);
  head.querySelectorAll('.trim,.crest-pin,.kit').forEach(el=>el.remove());
  head.insertAdjacentHTML('beforeend','<span class="trim"></span><span class="crest-pin">'+medal(badge)+'</span><span class="kit"></span>');
}
