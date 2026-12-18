import {tiers,loot} from '../dist/treasures.js';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';

const assets = {};
for (const file of ['treasures.js','chest.js','desk.js','desk.css','index.html', 'cosmo.html', 'cosmo.js', 'diagram-preview.html', 'huddle.js', 'huddle-canvas.js', 'huddle-canvas.css', 'huddle-canvas-store.js', 'huddle-canvas-notices.txt', 'supervisor-quest.js', 'supervisor-quest.css', 'reporting-import.js', 'departments.html', 'departments.js', 'departments.css', 'bridge.css', 'workspace.html', 'seasons.html', 'seasons.css', 'seasons.js', 'rewards.js', 'bonus-missions.js', 'workspace-themes.css', 'department-context.js', 'workspace-chooser.css', 'chooser-ren.js', 'operations-board.js', 'manager-smart-search.js', 'monthly-change.js', 'mosaic-core.js', 'manager.html', 'manager.js', 'manager-deck.js', 'manager.css']) {
  assets['/' + file] = {
    body: await readFile(new URL('../dist/' + file, import.meta.url), 'utf8'),
    type: file.endsWith('.html') ? 'text/html; charset=utf-8' :
      file.endsWith('.css') ? 'text/css; charset=utf-8' :
      file.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'text/javascript; charset=utf-8',
  };
}
assets['/manager.css'].body += '\n' + await readFile(new URL('../dist/ren-mini.css',import.meta.url),'utf8');
const promotionStyles = await readFile(new URL('../dist/promotion.css', import.meta.url), 'utf8');
for (const path of ['/seasons.css', '/supervisor-quest.css']) {
  assets[path].body += '\n' + promotionStyles + '\n' + await readFile(new URL('../dist/ren-mini.css', import.meta.url), 'utf8');
}
function fingerprintedAsset(name, extension, asset) {
  const hash = createHash('sha256').update(asset.body).digest('hex').slice(0, 16);
  const path = `/assets/${name}-${hash}.${extension}`;
  assets[path] = {...asset, cacheControl:'public, max-age=31536000, immutable'};
  return path;
}

for(const slot of ['hat','pet','charm']){
  const file='ren-'+slot+'-v3.webp';
  const bytes=await readFile(new URL('../dist/'+file,import.meta.url));
  assets['/'+file]={body:bytes.toString('base64'),type:'image/webp',encoding:'base64',cacheControl:'private, max-age=604800, immutable'};
}
const fleet=await readFile(new URL('../dist/fleet.webp',import.meta.url));
assets['/fleet.webp']={body:fleet.toString('base64'),type:'image/webp',encoding:'base64'};
const companyLogo = await readFile(new URL('../dist/company-logo.png', import.meta.url));
const logo = {body:companyLogo.toString('base64'), type:'image/png', encoding:'base64'};
assets['/company-logo.png'] = logo;
const logoPath = fingerprintedAsset('company-logo', 'png', logo);
for (const [path,asset] of Object.entries(assets)) {
  if (path.endsWith('.html')) asset.body = asset.body.replaceAll('src="/company-logo.png"', `src="${logoPath}"`);
}

let dashboard = assets['/index.html'].body;
const scripts = ['v51-libs', 'v51-enhance'].map(id => {
  const script = dashboard.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`));
  if (!script) throw new Error('Missing dashboard script '+id);
  dashboard = dashboard.replace(script[0], '');
  return script[1];
});
const dashboardScript = fingerprintedAsset('dashboard-enhancements', 'js', {
  body:scripts.join('\n;\n'),
  type:'text/javascript; charset=utf-8',
});
dashboard = dashboard.replace('</head>', `<script defer src="${dashboardScript}"></script></head>`);
const cosmo = assets['/cosmo.html'].body;
const style = cosmo.split('/* cosmo-chat-style-start */')[1]?.split('/* cosmo-chat-style-end */')[0];
const dialog = cosmo.match(/<dialog id="cosmo-chat"[\s\S]*?<\/dialog>/)?.[0];
const launcher = cosmo.match(/<button type="button" id="cosmo-launch"[\s\S]*?<\/button>/)?.[0];
if (!style || !dialog || !launcher) throw new Error('Cosmo chat is missing its markup or styles.');
const mascot = style.match(/\.cosmo-bot\{[\s\S]*?(?=#cosmo-launch:is)/)?.[0];
const blink = style.split('\n').find(line=>line.startsWith('@keyframes cosmo-blink'));
if (!mascot || !blink) throw new Error('Ren mascot styles are missing.');
assets['/workspace.html'].body = assets['/workspace.html'].body.replace('<!-- chooser-ren-style -->',
  () => '<style>'+mascot+'\n'+blink+'</style>');
assets['/index.html'].body = dashboard
  .replace('__COMPANY_LOGO__', logoPath)
  .replace('<!-- cosmo-chat-style -->', () => '<style>' + style + '</style>')
  .replace('<!-- cosmo-dialog -->', () => launcher + '\n' + dialog);
const managerDialog = dialog.replace('<p>How can I help?</p>',
  '<p>What would you like to compare?</p>')
  .replace(/<div class="chat-starters"[\s\S]*?<\/div>/, () => `<div class="chat-starters" aria-label="Suggested prompts">
    <button type="button" data-cosmo-prompt="Compare departments">Compare departments</button>
    <button type="button" data-cosmo-prompt="Show biggest changes">Show biggest changes</button>
    <button type="button" data-cosmo-prompt="Draft huddle update">Draft huddle update</button>
  </div>
  <details id="manager-smart-search">
    <summary>Smart Search</summary>
    <p>Find a dashboard answer from a question in your own words. First use downloads a model to this browser.</p>
    <label for="smart-search-query">Search reporting questions</label>
    <input id="smart-search-query" type="search" maxlength="300" placeholder="Which team slipped last month?">
    <button id="smart-search-run" type="button">Find an answer</button>
    <p id="smart-search-status" role="status"></p>
    <div id="smart-search-results" class="chat-starters" aria-label="Matching dashboard answers"></div>
  </details>`);
assets['/manager.html'].body = assets['/manager.html'].body
  .replace('<!-- cosmo-chat-style -->', () => '<style>' + style + '</style>')
  .replace('<!-- cosmo-dialog -->', () => launcher + '\n' + managerDialog);
const [ranjComponents, ranjPreview, ranjLicense] = await Promise.all(
  ['components.css', 'preview.css', 'LICENSE'].map(file =>
    readFile(new URL('./ranjui/' + file, import.meta.url), 'utf8')),
);
const previewPage = assets['/index.html'].body
  .replace('<html ', '<html data-ui-preview="ranjui" ')
  .replace('</head>', () => '<style>' + ranjComponents + '\n' + ranjPreview + '</style></head>')
  .replace('<main id="overview">', () =>
    '<main id="overview"><section class="ranj-preview-bar" aria-label="Appearance preview">' +
    '<strong>RanjUI preview</strong><a class="btn btn-outline" href="/">Back to standard view</a></section>');
assets['/ranjui-preview'] = {...assets['/index.html'], body: previewPage};
assets['/ranjui-license'] = {body: ranjLicense, type: 'text/plain; charset=utf-8'};
// Validate static files on repeat visits. Personalized pages and APIs stay outside this path.
for(const asset of Object.values(assets)){
  if(asset.cacheControl || asset.type.startsWith('text/html'))continue;
  asset.etag='W/"'+createHash('sha256').update(asset.body).digest('hex').slice(0,32)+'"';
  asset.cacheControl='private, no-cache';
}
const chestSource=(await readFile(new URL('./chest.mjs',import.meta.url),'utf8')).replace("import {loot,tiers} from '../dist/treasures.js';",()=>'const tiers='+JSON.stringify(tiers)+',loot='+JSON.stringify(loot.map(({id,tier})=>({id,tier})))+';');
const source = await readFile(new URL('./index.mjs', import.meta.url), 'utf8');
const output = new URL('../dist/server/', import.meta.url);
await mkdir(output, {recursive: true});
await writeFile(new URL('index.js', output),
  source.replace("import {dailyChest} from './chest.mjs';",()=>chestSource.replaceAll('export ','')).replace("import assets from './assets.mjs';", () => 'const assets = ' + JSON.stringify(assets) + ';'));
