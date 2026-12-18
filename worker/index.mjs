import {dailyChest} from './chest.mjs';
import assets from './assets.mjs';

const keys = ['contacts', 'attempts', 'sets', 'issued', 'canceled', 'netIssued', 'demos', 'orders', 'revenue',
  'sameDay', 'nextDay', 'notHome', 'noDemo', 'leads'];
const dateFormat = /^\d{4}-\d{2}-\d{2}$/;
const json = (data, status = 200) => Response.json(data, {
  status, headers: {'Cache-Control': 'no-store'},
});

const diagramTool = {
  name: 'draw_process_diagram',
  description: 'Render a sequence of stages as an in-chat process diagram when the user asks for a diagram, flowchart, or visual workflow.',
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'steps'],
    properties: {
      title: {type: 'string', maxLength: 72},
      steps: {type: 'array', minItems: 2, maxItems: 7, items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'detail'],
        properties: {
          label: {type: 'string', maxLength: 42},
          detail: {type: 'string', maxLength: 84},
        },
      }},
    },
  },
};

function readDiagram(parts) {
  const input = parts.find(part => part.type === 'tool_use' && part.name === diagramTool.name)?.input;
  if (!input || typeof input.title !== 'string' || !input.title.trim() ||
      !Array.isArray(input.steps) || input.steps.length < 2 || input.steps.length > 7 ||
      input.steps.some(step => typeof step?.label !== 'string' || !step.label.trim() ||
        typeof step.detail !== 'string')) return null;
  return {
    title: input.title.trim().slice(0, 72),
    steps: input.steps.map(({label, detail}) => ({
      label: label.trim().slice(0, 42), detail: detail.trim().slice(0, 84),
    })),
  };
}

const renDepartments = {cancel:'Cancel Save',resale:'Resale',revisits:'Revisits'};
const renMonth = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const renCount = new Intl.NumberFormat('en-US');
const renDelta = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});

function explainIssuedChange(name,{periods,results}) {
  const id=Object.keys(renDepartments).find(key=>renDepartments[key]===name);
  const [latest,prior]=[periods.current,periods.previous].map(period=>
    results.find(row=>row.department===id&&row.month===period.from.slice(0,7)));
  const month=period=>renMonth.format(new Date(period.from+'T00:00:00Z'));
  const heading=name+' · '+month(periods.current)+' vs. '+month(periods.previous);
  const coverage='Reporting days: '+(latest?.days??0)+' vs. '+(prior?.days??0)+
    ((latest?.days??0)!==(prior?.days??0) ? '. Unequal coverage can affect monthly totals.' : '.');
  if(!Number.isFinite(latest?.issued)||!Number.isFinite(prior?.issued)) {
    return [heading,'A comparison needs Appointments Issued in both months.',coverage].join('\n');
  }
  const count=n=>renCount.format(n);
  const move=(a,b)=>a===b?'unchanged':count(Math.abs(a-b))+(a>b?' more':' fewer');
  const lines=[heading,'Appointments issued: '+count(latest.issued)+' vs. '+count(prior.issued)+' ('+move(latest.issued,prior.issued)+').'];
  if(Number.isFinite(latest.sets)&&Number.isFinite(prior.sets)) {
    lines.push('Appointments set: '+count(latest.sets)+' vs. '+count(prior.sets)+' ('+move(latest.sets,prior.sets)+').');
  } else lines.push('Appointments set are missing for at least one month.');
  if(Number.isFinite(latest.issuedPerSet)&&Number.isFinite(prior.issuedPerSet)) {
    const pct=new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1});
    const points=new Intl.NumberFormat('en-US',{maximumFractionDigits:1,signDisplay:'exceptZero'});
    lines.push('Issued per set: '+pct.format(latest.issuedPerSet)+' vs. '+pct.format(prior.issuedPerSet)+
      ' ('+points.format((latest.issuedPerSet-prior.issuedPerSet)*100)+' percentage points). Rate uses entries with both figures.');
  } else lines.push('The issued-per-set rate needs both figures and a positive set total in each month.');
  if (latest.issued!==prior.issued && Number.isFinite(latest.sets)&&Number.isFinite(prior.sets) &&
      Number.isFinite(latest.issuedPerSet)&&Number.isFinite(prior.issuedPerSet)) {
    const direction = (a,b) => a===b?'held steady':a>b?'rose':'fell';
    lines.push('Funnel read: set volume '+direction(latest.sets,prior.sets)+
      ' and issued per set '+direction(latest.issuedPerSet,prior.issuedPerSet)+'.');
  }
  return [...lines,coverage,'The reports show what moved together. They do not identify the cause.'].join('\n');
}

function instantManagerReport(question,{periods,results}) {
  const prompt = question.toLowerCase().trim().replace(/[.!?]+$/,'');
  const explanation = prompt.match(/^why did appointments issued change for (cancel save|resale|revisits)$/);
  if(explanation) return explainIssuedChange(Object.values(renDepartments).find(name=>name.toLowerCase()===explanation[1]),{periods,results});
  const total = prompt.match(/^how many appointments did (cancel save|resale|revisits) issue last month$/);
  const biggest = prompt === 'show biggest changes';
  if(prompt==='which department issued the most appointments last month') {
    const period=periods.current;
    const rows=results.filter(row=>row.month===period.from.slice(0,7)&&
      Object.hasOwn(renDepartments,row.department)&&Number.isFinite(row.issued));
    const month=renMonth.format(new Date(period.from+'T00:00:00Z'));
    if(!rows.length) return month+' · No Appointments Issued figures are available.';
    const max=Math.max(...rows.map(row=>row.issued));
    const leaders=rows.filter(row=>row.issued===max).map(row=>renDepartments[row.department]);
    return month+' · '+leaders.join(' and ')+(leaders.length>1?' tied for the most':' recorded the most')+
      ' appointments issued ('+renCount.format(max)+') among '+rows.length+' of 3 departments with figures.';
  }
  if(!total && !biggest && !['compare departments','what changed across all three departments'].includes(prompt)) return null;
  const monthLabel = period => renMonth.format(new Date(period.from+'T00:00:00Z'));
  const rows = Object.entries(renDepartments).filter(([,name])=>!total||name.toLowerCase()===total[1]).map(([id,name])=>{
    const find = period => results.find(row=>row.department===id&&row.month===period.from.slice(0,7));
    const latest=find(periods.current), prior=find(periods.previous);
    const value=latest?.issued, baseline=prior?.issued;
    const delta = Number.isFinite(value)&&Number.isFinite(baseline)
      ? value===baseline ? 0 : baseline!==0 ? (value-baseline)/Math.abs(baseline) : null : null;
    const format = n => Number.isFinite(n) ? renCount.format(n) : 'unavailable';
    const movement = delta!==null ? renDelta.format(delta) : baseline===0&&Number.isFinite(value) ? 'zero baseline' : 'no comparison';
    const line = total
      ? name+' · '+format(value)+' appointments issued across '+(latest?.days??0)+' reporting days.'
      : name+' · '+format(value)+' vs. '+format(baseline)+' ('+movement+') · reporting days '+(latest?.days??0)+' vs. '+(prior?.days??0);
    return {name,delta,line};
  });
  const heading = total ? monthLabel(periods.current)
    : 'Appointments issued · '+monthLabel(periods.current)+' vs. '+monthLabel(periods.previous);
  const highlights=[];
  if(biggest) {
    const comparable=rows.filter(row=>row.delta!==null);
    for(const [label,delta,valid] of [
      ['Largest increase',Math.max(...comparable.map(row=>row.delta)),n=>n>0],
      ['Largest decrease',Math.min(...comparable.map(row=>row.delta)),n=>n<0],
    ]) {
      if(Number.isFinite(delta)&&valid(delta)) highlights.push(label+' '+renDelta.format(delta)+' · '+comparable.filter(row=>row.delta===delta).map(row=>row.name).join(', '));
    }
    if(!highlights.length) highlights.push(comparable.length ? 'Comparable departments were unchanged.' : 'No comparable percentage changes.');
  }
  return [heading,...highlights,...rows.map(row=>row.line)].join('\n');
}

async function ask(request, env, department, manager = false) {
  if (manager && !request.headers.get('oai-authenticated-user-id')) {
    return json({error:'Sign in to ask Ren about department performance.'},401);
  }
  if (request.method !== 'POST') return json({error: 'Use POST.'}, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({error: 'Open Ask Ren from the dashboard.'}, 403);
  }

  let input;
  try {
    const body = await request.text();
    if (body.length > 100000) return json({error: 'Choose a shorter reporting range.'}, 413);
    input = JSON.parse(body);
  } catch {
    return json({error: 'Invalid report request.'}, 400);
  }

  const {question, days, history = []} = input ?? {};
  let {start, end} = input ?? {};
  if (typeof question !== 'string' || !question.trim() || question.length > 1200 ||
      (!manager && (typeof start !== 'string' || typeof end !== 'string' || !dateFormat.test(start) ||
      !dateFormat.test(end) || start > end || !Array.isArray(days) || days.length > 366 ||
      days.some(day => !day || typeof day.date !== 'string' || !dateFormat.test(day.date) ||
        day.date < start || day.date > end ||
        keys.some(key => day[key] != null && !Number.isFinite(day[key])))))) {
    return json({error: 'Invalid reporting range or figures.'}, 400);
  }

  if (!Array.isArray(history) || history.length > 4 || history.some(turn =>
    !turn || typeof turn.question !== 'string' || turn.question.length > 1200 ||
    typeof turn.answer !== 'string' || turn.answer.length > 5000 ||
    typeof turn.start !== 'string' || !dateFormat.test(turn.start) ||
    typeof turn.end !== 'string' || !dateFormat.test(turn.end))) {
    return json({error: 'Invalid conversation history.'}, 400);
  }

  let managerData;
  if (manager) {
    if (!env.DB) return json({error:'Reporting data is unavailable.'},503);
    try {
      managerData = await readDepartmentPerformance(env);
      start = managerData.periods.previous.from;
      end = managerData.periods.current.to;
      const instant = instantManagerReport(question,managerData);
      if (instant) return json({report:instant,start,end,instant:true});
    } catch {
      return json({error:'Could not load department performance. Try again.'},503);
    }
  }

  if (!env.ANTHROPIC_API_KEY || !env.COSMO_CLAUDE_MODEL) {
    return json({error: manager ? 'Drafting is unavailable. Try Compare departments for a direct answer.' : 'Claude setup is pending. The daily briefing is still available below.'}, 503);
  }
  const streamDraft = manager && /^draft (?:a )?huddle update[.!?]?$/i.test(question.trim());
  const totals = manager ? undefined : days.map(day => ({
    date: day.date,
    ...Object.fromEntries(keys.map(key => [key, day[key] ?? null])),
  }));
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key': env.ANTHROPIC_API_KEY,
      },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: env.COSMO_CLAUDE_MODEL,
        max_tokens: 1400,
        ...(streamDraft ? {stream:true} : {tools:[diagramTool]}),
        system: manager
          ? 'You are Ren in Manager View for Cancel Save (cancel), Resale, and Revisits. Use only the supplied department aggregates for figures. Compare the latest completed calendar month with the preceding month, label both months, and report data coverage. Missing rows or nulls mean unavailable, not zero. Close is net orders divided by demos expressed as a decimal fraction; format it as a percentage. Calculate relative changes as (latest minus prior) divided by the absolute prior value. A changed value with a zero baseline has no percentage change. You can summarize performance and compile manager-ready drafts. For a huddle update, write a short spoken briefing with the main change, any coverage gaps, and a next step. Distinguish observations from proposed actions and never claim to send or publish anything. If a question requires unavailable data, say so. Use history only for conversational context. Return readable plain text. Use draw_process_diagram if asked for a workflow diagram.'
          : 'You are Ren, a helpful assistant for the '+(department==='resale'?'Resale':department==='revisits'?'Revisits':'Cancel Save')+' team. Help with general questions, planning, and drafting even when the daily totals are empty. Use the conversation only to understand follow-up questions. Base all figures on the supplied daily team totals. Narrow the analysis to the dates requested within the supplied calendar year. Interpret relative dates against today. When a data question needs records that are missing, say what is missing and give the latest available reporting date if there is one. You can analyze data and draft actions for review. Never claim to send a message or perform an external action. Null means missing. Missing reporting dates are not zero. For each period, calculate cancellation rate as total canceled divided by total appointments set and give both counts. No representative details are supplied. Clearly label date ranges, cite the figures behind findings, and distinguish suggested actions from facts. Return plain text suitable for a draft to review and copy. When the user requests a diagram, use draw_process_diagram and represent a workflow with two to seven sequential stages. Use short labels and details, and ask for clarification when the workflow is ambiguous.',
        messages: [{role: 'user', content: JSON.stringify({question, start, end, today: new Date().toISOString().slice(0, 10), totals, managerData, history: history.map(({question, answer, start, end}) => ({question, answer, start, end}))})}],
      }),
    });
    if (!response.ok) return json({error: 'Claude could not complete the request. Check the provider configuration or try again.'}, 502);
    if (streamDraft) {
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        return json({error:'The draft stream was unavailable. Try again.'},502);
      }
      return new Response(response.body,{headers:{
        'content-type':'text/event-stream; charset=utf-8','cache-control':'no-store',
        'x-report-start':start,'x-report-end':end,
      }});
    }
    const result = await response.json();
    const report = result.content.filter(part => part.type === 'text').map(part => part.text).join('\n').trim();
    const diagram = readDiagram(result.content);
    const reportingRange = manager ? {start,end} : {};
    if (diagram) {
      const summary = diagram.title + '\n' + diagram.steps.map(({label, detail}, index) =>
        (index + 1) + '. ' + label + (detail ? ' — ' + detail : '')).join('\n');
      return json({report: report || summary, diagram, ...reportingRange});
    }
    if (report) return json({report, ...reportingRange});
  } catch {
    return json({error: 'Claude is temporarily unavailable. Try again.'}, 502);
  }
  return json({error: 'Claude returned an empty report.'}, 502);
}

const mergeReporting = `
  INSERT INTO shared_reporting (date, rep, payload)
  SELECT json_extract(value, '$.date'), json_extract(value, '$.rep'), value
  FROM json_each(?) WHERE 1
  ON CONFLICT(date, rep) DO UPDATE SET payload = excluded.payload
`;

const mergeDepartmentReporting = `
  INSERT INTO department_reporting (department, date, rep, payload)
  SELECT ?, json_extract(value, '$.date'), json_extract(value, '$.rep'), value
  FROM json_each(?) WHERE 1
  ON CONFLICT(department, date, rep) DO UPDATE SET payload = excluded.payload
`;
const workspacePages = {
  '/cancel-save': {scope:'cancel', name:'Cancel Save'},
  '/index.html': {scope:'cancel', name:'Cancel Save'},
  '/resale': {scope:'resale', name:'Resale'},
  '/revisits': {scope:'revisits', name:'Revisits'},
};

function workspaceMarkup(html,workspace) {
  if (workspace.scope === 'resale') {
    const territoryStatus = html.match(/<div id="territory-status"[^>]*>[^<]*<\/div>/)?.[0] ?? '';
    html = html
      .replace(/<section class="territory-branch" id="territory-branch"[\s\S]*?<\/section>/, '')
      .replace(/<a [^>]*href="#territory-branch"[^>]*>[\s\S]*?<\/a>/g, '')
      .replace('<div class="territory-import-body">', '$&' + territoryStatus);
  }
  return html.replaceAll('Cancel Save',workspace.name).replaceAll('CANCEL SAVE',workspace.name.toUpperCase())
    .replace('<html ', '<html data-department="'+workspace.scope+'" ')
    .replace('</head>', '<link rel="stylesheet" href="/workspace-themes.css"></head>');
}

function canPublishTeamData(request, env) {
  const email = request.headers.get('oai-authenticated-user-email');
  return Boolean(email && env.SHARED_DATA_OWNER_EMAIL &&
    email.toLowerCase() === env.SHARED_DATA_OWNER_EMAIL.toLowerCase());
}

async function sharedReporting(request, env, department) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return json({error: 'Sign in to access team data.'}, 401);
  if (!env.DB) return json({error: 'Team storage is unavailable.'}, 503);
  const canUpload = canPublishTeamData(request, env);
  try {
    if (request.method === 'GET') {
      const query = department
        ? env.DB.prepare('SELECT payload FROM department_reporting WHERE department = ? ORDER BY date, rep').bind(department)
        : env.DB.prepare('SELECT payload FROM shared_reporting ORDER BY date, rep');
      const {results} = await query.all();
      return json({rows: results.map(row => JSON.parse(row.payload)), canUpload});
    }
    if (request.method !== 'POST') return json({error: 'Method unavailable.'}, 405);
    if (!canUpload || request.headers.get('Origin') !== new URL(request.url).origin) {
      return json({error: 'Only the dashboard owner can publish team data.'}, 403);
    }
    const body = await request.text();
    if (body.length > 10000000) return json({error: 'Use a smaller reporting export.'}, 413);
    let rows;
    try { rows = JSON.parse(body).rows; } catch { return json({error: 'Invalid upload.'}, 400); }
    if (!Array.isArray(rows) || !rows.length || rows.length > 25000 || rows.some(row =>
      !row || typeof row.date !== 'string' || !dateFormat.test(row.date) ||
      typeof row.rep !== 'string' || !row.rep.trim() || row.rep.length > 160 || row.sample ||
      keys.some(key => row[key] != null && (typeof row[key] !== 'number' || !Number.isFinite(row[key]))))) {
      return json({error: 'Invalid reporting rows.'}, 400);
    }
    const payload = rows.map(row => ({
      date: row.date, rep: row.rep.trim(),
      ...Object.fromEntries(keys.map(key => [key, row[key] ?? null])),
    }));
    const statement = department
      ? env.DB.prepare(mergeDepartmentReporting).bind(department,JSON.stringify(payload))
      : env.DB.prepare(mergeReporting).bind(JSON.stringify(payload));
    await statement.run();
    return json({saved: payload.length});
  } catch {
    return json({error: 'Team data could not be saved or loaded. Try again.'}, 503);
  }
}


const checkpointCalendar = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric',month:'2-digit',day:'2-digit'});
const checkpointRollup = `
  SELECT date, SUM(json_extract(payload,'$.issued')) AS issued
  FROM shared_reporting
  WHERE date BETWEEN ? AND ? AND rep <> '(team total)'
    AND json_type(payload,'$.issued') IN ('integer','real')
  GROUP BY date
`;
const checkpointLatest = `
  SELECT MAX(date) AS date FROM shared_reporting
  WHERE date <= ? AND rep <> '(team total)' AND json_type(payload,'$.issued') IN ('integer','real')
`;
const checkpointReview = `
  INSERT INTO shift_checkpoint_review (user_id,report_date,revision,reviewed_at,outcome)
  SELECT ?, ?, ?, ?, ?
  WHERE ? = COALESCE((SELECT revision FROM shift_report_revision WHERE report_date = ?),0)
    AND EXISTS (SELECT 1 FROM shared_reporting WHERE date = ? AND rep <> '(team total)'
      AND json_type(payload,'$.issued') IN ('integer','real'))
  ON CONFLICT(user_id,report_date,revision) DO NOTHING
`;

async function shiftCheckpoint(request, env) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return json({error:'Sign in to access Shift Checkpoint.'},401);
  if (!env.DB) return json({error:'Checkpoint storage is unavailable.'},503);
  if (request.method !== 'GET' && request.method !== 'POST') return json({error:'Method unavailable.'},405);
  const today = checkpointCalendar.format(new Date());
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== new URL(request.url).origin) return json({error:'Open the checkpoint from the dashboard.'},403);
    let input;
    try { input = await request.json(); } catch { return json({error:'Invalid review.'},400); }
    const {date,revision,outcome} = input ?? {};
    if (typeof date !== 'string' || !dateFormat.test(date) || date > today ||
        !Number.isSafeInteger(revision) || revision < 0 ||
        !['no_action','follow_up'].includes(outcome)) return json({error:'Invalid review.'},400);
    try {
      const reviewedAt = new Date().toISOString();
      await env.DB.prepare(checkpointReview).bind(user,date,revision,reviewedAt,outcome,revision,date,date).run();
      const review = await env.DB.prepare(`SELECT reviewed_at, outcome FROM shift_checkpoint_review
        WHERE user_id = ? AND report_date = ? AND revision = ?
          AND revision = COALESCE((SELECT revision FROM shift_report_revision WHERE report_date = ?),0)`)
        .bind(user,date,revision,date).first();
      return review ? json({review}) : json({error:'The report changed. Refresh it before marking it reviewed.'},409);
    } catch { return json({error:'Could not save the review. Try again.'},503); }
  }
  try {
    const recent = new Date(Date.parse(today+'T00:00:00Z')-21*86400000).toISOString().slice(0,10);
    const latest = await env.DB.prepare(checkpointLatest).bind(today).first();
    const start = latest?.date && latest.date < recent ? latest.date : recent;
    const {results} = await env.DB.prepare(`
      SELECT rollup.date, rollup.issued, COALESCE(v.revision,0) AS revision, v.published_at, r.reviewed_at, r.outcome
      FROM (${checkpointRollup}) rollup
      LEFT JOIN shift_report_revision v ON v.report_date = rollup.date
      LEFT JOIN shift_checkpoint_review r ON r.report_date = rollup.date
        AND r.revision = COALESCE(v.revision,0) AND r.user_id = ?
      ORDER BY rollup.date
    `).bind(start,today,user).all();
    return json({today,reports:results});
  } catch { return json({error:'Could not load the checkpoint. Try again.'},503); }
}

const questTasks = ['issued','performance','huddle'];

async function applyQuestDemoReset(request,env,user,today) {
  if (!env.SUPERVISOR_QUEST_DEMO_RESET) return;
  const schedule = JSON.parse(env.SUPERVISOR_QUEST_DEMO_RESET);
  const email = request.headers.get('oai-authenticated-user-email')?.toLowerCase();
  if (!email || email!==schedule.email || today!==schedule.date || !schedule.id) return;
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM supervisor_quest_check WHERE user_id = ? AND quest_date = ?
      AND NOT EXISTS (SELECT 1 FROM supervisor_quest_demo_reset WHERE user_id = ? AND reset_id = ?)`)
      .bind(user,today,user,schedule.id),
    env.DB.prepare(`INSERT INTO supervisor_quest_demo_reset (user_id,reset_id) VALUES (?,?)
      ON CONFLICT(user_id,reset_id) DO NOTHING`).bind(user,schedule.id),
  ]);
}

async function questLeague(request,env,department){
  const user=request.headers.get('oai-authenticated-user-id');
  if(!user)return json({error:'Sign in to see your department.'},401);
  if(request.method!=='GET')return json({error:'Method unavailable.'},405);
  const today=checkpointCalendar.format(new Date());
  const dept=department||'cancel';
  const week=new URL(request.url).searchParams.get('period')!=='all';
  const table=department?'department_quest_check':'supervisor_quest_check';
  const sql=`WITH daily AS (
    SELECT user_id,quest_date,count(*) AS n FROM ${table}
    WHERE ${department?'department=? AND ':''}quest_date<=?
    GROUP BY user_id,quest_date
  ), earnings AS (
    SELECT user_id, SUM(25*n+CASE WHEN n=3 THEN 25 ELSE 0 END) AS xp,
      SUM(CASE WHEN quest_date>=date(?,'-6 days') THEN 25*n+CASE WHEN n=3 THEN 25 ELSE 0 END ELSE 0 END) AS recent
    FROM daily GROUP BY user_id
    UNION ALL
    SELECT user_id,COUNT(*)*?,0 FROM bonus_mission_submission WHERE department=? AND status='approved' GROUP BY user_id
  ), totals AS (
    SELECT user_id,sum(xp) AS lifetime,sum(${week?'recent':'xp'}) AS points FROM earnings GROUP BY user_id
  ), ranked AS (
    SELECT *,rank() OVER(ORDER BY points DESC) AS place,
      row_number() OVER(ORDER BY points DESC,user_id) AS pos,count(*) OVER() AS players FROM totals WHERE points>0
  ) SELECT * FROM ranked WHERE pos<=10 OR user_id=? ORDER BY pos`;
  try{
    const data=await env.DB.prepare(sql).bind(...(department?[dept]:[]),today,today,bonusMissionXP,dept,user).all();
    const entries=await Promise.all(data.results.map(async r=>{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('quest-league:'+dept+':'+r.user_id));
      const bytes=new Uint8Array(hash);
      const alias=['Comet','Falcon','Nova','Lynx','Ember','Orion','Puma','Finch'][bytes[0]%8]+' '+(1000+((bytes[1]*256+bytes[2])%9000));
      return {alias,me:r.user_id===user,place:r.place,points:r.points,level:Math.floor(r.lifetime/300)};
    }));
    return json({entries,players:data.results[0]?.players||0});
  }catch{return json({error:'Leaderboard temporarily unavailable.'},503)}
}

async function supervisorQuest(request,env,department) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return json({error:'Sign in to access Daily Quest.'},401);
  if (!env.DB) return json({error:'Quest storage is unavailable.'},503);
  if (!['GET','POST'].includes(request.method)) return json({error:'Method unavailable.'},405);

  const today = checkpointCalendar.format(new Date());
  let task;
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== new URL(request.url).origin) return json({error:'Open Daily Quest from the dashboard.'},403);
    let input;
    try { input = await request.json(); } catch { return json({error:'Invalid quest check.'},400); }
    if (!questTasks.includes(input?.task)) return json({error:'Unknown quest task.'},400);
    if (input.date !== today) return json({error:'A new quest day has started. Refresh and try again.'},409);
    task = input.task;
  }

  try {
    if (!task && !department) await applyQuestDemoReset(request,env,user,today);
    const reportTable = department ? 'department_reporting' : 'shared_reporting';
    const departmentFilter = department ? 'department = ? AND ' : '';
    const departmentArgs = department ? [department] : [];
    const latest = await env.DB.prepare(`SELECT MAX(date) AS date FROM ${reportTable}
      WHERE ${departmentFilter}date <= ? AND rep <> '(team total)' AND json_type(payload,'$.issued') IN ('integer','real')`)
      .bind(...departmentArgs,today).first();
    const cutoff = new Date(Date.parse(today+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);
    const reportDate = latest?.date && latest.date>=cutoff ? latest.date : null;
    const focus = new Date(today+'T00:00:00Z').getUTCDay()%2===0 ? 'representatives' : 'performance';
    let comparison = false;
    if (reportDate && focus === 'performance') {
      const months = await env.DB.prepare(`SELECT COUNT(DISTINCT substr(date,1,7)) AS count FROM ${reportTable}
        WHERE ${departmentFilter}date <= ? AND rep <> '(team total)' AND json_type(payload,'$.issued') IN ('integer','real')`).bind(...departmentArgs,today).first();
      comparison = months.count>=2;
    }
    const available = {
      issued:Boolean(reportDate), performance:Boolean(reportDate&&(focus==='representatives'||comparison)), huddle:Boolean(reportDate),
    };
    const questTable = department ? 'department_quest_check' : 'supervisor_quest_check';
    if (task) {
      if (!available[task]) return json({error:'Reporting data for this task is still unavailable.'},409);
      const prefix = department ? 'department,' : '';
      const placeholder = department ? '?,' : '';
      await env.DB.prepare(`INSERT INTO ${questTable} (${prefix}user_id,quest_date,task,checked_at)
        VALUES (${placeholder}?,?,?,?) ON CONFLICT(${prefix}user_id,quest_date,task) DO NOTHING`)
        .bind(...departmentArgs,user,today,task,new Date().toISOString()).run();
    }
    const [checks,totals,bonuses,community,week] = await env.DB.batch([
      env.DB.prepare(`SELECT task FROM ${questTable} WHERE ${departmentFilter}user_id = ? AND quest_date = ?`).bind(...departmentArgs,user,today),
      env.DB.prepare(`SELECT COALESCE(SUM(count*25 + CASE WHEN count=3 THEN 25 ELSE 0 END),0) AS xp,
          COALESCE(SUM(CASE WHEN count=3 THEN 1 ELSE 0 END),0) AS completed_days
        FROM (SELECT COUNT(*) AS count FROM ${questTable} WHERE ${departmentFilter}user_id = ? GROUP BY quest_date)`).bind(...departmentArgs,user),
      env.DB.prepare("SELECT COUNT(*) AS count FROM bonus_mission_submission WHERE department=? AND user_id=? AND status='approved'").bind(department??'cancel',user),
      env.DB.prepare(`SELECT COUNT(*) AS tasks FROM ${questTable} WHERE ${departmentFilter}quest_date BETWEEN date(?,'-6 days') AND ?`).bind(...departmentArgs,today,today),
      env.DB.prepare(`SELECT COUNT(*) AS tasks FROM ${questTable} WHERE ${departmentFilter}user_id=? AND quest_date BETWEEN date(?,'-6 days') AND ?`).bind(...departmentArgs,user,today,today),
    ]);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('season-style:'+user));
    const profileKey=Array.from(new Uint8Array(digest,0,12),byte=>byte.toString(16).padStart(2,'0')).join('');
    return json({profileKey,teamTasks:community.results[0].tasks,weekTasks:week.results[0].tasks,approvedMissions:bonuses.results[0].count,today,reportDate,focus,available,checked:checks.results.map(row=>row.task),
      xp:totals.results[0].xp+bonuses.results[0].count*bonusMissionXP,completedDays:totals.results[0].completed_days});
  } catch { return json({error:'Could not load or save Daily Quest. Try again.'},503); }
}

// This view uses completed calendar months in the department's reporting timezone.
function managerMonths(now) {
  const [year,month] = checkpointCalendar.format(now).split('-').map(Number);
  const boundary = (offset,day=1) => new Date(Date.UTC(year,month-1+offset,day)).toISOString().slice(0,10);
  return {
    current:{from:boundary(-1),to:boundary(0,0)},
    previous:{from:boundary(-2),to:boundary(-1,0)},
  };
}
const monthlyMetrics = ['issued','sets','demos','orders','revenue'];
async function allDepartmentPerformance(request,env) {
  if (!request.headers.get('oai-authenticated-user-id')) return json({error:'Sign in to see department performance.'},401);
  if (request.method !== 'GET') return json({error:'Method unavailable.'},405);
  if (!env.DB) return json({error:'Reporting data is unavailable.'},503);
  try {
    return json(await readDepartmentPerformance(env));
  } catch {
    return json({error:'Could not load department performance. Try again.'},503);
  }
}

async function readDepartmentPerformance(env) {
  const periods = managerMonths(new Date());
  const range = [periods.previous.from,periods.current.to];
  const sums = monthlyMetrics.map(key => `SUM(CASE WHEN json_type(payload,'$.${key}') IN ('integer','real')
    THEN json_extract(payload,'$.${key}') END) AS ${key}`).join(',');
  const issuedPair = "json_type(payload,'$.issued') IN ('integer','real') AND json_type(payload,'$.sets') IN ('integer','real')";
  const closePair = "json_type(payload,'$.orders') IN ('integer','real') AND json_type(payload,'$.demos') IN ('integer','real')";
  const {results} = await env.DB.prepare(`
      WITH reports AS (
        SELECT 'cancel' AS department,date,payload FROM shared_reporting WHERE date BETWEEN ? AND ? AND rep <> '(team total)'
        UNION ALL
        SELECT department,date,payload FROM department_reporting WHERE date BETWEEN ? AND ? AND rep <> '(team total)'
      )
      SELECT department,substr(date,1,7) AS month,COUNT(DISTINCT date) AS days,MAX(date) AS latestDate,${sums},
        1.0 * SUM(CASE WHEN ${closePair} THEN json_extract(payload,'$.orders') END) /
          NULLIF(SUM(CASE WHEN ${closePair} THEN json_extract(payload,'$.demos') END),0) AS close,
        1.0 * SUM(CASE WHEN ${issuedPair} THEN json_extract(payload,'$.issued') END) /
          CASE WHEN SUM(CASE WHEN ${issuedPair} THEN json_extract(payload,'$.sets') END)>0
            THEN SUM(CASE WHEN ${issuedPair} THEN json_extract(payload,'$.sets') END) END AS issuedPerSet
      FROM reports GROUP BY department,substr(date,1,7)`).bind(...range,...range).all();
  const {results:daily}=await env.DB.prepare(`
    WITH points AS (
      SELECT 'cancel' AS department,date,payload FROM shared_reporting WHERE date BETWEEN ? AND ? AND rep <> '(team total)'
      UNION ALL
      SELECT department,date,payload FROM department_reporting WHERE date BETWEEN ? AND ? AND rep <> '(team total)'
    )
    SELECT department,date,SUM(json_extract(payload,'$.issued')) AS issued FROM points
    WHERE json_type(payload,'$.issued') IN ('integer','real') GROUP BY department,date ORDER BY date
  `).bind(...range,...range).all();
  for(const row of results)row.spark=daily.filter(p=>p.department===row.department&&p.date.startsWith(row.month)).map(p=>p.issued);
  return {periods,results};
}

const territoryRequired = ['sets', 'issued', 'demos', 'orders', 'revenue'];
const territoryOptional = ['hours', 'issuedRate', 'demoRate', 'closeRate', 'avgSale', 'rpa'];

async function sharedTerritory(request, env, department) {
  if (!request.headers.get('oai-authenticated-user-id')) return json({error: 'Sign in to access territory data.'}, 401);
  if (!env.DB) return json({error: 'Territory storage is unavailable.'}, 503);
  const canUpload = canPublishTeamData(request, env);
  try {
    if (request.method === 'GET') {
      const statement = department
        ? env.DB.prepare('SELECT payload FROM department_territory WHERE department = ?').bind(department)
        : env.DB.prepare('SELECT payload FROM shared_territory WHERE id = 1');
      const row = await statement.first();
      return json({snapshot: row ? JSON.parse(row.payload) : null, canUpload});
    }
    if (request.method !== 'POST') return json({error: 'Method unavailable.'}, 405);
    if (!canUpload || request.headers.get('Origin') !== new URL(request.url).origin) {
      return json({error: 'Only the dashboard owner can publish territory data.'}, 403);
    }
    const body = await request.text();
    if (body.length > 2000000) return json({error: 'Use a smaller territory report.'}, 413);
    let input;
    try { input = JSON.parse(body)?.snapshot; } catch { return json({error: 'Invalid territory report.'}, 400); }
    if (input === null) {
      const statement = department
        ? env.DB.prepare('DELETE FROM department_territory WHERE department = ?').bind(department)
        : env.DB.prepare('DELETE FROM shared_territory WHERE id = 1');
      await statement.run();
      return json({snapshot: null, canUpload});
    }
    if (!Array.isArray(input?.records) || !input.records.length || input.records.length > 2000 ||
        input.records.some(row => !row || typeof row.name !== 'string' || !row.name.trim() ||
          row.name.length > 200 || territoryRequired.some(key => !Number.isFinite(row[key]) || row[key] < 0))) {
      return json({error: 'Invalid territory records.'}, 400);
    }
    const names = new Set(input.records.map(row => row.name.trim().toLowerCase()));
    if (names.size !== input.records.length) return json({error: 'Duplicate territory names.'}, 400);
    const snapshot = {
      filename: typeof input.filename === 'string' ? input.filename.slice(0, 255) : '',
      uploadedAt: typeof input.uploadedAt === 'string' ? input.uploadedAt.slice(0, 40) : '',
      period: typeof input.period === 'string' ? input.period.slice(0, 100) : '',
      history: [],
      records: input.records.map(row => ({
        name: row.name.trim(),
        ...Object.fromEntries(territoryRequired.map(key => [key, row[key]])),
        ...Object.fromEntries(territoryOptional.map(key => [key, Number.isFinite(row[key]) ? row[key] : null])),
      })),
    };
    const payload = JSON.stringify(snapshot);
    const statement = department
      ? env.DB.prepare('INSERT INTO department_territory (department,payload) VALUES (?,?) ON CONFLICT(department) DO UPDATE SET payload=excluded.payload').bind(department,payload)
      : env.DB.prepare('INSERT INTO shared_territory (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload').bind(payload);
    await statement.run();
    return json({snapshot, canUpload});
  } catch {
    return json({error: 'Territory data could not be saved or loaded. Try again.'}, 503);
  }
}

const bonusMissionXP=100;
const missionFileLimit=256*1024;
const missionFields='id,report_month,direction,filename,status,review_note,evidence';
function missionDecline({periods,results},department) {
  const [current,previous]=[periods.current,periods.previous].map(period=>
    results.find(row=>row.department===department&&row.month===period.from.slice(0,7)));
  const declines=['issued','sets','demos','orders','revenue','close'].flatMap(metric=>{
    const latest=current?.[metric],prior=previous?.[metric];
    if(!Number.isFinite(latest)||!Number.isFinite(prior)||prior<=0||latest>=prior) return [];
    return [{metric,current:latest,previous:prior,change:(latest-prior)/prior,
      currentDays:current.days,previousDays:previous.days,priorMonth:periods.previous.from.slice(0,7)}];
  });
  declines.sort((a,b)=>a.change-b.change);
  return declines[0]??null;
}
async function bonusMissions(request,env,department,path) {
  const user=request.headers.get('oai-authenticated-user-id');
  if(!user) return json({error:'Sign in to access bonus missions.'},401);
  if(!env.DB) return json({error:'Mission storage is unavailable.'},503);
  const canReview=canPublishTeamData(request,env);
  const url=new URL(request.url);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin) return json({error:'Open Ren’s Quest Hub to continue.'},403);
  try {
    if(path==='/api/bonus-missions/file'&&request.method==='GET') {
      const row=await env.DB.prepare('SELECT user_id,filename,file_base64 FROM bonus_mission_submission WHERE id=? AND department=?')
        .bind(url.searchParams.get('id'),department).first();
      if(!row||(!canReview&&row.user_id!==user)) return json({error:'Submission not found.'},404);
      return new Response(Uint8Array.from(atob(row.file_base64),byte=>byte.charCodeAt(0)),{headers:{
        'content-type':'application/octet-stream','x-content-type-options':'nosniff','cache-control':'no-store',
        'content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(row.filename),
      }});
    }
    if(path==='/api/bonus-missions/review') {
      if(!canReview) return json({error:'Reviewer access is required.'},403);
      if(request.method==='GET') {
        const {results}=await env.DB.prepare(`SELECT ${missionFields},submitter FROM bonus_mission_submission
          WHERE department=? AND status='pending' ORDER BY submitted_at LIMIT 50`).bind(department).all();
        return json({submissions:results});
      }
      if(request.method!=='POST') return json({error:'Method unavailable.'},405);
      const {id,decision,note}=await request.json();
      if(typeof id!=='string'||!['approved','returned'].includes(decision)||
        (note!=null&&(typeof note!=='string'||note.length>500))||(decision==='returned'&&!note?.trim())) {
        return json({error:'Choose a decision and include feedback when returning a submission.'},400);
      }
      const result=await env.DB.prepare(`UPDATE bonus_mission_submission SET status=?,review_note=?
        WHERE id=? AND department=? AND status='pending'`).bind(decision,note?.trim()??null,id,department).run();
      if(!result.meta.changes) return json({error:'This submission has already been reviewed.'},409);
      return json({status:decision});
    }
    if(path!=='/api/bonus-missions'||!['GET','POST'].includes(request.method)) return json({error:'Method unavailable.'},405);
    const periods=managerMonths(new Date());
    const month=periods.current.from.slice(0,7);
    const submission=await env.DB.prepare(`SELECT ${missionFields} FROM bonus_mission_submission
      WHERE department=? AND report_month=? AND user_id=?`).bind(department,month,user).first();
    if(request.method==='GET'&&!url.searchParams.has('generate')) return json({submission,canReview,xp:bonusMissionXP});
    const evidence=submission ? (submission.evidence ? JSON.parse(submission.evidence) : null)
      : missionDecline(await readDepartmentPerformance(env),department);
    const direction=submission?.direction??(evidence?'down':null);
    if(request.method==='GET') return json({month,direction,evidence,submission,canReview,xp:bonusMissionXP});
    if(!direction) return json({error:'There is no comparable decline for this department.'},409);
    if(submission&&submission.status!=='returned') return json({error:'This month already has a submission.'},409);
    const body=await request.text();
    if(body.length>350000) return json({error:'Files must be 256 KB or smaller.'},413);
    const input=JSON.parse(body);
    const {filename,file}=input;
    if(input.month!==month||input.direction!==direction||JSON.stringify(input.evidence??null)!==JSON.stringify(evidence)) return json({error:'The report changed. Generate the mission again.'},409);
    if(typeof filename!=='string'||filename.length>120||/[^a-zA-Z0-9_. ()-]/.test(filename)||! /\.(pdf|txt|docx)$/i.test(filename)||
       typeof file!=='string'||file.length>349528||! /^[a-zA-Z0-9+/]+={0,2}$/.test(file)) {
      return json({error:'Upload a PDF, TXT, or DOCX file up to 256 KB.'},400);
    }
    const bytes=atob(file);
    if(!bytes.length||bytes.length>missionFileLimit||(/\.pdf$/i.test(filename)&&!bytes.startsWith('%PDF-'))||
       (/\.docx$/i.test(filename)&&!bytes.startsWith('PK\x03\x04'))) return json({error:'The file format or size is invalid.'},400);
    const result=await env.DB.prepare(`INSERT INTO bonus_mission_submission
      (id,department,report_month,user_id,submitter,direction,filename,file_base64,submitted_at,evidence)
      VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(department,report_month,user_id) DO UPDATE SET filename=excluded.filename,file_base64=excluded.file_base64,
      submitted_at=excluded.submitted_at,status='pending',review_note=NULL WHERE status='returned'`)
      .bind(crypto.randomUUID(),department,month,user,request.headers.get('oai-authenticated-user-email')??'Supervisor',
        direction,filename,file,new Date().toISOString(),evidence?JSON.stringify(evidence):null).run();
    if(!result.meta.changes) return json({error:'This month already has a submission.'},409);
    return json({status:'pending'},201);
  } catch {
    return json({error:'Could not complete the mission request. Try again.'},503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const {pathname} = url;
    // The hosting gateway supplies the signed-in ChatGPT identity.
    const read = request.method === 'GET' || request.method === 'HEAD';
    const redirect = location => new Response(null,{status:303,headers:{Location:location,'Cache-Control':'no-store'}});
    if (!request.headers.get('oai-authenticated-user-id') || !request.headers.get('oai-authenticated-user-email')) {
      if (!read || pathname.startsWith('/api/')) return json({error:'Sign in with ChatGPT.'},401);
      const destination = ['/', '/manager', '/seasons', '/department-huddle', ...Object.keys(workspacePages)].includes(pathname)
        ? pathname + url.search : '/';
      return redirect('/signin-with-chatgpt?return_to='+encodeURIComponent(destination));
    }
    if (['/login','/setup-login','/logout'].includes(pathname)) {
      if (!read) return json({error:'This sign-in method has been retired.'},410);
      return redirect(pathname==='/logout'?'/signout-with-chatgpt?return_to=%2F':'/');
    }
    const department = url.searchParams.get('department');
    if (pathname.startsWith('/api/') && department!==null && !['resale','revisits'].includes(department)) {
      return json({error:'Unknown reporting department.'},404);
    }
    if (pathname === '/api/department-performance' && !department) return allDepartmentPerformance(request,env);
    if (pathname === '/api/team-territory') return sharedTerritory(request, env, department);
    if (pathname === '/api/team-data') return sharedReporting(request, env, department);
    if (['/api/bonus-missions','/api/bonus-missions/file','/api/bonus-missions/review'].includes(pathname)) return bonusMissions(request,env,department??'cancel',pathname);
    if (pathname === '/api/daily-chest') return dailyChest(request,env.DB,checkpointCalendar.format(new Date()),json);
    if (pathname === '/api/quest-league') return questLeague(request,env,department);
    if (pathname === '/api/supervisor-quest') return supervisorQuest(request,env,department);
    if (pathname === '/api/shift-checkpoint' && !department) return shiftCheckpoint(request, env);
    if (pathname === '/api/manager/ask' && !department) return ask(request, env, null, true);
    if (pathname === '/api/cosmo/ask') return ask(request, env, department);
    if (['/departments.html','/workspace.html','/manager.html'].includes(pathname)) return new Response('Not found', {status: 404});
    const workspace = Object.hasOwn(workspacePages,pathname) ? workspacePages[pathname] : null;
    const renWorkspace = pathname.endsWith('/ren') && Object.hasOwn(workspacePages,pathname.slice(0,-4))
      ? workspacePages[pathname.slice(0,-4)] : null;
    const isHuddle = pathname === '/department-huddle';
    const assetPath = workspace ? '/index.html' : renWorkspace ? '/cosmo.html' : pathname === '/' ? '/workspace.html' : pathname === '/manager' ? '/manager.html' : pathname === '/seasons' ? '/seasons.html' : isHuddle ? '/departments.html' : pathname;
    if (!Object.hasOwn(assets,assetPath)) return new Response('Not found', {status: 404});
    const asset = assets[assetPath];
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, {status: 405});
    const cacheHeaders = asset.cacheControl ? {'Cache-Control':asset.cacheControl} : {};
    if(asset.etag){
      cacheHeaders.ETag=asset.etag;
      if(request.headers.get('If-None-Match')?.split(/,\s*/).includes(asset.etag))return new Response(null,{status:304,headers:cacheHeaders});
    }
    const body = request.method === 'HEAD' ? null : workspace || renWorkspace ? workspaceMarkup(asset.body,workspace || renWorkspace) :
      isHuddle ? asset.body.replaceAll('__SCOPE__','all').replaceAll('__TITLE__','Command Center') :
      asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body),byte=>byte.charCodeAt(0)) : asset.body;
    return new Response(body, {
      headers: {'Content-Type': asset.type, ...cacheHeaders},
    });
  },
};
