export const tiers=[
 ['Common',50,'#b9d2ed'],['Uncommon',30,'#56f0b5'],['Rare',10,'#52beff'],['Epic',7,'#d198ff'],['Legendary',3,'#ffd161']
];
// Stable shape and palette identifiers are also the inventory keys.
const designs=[
 ['Cap','hat',0,0], ['Slime','pet',0,0], ['Heart','charm',0,0],
 ['Beanie','hat',1,0], ['Kit','pet',1,0], ['Bolt','charm',1,1],
 ['Sprout','hat',2,1], ['Ghost','pet',2,1], ['Star','charm',2,1],
 ['Mage','hat',3,2], ['Owl','pet',3,2], ['Prism','charm',3,2],
 ['Phoenix','hat',4,3], ['Drake','pet',4,3], ['Eclipse','charm',4,4]
];
const palettes=['Glacier','Berry','Jade','Solar'];
const names={
 hat:['Sky Pilot','Corsair Knot','River Angler','Cloud Racer','Frost Knit','Cherry Chef','Woodland Scout','Mine Light','Little Sprout','Toadstool','Jade Shogun','Dune Prince','Midnight Mage','Skull Captain','Northern Guard','Clockmaker','Ice Queen','Phoenix Crest','Briar King','Lionheart'],
 pet:['Bluebell','Truffle','Puddle','Honeycomb','Snowdrop','Maple','Mossback','Marmalade','Wisp','Plum Bat','Sprig','Tick Tock','Snowy Owl','Rosehorn','Emerald Asp','Sun Scarab','Frostfang','Ember Drake','Jade Dragon','Dawn Phoenix'],
 charm:['Ruby Heart','Ranger’s Glove','Oak Buckler','Royal Decree','Thunderbolt','Book of Hearts','Wild Elixir','Brass Spyglass','North Star','Coral Pearl','Forest Quiver','Lucky Strike','Ocean Diamond','Spirit Lantern','Serpent Blade','Sands of Time','Lunar Eclipse','Flamebrand','Dragon’s Eye','Wings of Dawn']
};
export const loot=designs.flatMap(([name,slot,row,tier])=>palettes.map((tone,col)=>({
 id:name+'-'+tone,name:names[slot][row*4+col],slot,row,col,tier
})));
export const treasure=id=>loot.find(t=>t.id===id);
export function art(t){
 return `<span aria-hidden="true" class="ren-treasure" style="background-image:url(/ren-${t.slot}-v3.webp);background-position:${t.col*100/3}% ${t.row*25}%"></span>`;
}
// Brim width, horizontal centre, seating height and crown compression for each silhouette.
const hatFit=[
 [72,50,20,.67],[74,51,22,.65],[78,50,22,.68],[71,50,23,.72],
 [69,50,17,.72],[68,50,17,.76],[75,50,19,.68],[72,50,18,.70],
 [62,50,15,.77],[74,50,22,.72],[72,50,22,.68],[71,50,21,.73],
 [74,51,20,.72],[78,50,19,.68],[72,50,20,.73],[71,49,18,.71],
 [69,50,20,.68],[72,50,21,.72],[71,50,19,.72],[70,50,18,.71]
];
const held=['','glove','shield','book','','book','flask','scope','','','quiver','','','lamp','blade','lamp','','blade','shield',''];
export function wear(root,p){
 root.querySelectorAll('.drop-wear').forEach(el=>el.remove());
 for(const slot of ['hat','pet','charm']){
  const t=treasure(p[slot]);
  if(t?.slot!==slot)continue;
  const index=t.row*4+t.col;
  let fit='',kind='';
  if(slot==='hat'){
   const [w,x,y,h]=hatFit[index];
   fit=`--brim:${w}%;--seat:${y}%;--center:${x}%;--height:${h};--mini:${Math.round(w*1.43)}%`;
  }
  if(slot==='charm')kind=held[index]||'pendant';
  root.insertAdjacentHTML('beforeend',`<b class="drop-wear drop-${slot} ${kind}" style="${fit}" aria-hidden="true">${art(t)}</b>`);
 }
}
