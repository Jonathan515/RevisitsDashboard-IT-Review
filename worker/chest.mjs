import {loot,tiers} from '../dist/treasures.js';
export function rollDrop(owned,random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296){
 let roll=random()*100;
 const tier=tiers.findIndex(([,weight])=>(roll-=weight)<0);
 const pool=loot.filter(t=>t.tier===tier);
 const fresh=pool.filter(t=>!owned.has(t.id));
 const choices=fresh.length?fresh:pool;
 return choices[Math.floor(random()*choices.length)].id;
}
export async function dailyChest(request,db,day,reply){
 const user=request.headers.get('oai-authenticated-user-id');
 const opening=request.method==='POST';
 if(opening&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin'},403);
 if(!opening&&request.method!=='GET')return reply({},405);
 try{
  const read=async()=> (await db.prepare(`SELECT day,item FROM ren_daily_chest WHERE user_id=?
   UNION ALL SELECT '' AS day,item FROM ren_daily_chest_before_reset_20261216 WHERE user_id=?
   UNION ALL SELECT CASE WHEN day='2026-12-16' THEN '' ELSE day END,item FROM ren_daily_chest_before_reopen_20261216 WHERE user_id=?
   ORDER BY day DESC`).bind(user,user,user).all()).results;
  let rows=await read();
  if(opening&&!rows.some(r=>r.day===day)){
   const id=rollDrop(new Set(rows.map(r=>r.item)));
   await db.prepare('INSERT OR IGNORE INTO ren_daily_chest(user_id,day,item) VALUES(?,?,?)').bind(user,day,id).run();
   rows=await read();
  }
  const item=rows.find(r=>r.day===day)?.item??null;
  return reply({day,item,repeat:!!item&&rows.some(r=>r.day<day&&r.item===item),owned:[...new Set(rows.map(r=>r.item))]});
 }catch{return reply({error:'Chest unavailable'},503)}
}
