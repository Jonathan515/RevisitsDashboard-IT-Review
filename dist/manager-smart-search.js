const actions = [
  ['Compare departments','compare the three teams, how are all departments doing, side by side monthly results'],
  ['Show biggest changes','which team slipped last month, largest drop or improvement, which team moved the most'],
  ['Which department issued the most appointments last month?','who issued the most, highest number of appointments, top department for issued appointments'],
  ...['Cancel Save','Resale','Revisits'].flatMap(name => [
    ['How many appointments did '+name+' issue last month?','total issued appointments for '+name+' last month'],
    ['Why did Appointments Issued change for '+name+'?','why did '+name+' rise or fall, what drove the change in '+name+' appointments'],
  ]),
];
const query=document.getElementById('smart-search-query');
const run=document.getElementById('smart-search-run');
const status=document.getElementById('smart-search-status');
const results=document.getElementById('smart-search-results');
let model;

async function prepareSearch() {
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;
  env.backends.onnx.wasm.numThreads=1;
  const extract=await pipeline('feature-extraction','onnx-community/all-MiniLM-L6-v2-ONNX',{dtype:'q8',device:'wasm'});
  const options={pooling:'mean',normalize:true};
  const vectors=(await extract(actions.map(([label,examples])=>label+' '+examples),options)).tolist();
  return {embed:async text=>(await extract(text,options)).tolist()[0],vectors};
}

export function rankActions(queryVector,vectors) {
  return vectors.map((vector,index)=>({
    index,score:vector.reduce((score,value,i)=>score+value*queryVector[i],0),
  })).sort((a,b)=>b.score-a.score).slice(0,3).filter(item=>item.score>=.42);
}

function showActions(matches) {
  results.replaceChildren(...matches.map(({index})=>{
    const button=document.createElement('button');
    button.type='button';
    button.textContent=actions[index][0];
    button.dataset.cosmoPrompt=actions[index][0];
    return button;
  }));
}

async function search() {
  const text=query.value.trim();
  if(!text||run.disabled) return;
  run.disabled=true;
  status.textContent=model?'Finding a matching dashboard answer…':'Preparing Smart Search. The first use may take a moment…';
  results.replaceChildren();
  try {
    model ??= prepareSearch();
    const {embed,vectors}=await model;
    const matches=rankActions(await embed(text),vectors);
    showActions(matches);
    status.textContent=matches.length?'Choose an answer to ask Ren.':'No close match. Try a department name or an appointments question.';
  } catch {
    model=undefined;
    showActions([{index:0},{index:1},{index:2}]);
    status.textContent='Smart Search is unavailable in this browser right now. These dashboard answers still work.';
  } finally {
    run.disabled=false;
  }
}

run.addEventListener('click',search);
query.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing) {event.preventDefault();search();}
});
