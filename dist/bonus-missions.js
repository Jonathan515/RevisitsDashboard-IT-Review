const get=id=>document.getElementById(id);
const department=get('bonus-department');
const generate=get('bonus-generate');
const status=get('bonus-status');
const task=get('bonus-task');
const upload=get('bonus-upload');
const fileInput=get('bonus-file');
const review=get('bonus-review');
const items=get('bonus-review-items');
const monthFormatter=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const prompts={
  missing:'Identify which month is missing an Appointments Issued total. Document what report should be checked, who should follow up, and the next step.',
  down:'Compare the two months’ Appointments Issued totals, appointments set, and issued-per-set rate. Cite the figures and write one follow-up for your next huddle.',
  up:'Compare the two months’ Appointments Issued totals, appointments set, and issued-per-set rate. Cite the figures and describe one practice worth checking or repeating.',
  flat:'Explain what changed beneath the steady Appointments Issued total. Compare appointments set and issued-per-set rate, then suggest one follow-up.',
};
const metrics={
  issued:['Appointments Issued','compare appointments set and issued-per-set rate'],
  sets:['Appointments Set','compare reporting coverage and appointment-setting activity'],
  demos:['Demos','compare Appointments Issued and the share that reached a demo'],
  orders:['Net Orders','compare demos and close rate'],
  revenue:['Net Order Revenue','compare net orders and revenue per order'],
  close:['Close Rate','compare net orders and demos'],
};
const count=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const percent=new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1});
const monthLabel=month=>monthFormatter.format(new Date(month+'-01T00:00:00Z'));
function evidenceLabel(month,evidence) {
  const format=evidence.metric==='close'?percent:evidence.metric==='revenue'?currency:count;
  return metrics[evidence.metric][0]+' fell '+percent.format(Math.abs(evidence.change))+
    ', from '+format.format(evidence.previous)+' in '+monthLabel(evidence.priorMonth)+' to '+
    format.format(evidence.current)+' in '+monthLabel(month)+'. Reporting days: '+
    evidence.previousDays+' → '+evidence.currentDays+'.';
}
function investigation(step) {
  return 'Verify both figures against the source reports. Then '+step+
    '. In your answer, cite what you checked, explain what the evidence supports, and suggest one next step. Flag any gaps instead of guessing.';
}
let mission, revision=0, engine;
function endpoint(part='',params={}) {
  const query=new URLSearchParams(params);
  if(department.value!=='cancel') query.set('department',department.value);
  return '/api/bonus-missions'+part+(query.size?'?'+query:'');
}
async function jsonRequest(url,body) {
  const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'Could not complete the request.');
  return result;
}
function showSubmission(submission) {
  if(!submission) {status.textContent='';return;}
  const message={pending:'Answer submitted. Waiting for review.',approved:'Approved · 100 XP earned.',returned:'Returned for revision. Generate the mission to upload a new answer.'};
  status.textContent=message[submission.status]+(submission.review_note?' '+submission.review_note:'');
  generate.disabled=submission.status==='approved'||submission.status==='pending';
}
async function loadDepartment() {
  const active=++revision;
  mission=undefined;
  task.hidden=upload.hidden=review.hidden=true;
  review.open=false;
  fileInput.value='';
  generate.disabled=true;
  status.textContent='';
  if(!department.value) return;
  status.textContent='Checking for a submission…';
  try {
    const data=await jsonRequest(endpoint());
    if(active!==revision) return;
    generate.disabled=false;
    review.hidden=!data.canReview;
    showSubmission(data.submission);
  } catch(error) {
    if(active===revision) {status.textContent=error.message;generate.disabled=false;}
  }
}
function loadRules() {
  engine ??= import('https://cdn.jsdelivr.net/npm/json-rules-engine@7.3.1/dist/index.js/+esm')
    .then(({Engine})=>{
      const rules=new Engine();
      for(const [direction,prompt] of Object.entries(prompts)) rules.addRule({
        conditions:{all:[{fact:'direction',operator:'equal',value:direction}]},
        event:{type:'mission',params:{prompt}},
      });
      for(const [metric,[,step]] of Object.entries(metrics)) rules.addRule({
        conditions:{all:[{fact:'metric',operator:'equal',value:metric}]},
        event:{type:'investigation',params:{prompt:investigation(step)}},
      });
      return rules;
    }).catch(error=>{engine=undefined;throw error;});
  return engine;
}
generate.onclick=async()=>{
  const active=revision;
  generate.disabled=true;
  task.hidden=upload.hidden=true;
  status.textContent='Preparing your mission…';
  try {
    const [data,rules]=await Promise.all([jsonRequest(endpoint('',{generate:'1'})),loadRules()]);
    if(active!==revision) return;
    if(!data.direction) {
      status.textContent='No comparable decline was found for '+monthLabel(data.month)+'. Choose another department or check back after the next report.';
      generate.disabled=false;
      return;
    }
    const {events}=await rules.run({direction:data.evidence?'metric':data.direction,metric:data.evidence?.metric??''});
    if(active!==revision) return;
    mission=data;
    get('bonus-title').textContent='Report review · '+monthFormatter.format(new Date(data.month+'-01T00:00:00Z'));
    get('bonus-evidence').textContent=data.evidence?evidenceLabel(data.month,data.evidence):'';
    get('bonus-prompt').textContent=events[0].params.prompt;
    task.hidden=false;
    upload.hidden=Boolean(data.submission&&data.submission.status!=='returned');
    generate.disabled=false;
    showSubmission(data.submission);
  } catch(error) {
    if(active===revision) {status.textContent='Could not generate a mission. Try again.';generate.disabled=false;}
  }
};
upload.onsubmit=async event=>{
  event.preventDefault();
  const file=fileInput.files[0];
  if(!mission||!file) return;
  if(file.size>256*1024) {status.textContent='Choose a file no larger than 256 KB.';return;}
  const active=revision;
  const url=endpoint();
  const {month,direction,evidence}=mission;
  const submit=upload.querySelector('button');
  submit.disabled=true;
  status.textContent='Submitting your answer…';
  try {
    const bytes=new Uint8Array(await file.arrayBuffer());
    let binary='';
    for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const result=await jsonRequest(url,{month,direction,evidence,filename:file.name,file:btoa(binary)});
    if(active===revision) {upload.hidden=true;fileInput.value='';showSubmission(result);}
  } catch(error) {
    if(active===revision) status.textContent=error.message;
  } finally {submit.disabled=false;}
};

function element(tag,value) {
  const node=document.createElement(tag);
  if(value) node.textContent=value;
  return node;
}
async function loadReviews() {
  const active=revision;
  items.textContent='Loading submissions…';
  try {
    const url=endpoint('/review');
    const {submissions}=await jsonRequest(url);
    if(active!==revision) return;
    items.replaceChildren();
    if(!submissions.length) items.textContent='No submissions waiting for review.';
    for(const row of submissions) {
      const form=element('form');
      form.append(element('h3',row.submitter+' · '+row.report_month));
      const evidence=row.evidence?JSON.parse(row.evidence):null;
      if(evidence) form.append(element('p',evidenceLabel(row.report_month,evidence)));
      form.append(element('p',evidence?investigation(metrics[evidence.metric][1]):prompts[row.direction]));
      const download=element('a','Download '+row.filename);
      download.href=endpoint('/file',{id:row.id});
      const label=element('label','Review feedback (required when returning)');
      const note=element('textarea');
      note.maxLength=500;
      label.append(note);
      const actions=element('div');
      for(const [decision,title] of [['approved','Approve · Award 100 XP'],['returned','Return for revision']]) {
        const button=element('button',title);
        button.type='submit';
        button.value=decision;
        actions.append(button);
      }
      const feedback=element('p');
      feedback.setAttribute('role','status');
      form.append(download,label,actions,feedback);
      form.onsubmit=async event=>{
        event.preventDefault();
        const decision=event.submitter?.value;
        if(!decision) return;
        if(decision==='returned'&&!note.value.trim()) {feedback.textContent='Enter feedback before returning the answer.';return;}
        const buttons=[...actions.querySelectorAll('button')];
        for(const button of buttons) button.disabled=true;
        try {
          await jsonRequest(url,{id:row.id,decision,note:note.value});
          if(active===revision) {
            await loadDepartment();
            review.open=true;
            department.dispatchEvent(new Event('mission-reviewed'));
          }
        } catch(error) {feedback.textContent=error.message;}
        finally {for(const button of buttons) button.disabled=false;}
      };
      items.append(form);
    }
  } catch(error) {if(active===revision) items.textContent=error.message;}
}
review.addEventListener('toggle',()=>{if(review.open) loadReviews();});
department.addEventListener('change',loadDepartment);
department.addEventListener('mission-reviewed',()=>window.dispatchEvent(new Event('bonus-xp-changed')));
loadDepartment();
