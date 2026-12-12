import {blank, example, id, today, counter, stock, reserved, available, netUsed, post, reserve, step, size, gauge, finish, validate, check, migrate, catalogLot, archiveLot, removeLot, measurement, shaping, units, purchaseAmounts} from './domain.js';
import {HTTPSYarnProvider,LocalYarnProvider,searchEndpoint,groupYarnResults,imageLink,colorwayImage,colorwayImageStatus} from './search.js';

const nav = document.querySelector('#nav');
const content = document.querySelector('#content');
const dialog = document.querySelector('#dialog');
const form = document.querySelector('#form');
const error = document.querySelector('#form-error');
const toast = document.querySelector('#toast');
const pages = [['studio','⌂','Studio'],['stash','◈','Stash'],['patterns','▤','Patterns'],['projects','▣','Projects'],['tools','✣','Tools'],['settings','⚙','Settings']];
let db, state, snapshotVersion, demo = false, saving = false, submit, toastTimer;
let filter = '', stockFilter = 'all', sizingDraft, sizingResult;
let lotGroup = '', lotLayout = 'grid', lotFilters = {}, candidates = [], searchRun, gatewayStatus;
let searchDelay, productRun;
const localYarn = new LocalYarnProvider();
const sourceNames = {manufacturer:'Manufacturer',retailer:'Authorized retailer',ravelry:'Ravelry',web_search:'Web result'};
const evidenceNames = {name:'Product name',brand:'Brand',fiber:'Fiber',grams:'Weight per skein',meters:'Length per skein',weight:'Yarn weight',price:'Listed price'};
function localSearchReady() {
  return !!(gatewayStatus?.openaiWeb || gatewayStatus?.brave || gatewayStatus?.ravelry || gatewayStatus?.manufacturers || gatewayStatus?.retailers);
}
function onlineStatus() {
  return [prefs().endpoint && 'Authorized service',gatewayStatus?.ravelry && 'Ravelry',gatewayStatus?.manufacturers && 'Manufacturer',
    gatewayStatus?.retailers && 'Authorized retailer',!gatewayStatus?.ravelry && gatewayStatus?.openaiWeb && 'OpenAI Web Search',
    !gatewayStatus?.ravelry && gatewayStatus?.brave && 'Brave Search',
    gatewayStatus?.ai && 'AI 辅助'].filter(Boolean).join(' · ') ||
    (gatewayStatus === undefined ? 'Checking local search service' : 'Online search is not configured');
}

const statuses = [['planned','计划中'],['swatching','打样中'],['active','编织中'],['hold','暂停'],['blocking','定型中'],['finished','已完成'],['frogged','已拆线'],['archived','Archived']];
const categories = ['毛衣','开衫','背心','帽子','袜子','手套','连指手套','围巾','兜帽','披肩'];
const measuring = [
  ['height','身高'],['bust','胸围'],['waist','腰围'],['hip','臀围'],['shoulder','肩宽'],['neck','颈围'],['back','背长'],
  ['arm','臂长'],['upperArm','上臂围'],['wrist','腕围'],['armhole','袖窿深度'],['garment','期望衣长'],
  ['head','头围'],['headHeight','头高'],['face','脸部开口'],['palmWidth','掌围'],['palmLength','掌长'],
  ['thumbWidth','拇指围'],['thumbLength','拇指长'],['foot','足长'],['footWidth','足围'],['ankle','踝围'],
  ['calf','小腿围'],['heel','脚跟斜围']
];
const caption = (list,key) => list.find(entry => entry[0] === key)?.[1] ?? '';
const prefs = () => state.preferences ?? {};
const editable = project => project && !project.completed && !['archived','frogged'].includes(project.status);
const unit = () => prefs().unit === 'in' ? 'in' : 'cm';
const toCM = value => value * units[unit()];
const fromCM = value => value / units[unit()];
const route = () => location.hash.slice(1).split('/');
const fmt = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2});
const num = value => fmt.format(value);
const date = value => new Date(value).toLocaleDateString('zh-CN');
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const btn = (title, action, key = '', style = '', disabled = false) => '<button class="btn ' + style + '" data-action="' + action + '" data-id="' + esc(key) + '" type="button"' + (disabled ? ' disabled' : '') + '>' + esc(title) + '</button>';
const link = (title, destination, style = '') => '<a class="btn ' + style + '" href="#' + destination + '">' + esc(title) + '</a>';
const tile = (symbol, name, destination, action = '') => {
  const inside = '<span aria-hidden="true">' + symbol + '</span><strong>' + esc(name) + '</strong><span aria-hidden="true">›</span>';
  return action ? '<button type="button" class="tile card" data-action="' + action + '">' + inside + '</button>' : '<a class="tile card" href="#' + destination + '">' + inside + '</a>';
};
const top = (title, actions = '') => '<header class="top"><h1>' + esc(title) + '</h1><div class="actions">' + actions + '</div></header>';
const section = (title, inside, action = '') => '<section class="section"><div class="section-title"><h2>' + esc(title) + '</h2>' + action + '</div>' + inside + '</section>';
const empty = (title, text, action = '') => '<div class="empty"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + action + '</div>';
const row = (title, sub, actions = '') => '<div class="row"><div><strong>' + esc(title) + '</strong><p class="muted">' + esc(sub) + '</p></div><div class="actions">' + actions + '</div></div>';
const alt = (value, fallback) => value === '' || value == null ? fallback : value;
const opt = (value, label, current) => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>';
const field = (label, name, value = '', opts = '') => '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value) + '" ' + opts + '></label>';
const number = (label, name, value = '', opts = 'min="0" step="any"') => field(label, name, value, 'type="number" inputmode="decimal" ' + opts);
const select = (label, name, list, current = '') => '<label>' + esc(label) + '<select aria-label="' + esc(label) + '" name="' + name + '">' + list.map(([value, title]) => opt(value, title, current)).join('') + '</select></label>';
const notes = value => '<label>Notes<textarea name="notes">' + esc(value) + '</textarea></label>';
const by = (list, key) => list.find(value => value.id === key);
const fileField = (label = '照片') => '<label>' + esc(label) + '<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>';
const optionalPhoto = item => item?.photo ? '<label><span><input type="checkbox" name="removePhoto"> Remove current photo</span></label>' : '';
const photoMarkup = item => item?.photo ? '<div class="sample-swatch"><img src="' + esc(item.photo) + '" alt=""></div>' : '';
function yarnImage(image, name) {
  const url = imageLink(image);
  return url ? '<div class="sample-swatch"><img src="' + esc(url) + '" alt="' +
    esc(name) + '" loading="lazy" referrerpolicy="no-referrer"></div>' : '';
}
function lotPhoto(lot) {
  return photoMarkup(lot) || yarnImage(by(state.colors,lot.colorway)?.image,lot.color);
}
const kinds = [['购入','购入'],['消耗','消耗'],['丢弃','丢弃'],['赠送','赠送'],['调整','称重调整']];
function notify(message) { toast.textContent = message; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.textContent = ''; }, 4200); }
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('stitch-studio-web', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspaces');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function read(key) {
  return new Promise((resolve, reject) => {
    const request = db.transaction('workspaces').objectStore('workspaces').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function persist(key, value, expected) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspaces', 'readwrite');
    const store = tx.objectStore('workspaces');
    const request = store.get(key);
    const revision = id();
    request.onsuccess = () => {
      if (request.result?.revision !== expected) { tx.abort(); reject(new Error('Another tab changed the workspace. Refresh and try again.')); return; }
      store.put({value, revision}, key);
    };
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(tx.error ?? new Error('Could not save. Check available browser storage.'));
  });
}
const workspace = () => demo ? 'example' : 'personal';
async function load() {
  const entry = await read(workspace());
  state = entry ? validate(entry.value) : (demo ? example() : blank());
  snapshotVersion = entry?.revision;
  render();
}
async function change(apply, refresh = true) {
  check(!saving, 'A save is in progress. Try again in a moment.');
  saving = true;
  try {
    const next = structuredClone(state);
    await apply(next);
    snapshotVersion = await persist(workspace(), next, snapshotVersion);
    state = next;
    if (refresh) render();
  } finally { saving = false; }
}
function open(title, fields, action, saveLabel = 'Save') {
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#fields').innerHTML = fields;
  document.querySelector('#dialog-actions').innerHTML = btn('Cancel','close') + (action ? '<button class="btn primary" type="submit">' + esc(saveLabel) + '</button>' : '');
  error.textContent = '';
  submit = action;
  if (!dialog.open) dialog.showModal();
}
const dataURL = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});
const safeFile = async (file, mime, max) => {
  if (!file?.size) return null;
  check(file.size <= max, '文件过大。');
  if (mime === 'pdf') {
    check((await file.slice(0, 5).text()) === '%PDF-', '请选择有效的 PDF 文件。');
    return (await dataURL(file)).replace(/^data:[^;]*;/, 'data:application/pdf;');
  }
  check(/^(image\/(jpeg|png|webp|gif))$/.test(file.type), '请选择 JPG、PNG、WebP 或 GIF 图片。');
  return dataURL(file);
};
const urlValue = value => {
  if (!value) return '';
  const url = new URL(value);
  check(['https:', 'http:'].includes(url.protocol), '请输入网页链接。');
  return url.href;
};
function render() {
  const [slug, key, extra] = route();
  const page = slug || 'studio';
  const selected = pages.some(([slug]) => slug === page) ? page : ['swatches','finished','measurements'].includes(page) ? 'studio' : 'tools';
  nav.innerHTML = pages.map(([slug, icon, title]) => '<a href="#' + slug + '"' + (selected === slug ? ' aria-current="page"' : '') + '><span aria-hidden="true">' + icon + '</span>' + title + '</a>').join('');
  let view;
  switch (page) {
    case 'stash': view = key ? lotDetail(by(state.yarn, key)) : stash(); break;
    case 'patterns': view = key ? patternDetail(by(state.patterns, key), extra) : patterns(); break;
    case 'projects': view = key ? projectDetail(by(state.projects, key)) : projects(); break;
    case 'swatches': view = swatches(); break;
    case 'measurements': view = profiles(key); break;
    case 'yarn-search': view = yarnSearch(); break;
    case 'finished': view = finished(key); break;
    case 'tools': view = tools(key); break;
    case 'settings': view = settings(); break;
    default: view = dashboard();
  }
  const demoBar = demo ? '<div class="sample"><span>Sample workspace · stored separately from your personal data</span>' + btn('Return to personal workspace','demo') + '</div>' : '';
  content.innerHTML = demoBar + view;
  showSizingMode();
  attachPDF();
  renderRuler();
}
function dashboard() {
  const active = state.projects.filter(editable).sort((first,second) => (second.workedAt ?? second.at ?? '').localeCompare(first.workedAt ?? first.at ?? ''));
  const lots = state.yarn.filter(lot => !lot.archived && stock(state,lot.id) > 1e-8);
  const mass = lots.reduce((total,lot) => total + stock(state,lot.id),0);
  const lengths = lots.map(lengthOf);
  const meters = lengths.length && lengths.every(Number.isFinite) ? lengths.reduce((sum,value) => sum + value,0) : undefined;
  const recent = [
    ...state.ledger.filter(item => item.kind === '购入').map(item => ({at:item.at,name:by(state.yarn,item.yarn)?.name,label:'Yarn purchase',href:'stash/' + item.yarn})),
    ...state.patterns.filter(item => item.updatedAt).map(item => ({at:item.updatedAt,name:item.name,label:'Pattern updated',href:'patterns/' + item.id})),
    ...state.projects.filter(item => item.workedAt).map(item => ({at:item.workedAt,name:item.name,label:'Knitting progress',href:'projects/' + item.id})),
    ...state.finished.map(item => ({at:item.at,name:item.name,label:'Project finished',href:'finished/' + item.id}))
  ].sort((first,second) => second.at.localeCompare(first.at)).slice(0,5);
  return top('Knitting studio', btn('＋ Quick add','quick','', 'primary')) +
    '<div class="stats">' +
    [[lots.length,num(mass) + ' g' + (meters == null ? '' : ' · ' + num(meters) + ' m')],[state.patterns.length,'patterns'],[active.length,'active projects'],[state.finished.length,'finished objects']]
      .map(([value,label]) => '<div class="stat"><strong>' + value + '</strong><small>' + label + '</small></div>').join('') + '</div>' +
    section('In progress', active.length ? '<div class="grid">' + active.map(projectCard).join('') + '</div>' : empty('No projects in progress','', '<div class="actions">' + btn('New project','project-edit','','primary') + (demo ? '' : btn('Try the sample workspace','demo')) + '</div>'), link('All projects','projects')) +
    section('Quick tools','<div class="grid">' + tile('＋','Row counter','tools/counter') + tile('↔','Gauge and sizing','tools/size') + tile('≋','Yarn converter','tools/yarn') + tile('＋','Shaping calculator','tools/shape') + tile('↔','Screen ruler','tools/ruler') + '</div>') +
    section('Library','<div class="grid">' + tile('▧','Swatches','swatches') + tile('✓','成品与洗护','finished') + tile('↔','Measurements','measurements') + '</div>') +
    (recent.length ? section('Recent activity','<div class="card">' + recent.map(item => row(item.name,item.label + ' · ' + date(item.at),link('打开',item.href))).join('') + '</div>') : '');
}
function projectCard(project) {
  const current = by(project.sections, project.active) ?? project.sections[0];
  return '<article class="card"><span class="tag">' + (caption(statuses,project.completed ? 'finished' : project.status || 'active')) + '</span><h3>' + esc(project.name) +
    '</h3><p>' + esc(current ? current.name + ' · 已织 ' + current.counter.rows + ' 行' : '还未添加编织阶段') + '</p>' +
    (current?.target ? '<div class="progress" role="progressbar" aria-label="阶段进度" aria-valuenow="' + Math.min(current.counter.rows,current.target) + '" aria-valuemax="' + current.target + '"><span style="width:' + Math.min(100, current.counter.rows / current.target * 100) + '%"></span></div>' : '') +
    '<div class="actions">' + link(project.completed ? '查看' : '继续编织', 'projects/' + project.id, 'primary') + '</div></article>';
}
function lengthOf(lot) {
  const entries = state.ledger.filter(entry => entry.yarn === lot.id);
  return entries.length && entries.every(entry => Number.isFinite(entry.meters)) ? entries.reduce((sum,entry) => sum + entry.meters,0) : undefined;
}
function availableLength(lot) {
  const meters = lengthOf(lot), grams = stock(state,lot.id);
  return meters == null ? undefined : grams > 0 ? meters * available(state,lot.id) / grams : 0;
}
const lotGroupFields = [['brand','Brand'],['color','Color'],['fiber','Fiber'],['weight','Yarn weight'],['location','Storage location']];
function filteredLots() {
  return state.yarn.filter(item => {
    const target = [item.name,item.brand,item.color,item.colorCode,item.fiber,item.weight,item.location].join(' ').toLowerCase();
    const held = reserved(state,item.id);
    return target.includes(filter.trim().toLowerCase()) &&
      (stockFilter === 'archived' ? item.archived : !item.archived) &&
      (stockFilter === 'all' || stockFilter === 'archived' || (stockFilter === 'in' && stock(state,item.id) > 0) ||
      (stockFilter === 'reserved' && held > 0) || (stockFilter === 'unreserved' && !held) || (stockFilter === 'zero' && stock(state,item.id) <= 1e-8)) &&
      lotGroupFields.every(([key]) => !lotFilters[key] || item[key] === lotFilters[key]) &&
      (!lotFilters.superwash || item.superwash === (lotFilters.superwash === 'yes')) &&
      (!lotFilters.grams || available(state,item.id) >= Number(lotFilters.grams)) &&
      (!lotFilters.meters || availableLength(item) >= Number(lotFilters.meters));
  });
}
function stash() {
  return top('Yarn stash',link('Search yarn','yarn-search') + btn('＋ Add yarn','lot-edit','','primary')) + '<div class="filters">' +
    '<input id="search" type="search" placeholder="Search Stash" aria-label="Search Stash" value="' + esc(filter) + '">' +
    '<select id="stock-filter" aria-label="Stash filter">' + [['all','All lots'],['in','In stock'],['reserved','Reserved'],['unreserved','Unreserved'],['zero','Used up'],['archived','Archived']]
      .map(([key,label]) => opt(key,label,stockFilter)).join('') + '</select>' +
    '<select id="lot-group" aria-label="Group">' + [['','No grouping'],...lotGroupFields].map(([key,label]) => opt(key,label,lotGroup)).join('') +
    '</select>' + btn(lotLayout === 'grid' ? 'List' : 'Grid','lot-layout') + btn('Filter','lot-filter') +
    '</div><div id="lot-list">' + lotList(filteredLots()) + '</div>';
}
function lotList(list) {
  if (!list.length) return empty('No matching yarns','');
  const groups = new Map();
  for (const item of list) {
    const key = lotGroup ? item[lotGroup] || 'Unspecified' : '';
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(item);
  }
  return [...groups].map(([name,lots]) => {
    const items = lots.map(lot => {
      const text = num(available(state,lot.id)) + ' g available' +
        (availableLength(lot) != null ? ' · ' + num(availableLength(lot)) + ' m' : '') +
        (reserved(state,lot.id) ? ' · Reserved ' + num(reserved(state,lot.id)) + ' g' : '');
      if (lotLayout === 'list') return row(lot.name,[lot.brand,lot.color,text].filter(Boolean).join(' · '),link('查看','stash/' + lot.id));
      return '<article class="card">' + lotPhoto(lot) +
        (lot.color ? '<span class="tag">' + esc([lot.color,lot.colorCode].filter(Boolean).join(' · ')) + '</span>' : '') +
        '<h3>' + esc(lot.name) + '</h3><p>' + esc([lot.brand,lot.weight,lot.fiber].filter(Boolean).join(' · ')) +
        '</p><p>' + esc(text) + '</p><div class="actions">' + link('View lot','stash/' + lot.id) + '</div></article>';
    }).join('');
    const group = '<div class="' + (lotLayout === 'grid' ? 'grid' : 'card') + '">' + items + '</div>';
    return name ? section(name,group) : group;
  }).join('');
}
function lotFilter() {
  open('Filter Stash','<div class="fields-grid">' + lotGroupFields.map(([key,label]) => {
    const options = [...new Set(state.yarn.map(item => item[key]).filter(Boolean))].sort();
    return select(label,key,[['','全部'],...options.map(item => [item,item])],lotFilters[key]);
  }).join('') + select('超洗','superwash',[['','全部'],['yes','Superwash'],['no','Non-superwash']],lotFilters.superwash) +
    number('Minimum available weight (g)','grams',lotFilters.grams) + number('Minimum available length (m)','meters',lotFilters.meters) +
    '</div>' + btn('Clear filters','lot-filter-clear'),fields => { lotFilters = Object.fromEntries(fields); render(); },'应用');
}
function searchCards(found, online) {
  const groups = online ? groupYarnResults(found) : found.map(item => [{item}]);
  return groups.map(group => {
    const {item: first} = group[0];
    return '<article class="card">' + yarnImage(first.image,first.name) + '<h3>' + esc(first.name) + '</h3>' +
      (first.brand ? '<p>' + esc(first.brand) + '</p>' : '') + group.map(({item,index}) => {
        const specs = [item.weight,item.skein && item.skein + ' g',item.meters && item.meters + ' m'];
        const label = online ? item.provider === 'remote' ? 'Authorized service' : sourceNames[item.kind] ?? item.kind : '';
        return '<p class="muted">' + esc([label,...specs].filter(Boolean).join(' · ')) + '</p><div class="actions">' +
          (item.source ? '<a class="btn" href="' + esc(safeLink(item.source)) + '" target="_blank" rel="noopener noreferrer">' + (item.kind === 'web_search' ? 'Open source page' : item.linkOnly ? 'Official website' : 'Source') + '</a>' : '') +
          (item.webLookup ? btn('Select and fill in','yarn-candidate',String(index),'primary') :
            item.linkOnly ? btn('Enter manually','yarn-link-add',String(index)) :
            btn('Select colorways and add to Stash',online ? 'yarn-candidate' : 'catalog-candidate',online ? String(index) : item.id,'primary')) +
          (online && item.aiAvailable ? btn('AI 辅助读取','yarn-ai',String(index)) : '') + '</div>';
      }).join('') + '</article>';
  }).join('');
}
function safeLink(input) {
  try { return urlValue(input); } catch { return ''; }
}
function yarnSearch() {
  return top('Search yarn',link('Stash','stash') + btn('Add manually','lot-edit')) +
    '<form id="search-yarn-form" class="filters">' + field('Brand, yarn, color code, or URL','query','','type="search" required maxlength="1500"') +
    '<button class="btn primary">Search</button></form>' +
    '<p class="muted panel-heading" data-online-status>' + esc(onlineStatus()) + '</p>' +
    '<div id="yarn-search-results" aria-live="polite"></div>';
}
function searchYarn(target, immediate = false) {
  const query = target.elements.query.value.trim();
  const normalized = query.normalize('NFKC').toLowerCase().split(/\s+/);
  const started = performance.now();
  const local = state.products.filter(product => {
    const text = [product.name,product.brand,product.source,
      ...state.colors.filter(color => color.product === product.id).flatMap(color => [color.name,color.code])]
      .join(' ').normalize('NFKC').toLowerCase();
    return normalized.every(word => text.includes(word));
  });
  clearTimeout(searchDelay);
  searchRun?.abort();
  productRun?.abort();
  const controller = new AbortController();
  searchRun = controller;
  candidates = [];
  const results = document.querySelector('#yarn-search-results');
  results.innerHTML = query ? section('Local yarns',local.length ? '<div class="grid">' + searchCards(local,false) + '</div>' : '<p>No matching yarns</p>') : '';
  if (!query) return;
  performance.measure('stitch-yarn-local-results',{start:started,end:performance.now()});
  const url = /^https?:\/\//i.test(query);
  const primary = gatewayStatus?.ravelry && !url;
  if (!immediate && (!primary || query.length < 3)) return;
  if (!primary && !prefs().endpoint && !localSearchReady()) return;
  const load = () => loadYarnResults(query,results,controller,primary,started);
  if (immediate) void load();
  else searchDelay = setTimeout(load,350);
}

async function loadYarnResults(query,results,controller,primary,started) {
  if (!results.isConnected || controller.signal.aborted) return;
  const status = document.createElement('p');
  status.setAttribute('role','status');
  status.textContent = 'Searching for yarn…';
  results.append(status);
  const timer = setTimeout(() => controller.abort(),primary ? 18000 : 32000);
  try {
    const endpoint = prefs().endpoint;
    const searches = [];
    if (localSearchReady()) searches.push(localYarn.search(query,controller.signal,primary)
      .then(response => ({...response,results:response.results.map(item => ({...item,provider:'local'}))})));
    if (endpoint && !primary) searches.push(new HTTPSYarnProvider(endpoint).search(query,controller.signal)
      .then(items => ({results:items.map(item => ({...item,provider:'remote',endpoint})),warnings:[]})));
    const responses = await Promise.allSettled(searches);
    if (!results.isConnected || searchRun !== controller) return;
    const found = responses.flatMap(response => response.status === 'fulfilled' ? response.value.results : []);
    const warnings = responses.flatMap(response => response.status === 'fulfilled' ? response.value.warnings :
      [controller.signal.aborted ? 'Some search requests timed out. Try again.' : response.reason.message]);
    candidates = found;
    for (const warning of new Set(warnings)) results.insertAdjacentHTML('beforeend','<p role="status">' + esc(warning) + '</p>');
    results.insertAdjacentHTML('beforeend',section('Online results',found.length ?
      '<div class="grid">' + searchCards(found,true) + '</div>' : '<p>No matching yarns</p>'));
    performance.measure('stitch-yarn-input-to-results',{start:started,end:performance.now()});
  } catch (failure) {
    if (results.isConnected && searchRun === controller) {
      results.insertAdjacentHTML('beforeend',section('Online search','<p role="alert">' +
        esc(controller.signal.aborted ? 'The request timed out. Try again.' : failure.message) + '</p>'));
    }
  } finally { clearTimeout(timer); status.remove(); }
}
async function useCandidate(key, ai = false) {
  const current = candidates[Number(key)];
  if (!current) return;
  let details = current;
  const search = searchRun;
  const started = performance.now();
  productRun?.abort();
  const controller = new AbortController();
  productRun = controller;
  const timer = setTimeout(() => controller.abort(),current.webLookup ? 32000 : 23000);
  try {
    details = current.provider === 'remote' ? await new HTTPSYarnProvider(current.endpoint).fetchProduct(current.id,controller.signal) :
      await localYarn.fetchProduct(current.id,controller.signal,ai);
  } catch (failure) {
    if (searchRun !== search || productRun !== controller || route()[0] !== 'yarn-search') return;
    if (current.discovery) {
      notify(failure.message);
      lotEdit(null,{name:current.webLookup ? current.name : '',source:current.source});
      return;
    }
    notify('Product details are temporarily unavailable. Review the search result before saving.');
  } finally { clearTimeout(timer); }
  if (searchRun !== search || productRun !== controller || route()[0] !== 'yarn-search') return;
  if (details.warning) notify(details.warning);
  lotEdit(null,{...details,retrievedAt:details.retrievedAt ?? today()});
  performance.measure('stitch-yarn-selection-to-picker',{start:started,end:performance.now()});
}
function confirmYarnAI(key) {
  open('AI 辅助读取','<p>只会发送该授权产品网页的公开文本给 OpenAI。可能产生 API 费用。</p>',
    () => () => useCandidate(key,true),'读取产品资料');
}

function lotDetail(lot) {
  if (!lot) return missing('stash');
  const entries = state.ledger.filter(entry => entry.yarn === lot.id).slice().reverse();
  const grams = stock(state,lot.id);
  const provenance = by(state.colors,lot.colorway)?.imageProvenance;
  const imageSource = !lot.photo && imageLink(provenance?.source);
  return top(lot.name, btn('Edit','lot-edit',lot.id) + link('Stash','stash')) +
    '<div class="card">' + lotPhoto(lot) +
    '<p>' + esc([lot.brand,lot.color,lot.colorCode,lot.fiber,lot.batch && 'Dye lot ' + lot.batch,lot.location].filter(Boolean).join(' · ')) + '</p>' +
    catalogSpecifications(lot) +
    '<h3>' + num(grams) + ' g in stock</h3><p>' + num(available(state,lot.id)) + ' g available · ' + num(reserved(state,lot.id)) + ' g reserved' +
    (lengthOf(lot) != null ? ' · ' + num(lengthOf(lot)) + ' m' : lot.meters && lot.skein ? ' · 约 ' + num(grams / lot.skein * lot.meters) + ' m' : '') + '</p>' +
    (lot.notes ? '<p class="notes">' + esc(lot.notes) + '</p>' : '') +
    '<div class="actions">' + (lot.archived ? btn('Unarchive','lot-archive',lot.id) : btn('Record stock change','lot-post',lot.id,'primary') +
    btn('归档','lot-archive',lot.id,'',grams > 1e-8)) + btn('Delete lot','lot-delete',lot.id,'danger') +
    (safeLink(lot.source) ? '<a class="btn" href="' + esc(safeLink(lot.source)) + '" target="_blank" rel="noopener noreferrer">Product source</a>' : '') +
    (imageSource ? '<a class="btn" href="' + esc(imageSource) + '" target="_blank" rel="noopener noreferrer">Colorway photo source</a>' : '') + '</div></div>' +
    section('Stock history','<div class="card">' + entries.map(entry => row(entry.kind, [date(entry.at),by(state.projects,entry.project)?.name,entry.meters == null ? '' : num(entry.meters) + ' m'].filter(Boolean).join(' · '), '<strong>' + (entry.delta > 0 ? '+' : '') + num(entry.delta) + ' g</strong>')).join('') + '</div>');
}
function patterns() {
  return top('图样库',btn('＋ 导入图样','pattern-edit','','primary')) +
    (state.patterns.length ? '<div class="grid">' + state.patterns.map(pattern => '<article class="card"><span class="tag">' +
      (pattern.pdf ? '本地 PDF' : '图样资料') + '</span><h3>' + esc(pattern.name) + '</h3><p>' + esc(pattern.author) +
      '</p><div class="actions">' + link('打开图样','patterns/' + pattern.id) + '</div></article>').join('') + '</div>' :
    empty('图样库还是空的','导入自己的 PDF，也可以保存Patterns网址或备注。',btn('导入图样','pattern-edit')));
}
function patternDetail(pattern, projectID) {
  if (!pattern) return missing('patterns');
  const project = by(state.projects,projectID);
  const page = project ? project.page || 1 : pattern.page || 1;
  const key = pattern.id + (project ? '/' + project.id : '');
  return top(pattern.name,btn('编辑','pattern-edit',pattern.id) + (project ? link('返回项目','projects/' + project.id) : link('Patterns','patterns'))) +
    '<div class="card"><p>' + esc(pattern.author) + '</p>' + photoMarkup(pattern) + '<p class="notes">' + esc(pattern.notes) + '</p><div class="actions">' +
    (pattern.url ? '<a class="btn" href="' + esc(pattern.url) + '" target="_blank" rel="noopener noreferrer">访问原始页面</a>' : '') +
    (pattern.pdf ? btn('在新标签页打开 PDF','pdf',key,'primary') + btn('记住页码 · ' + page,'pdf-page',key) : '') + '</div></div>' +
    (pattern.pdf ? section('PDF 阅读','<iframe class="pdf" id="pdf-frame" title="Patterns PDF"></iframe><p class="muted">若浏览器内嵌预览只显示第一页，可在新标签页打开。页码需手动保存。</p>') : '');
}
function projects() {
  return top('编织项目',btn('＋ New project','project-edit','','primary')) +
    (state.projects.length ? '<div class="grid">' + state.projects.map(projectCard).join('') + '</div>' : empty('还没有编织项目','添加计划、阶段和Row counter。',btn('New project','project-edit')));
}
function projectDetail(project) {
  if (!project) return missing('projects');
  const current = by(project.sections,project.active) ?? project.sections[0];
  const pattern = by(state.patterns,project.pattern);
  const sample = by(state.swatches,project.swatch);
  const profile = by(state.profiles,project.profile);
  const key = project.id + '/' + (current?.id || '');
  const materials = project.yarn.map(yarn => {
    const lot = by(state.yarn,yarn);
    const held = state.reservations.find(entry => entry.yarn === yarn && entry.project === project.id)?.grams ?? 0;
    return row(lot.name, '已用 ' + num(netUsed(state,project.id,yarn)) + ' g · Reserved ' + num(held) + ' g',
      !editable(project) ? '' : btn('记录用线','project-stock',project.id + '/' + yarn));
  }).join('');
  return top(project.name,link('Projects','projects') + (!project.completed ? btn('编辑','project-edit',project.id) : '')) +
    '<div class="grid two"><div class="card"><span class="tag">' + (caption(statuses,project.completed ? 'finished' : project.status || 'active')) + '</span><h3>项目资料</h3>' +
    '<p class="notes">' + esc(project.notes) + '</p>' + (sample ? '<p>样片 · ' + esc(sample.name) + '</p>' : '') +
    (profile ? '<p>尺寸档案 · <a href="#measurements/' + profile.id + '">' + esc(profile.name) + '</a></p>' : '') + photoMarkup(project) + '<div class="actions">' +
    (pattern ? link('阅读图样','patterns/' + pattern.id + '/' + project.id) : '') +
    (editable(project) ? link('计算尺码','tools/size/' + project.id) : '') + '</div>' + (project.sizing ? resultMarkup(project.sizing) : '') + '</div>' +
    (current ? countPanel(current.counter,key,current.name,!editable(project)) : empty('还没有编织阶段','为项目添加一个阶段，单独保存行数。', !editable(project) ? '' : btn('添加阶段','section-edit',project.id))) +
    '</div>' + section('编织阶段','<div class="card">' + (project.sections.length ? project.sections.map(item =>
    row(item.name,(item.done ? '已完成 · ' : '') + '已织 ' + item.counter.rows + (item.target ? ' / ' + item.target : '') + ' 行',
      btn(item.id === current?.id ? '当前阶段' : '切换','section-select',project.id + '/' + item.id,'',item.id === current?.id) +
      (!editable(project) ? '' : btn('编辑','section-edit',project.id + '/' + item.id)))).join('') : '<p>暂无阶段</p>') + '</div>',
      !editable(project) ? '' : btn('＋ 添加阶段','section-edit',project.id)) +
    section('项目用线','<div class="card">' + (materials || '<p>还未分配毛线。</p>') + '</div>',!editable(project) ? '' : btn('分配与预留','project-stock',project.id)) +
    section('成品',project.completed ? link('查看成品与洗护','finished/' + (state.finished.find(item => item.project === project.id)?.id || '')) : editable(project) ? btn('完成项目','finish',project.id,'primary') : '<p class="muted">可通过编辑恢复项目。</p>');
}
function countPanel(value, key, title = 'Row counter', readOnly = false) {
  return '<section class="counter"><p class="eyebrow">' + esc(title) + '</p><p class="big">' + value.rows +
    '</p><p>已完成行数 · 下一行 ' + (value.rows+1) + '</p><p class="muted">花样第 ' + (value.rows % value.repeat + 1) + ' / ' + value.repeat + ' 行 · 已完成 ' +
    Math.floor(value.rows / value.repeat) + ' 次重复</p>' + (readOnly ? '' :
    btn('＋ 下一行','counter-plus',key,'primary',value.rows >= 1000000) + '<div class="actions">' +
    btn('−1 行','counter-minus',key,'',value.rows === 0) + btn('撤销','counter-undo',key,'',!value.past.length) + btn('重做','counter-redo',key,'',!value.future.length) + '</div>' +
    '<div class="actions" style="margin-top:8px">' + btn('设置行数和重复','counter-config',key) + btn('重置','counter-reset',key,'danger',value.rows === 0) + '</div>') + '</section>';
}
function swatches() {
  return top('Swatches',btn('＋ 添加样片','swatch-edit','','primary')) +
    (state.swatches.length ? '<div class="grid">' + state.swatches.map(item => {
      const current = gauge(item.after ?? item.before);
      const span = unit() === 'in' ? 10.16 : 10;
      const label = unit() === 'in' ? '4 in' : '10 cm';
      const before = gauge(item.before);
      return '<article class="card">' + photoMarkup(item) + '<span class="tag">' + (item.after ? '定型后' : '定型前') + '</span><h3>' + esc(item.name) +
        '</h3><p>' + num(current.stitches * span) + ' sts × ' + num(current.rows * span) + ' 行 / ' + label + '</p>' +
        (item.after ? '<p>定型前 · ' + num(before.stitches * span) + ' sts × ' + num(before.rows * span) + ' 行 / ' + label +
          '</p><p>尺寸变化 · 宽 ' + num((item.after.width/item.before.width-1)*100) + '% · 长 ' +
          num((item.after.height/item.before.height-1)*100) + '%</p>' : '') + '<p>' +
        esc([by(state.yarn,item.yarn)?.name,item.stitch,item.needle && item.needle + ' mm',item.worked === 'round' ? '圈织' : '平织',item.strands && item.strands + ' 股'].filter(Boolean).join(' · ')) +
        '</p><div class="actions">' + btn('编辑','swatch-edit',item.id) + link('用于尺码','tools/size//'+item.id) + '</div></article>';
    }).join('') + '</div>' : empty('还没有样片','输入实际测量的针数、行数及样片尺寸。',btn('添加样片','swatch-edit')));
}
function resultMarkup(result) {
  return '<div class="section"><h3>' + num(result.stitches) + ' sts × ' + num(result.rows) + ' 行</h3><p>预计 ' + esc(result.basis) + ' ' +
    num(fromCM(result.width)) + ' × ' + num(fromCM(result.height)) + ' ' + unit() + '</p><p>与目标差值 ' +
    num(fromCM(result.width-result.targetWidth)) + ' × ' + num(fromCM(result.height-result.targetHeight)) + ' ' + unit() + '</p>' +
    (result.unadjusted ? '<p>不调整预计 ' + num(fromCM(result.unadjusted.width)) + ' × ' + num(fromCM(result.unadjusted.height)) + ' ' + unit() + '</p>' : '') +
    (result.alternates?.length ? '<p>Other stitch counts · ' + result.alternates.map(entry =>
      num(entry.stitches) + ' sts（' + num(fromCM(entry.width)) + ' ' + unit() + '）').join(' / ') + '</p>' : '') + '</div>';
}
function tools(key) {
  const [, , projectID, swatchID] = route();
  if (key === 'shape') return shapingTool();
  if (key === 'ruler') return rulerTool();
  if (key === 'counter') return top('Row counter',link('Tools','tools')) + countPanel(state.counter,'');
  if (key === 'size') {
    const project = by(state.projects,projectID);
    const values = sizingDraft ?? {swatch:swatchID || project?.swatch || '',profile:project?.profile || '',category:project?.category || '',basis:'全周长',multiple:1,fixed:0,rowMultiple:1,ease:0};
    const basis = ['全周长','Dry flat宽度','独立片宽','单袖周长'].map(label => [label,label]);
    const gaugeSpan = unit() === 'in' ? '4 in' : '10 cm';
    const u = unit();
    return top('Gauge and sizing',link('Tools','tools')) +
      '<div class="grid two"><form class="card" id="size-form"><h3 class="panel-heading">尺寸输入</h3>' +
      select('计算方式','mode',[['target','按目标尺寸'],['body','身体尺寸加松量'],['adjust','按原图样 Gauge 调整']],values.mode) +
      select('样片','swatch',[['','手动输入 Gauge'],...state.swatches.map(item => [item.id,item.name])],values.swatch) +
      select('样片条件','blocking',[['after','优先定型后'],['before','仅定型前']],values.blocking) +
      '<div class="fields-grid">' + number('实际针数 / ' + gaugeSpan,'stitches',values.stitches) + number('实际行数 / ' + gaugeSpan,'rows',values.rows) + '</div>' +
      select('宽度基准','basis',basis,values.basis) +
      select('类别','category',[['','未指定'],...categories.map(item => [item,item])],values.category) +
      '<div id="target-input" class="fields-grid">' + number('目标宽度 (' + u + ')','width',values.width) + '</div>' +
      '<div id="body-input">' + select('尺寸档案','profile',[['','手动输入'],...state.profiles.map(item => [item.id,item.name])],values.profile) +
      select('测量部位','measure',measuring,values.measure || 'bust') + '<div class="fields-grid">' +
      number('身体尺寸 (' + u + ')','body',values.body) + number('松量 (' + u + ')','ease',values.ease ?? 0,'step="any"') + '</div></div>' +
      '<div id="height-input">' + number('目标长度 (' + u + ')','height',values.height) + '</div>' +
      '<figure class="geometry" data-basis="round"><span aria-hidden="true"></span><figcaption id="geometry-hint" class="muted"></figcaption></figure>' +
      '<div id="original-input" class="fields-grid">' + number('原图样针数 / ' + gaugeSpan,'originalGauge',values.originalGauge) +
      number('原图样行数 / ' + gaugeSpan,'originalRowGauge',values.originalRowGauge) + number('原图样针数','originalStitches',values.originalStitches) +
      number('原图样行数','originalRows',values.originalRows) + '</div>' +
      '<div class="fields-grid">' + number('针数倍数','multiple',values.multiple,'min="1" step="1" required') +
      number('固定针数','fixed',values.fixed,'min="0" step="1" required') +
      number('行数倍数','rowMultiple',values.rowMultiple,'min="1" step="1" required') + '</div>' +
      '<button type="submit" class="btn primary">计算</button></form><section class="card" id="size-result" aria-live="polite">' +
      (sizingResult ? resultMarkup(sizingResult) + (!editable(project) ? '' : btn('保存到项目','size-save',project.id,'primary')) :
      '<h3>计算结果</h3><p>输入目标尺寸及 Gauge，适用于宽度和长度明确的编织区域。</p>') + '</section></div>';
  }
  if (key === 'yarn') return top('Yarn converter',link('Tools','tools')) +
    '<div class="grid two"><form class="card" id="yarn-form"><h3>毛线规格</h3>' +
    number('Weight per skein','grams','', 'min="0.01" step="any" required') + number('Length per skein','meters','', 'min="0.01" step="any" required') +
    select('输入重量单位','weightUnit',[['g','克'],['oz','盎司']]) +
    select('输入长度单位','lengthUnit',[['m','米'],['yd','码']]) +
    select('换算方向','direction',[['length','长度 → 用量'],['weight','重量 → 长度']]) +
    number('单股路径长度或总重量','quantity','', 'min="0.01" step="any" required') +
    number('相同毛线股数','strands',1,'min="1" max="100" step="1" required') +
    '<button class="btn primary">计算</button></form><section class="card" id="yarn-result" aria-live="polite"><h3>估算结果</h3></section></div>' +
    section('Held-together yarn and Stash',mixedYarnForm()) + section('按样片重量估算',swatchYarnForm());
  return top('编织工具') + '<div class="grid">' + tile('＋','独立Row counter','tools/counter') + tile('↔','Gauge and sizing','tools/size') +
    tile('≋','Yarn converter','tools/yarn') + tile('＋','Shaping calculator','tools/shape') + tile('↔','Screen ruler','tools/ruler') + tile('▧','Swatches','swatches') + '</div>';
}
function mixedYarnForm() {
  const lots = state.yarn.filter(lot => !lot.archived && lot.meters && lot.skein);
  if (!lots.length) return empty('No yarn has both weight and length per skein.','',link('Stash','stash'));
  const options = [['','请选择'],...lots.map(lot => [lot.id,lot.name + (lot.color ? ' · ' + lot.color : '')])];
  return '<div class="grid two"><form class="card" id="mixed-yarn-form">' +
    number('单股路径长度 (m)','path','','min=".01" step="any" required') +
    '<div class="fields-grid">' + [1,2,3].map(index =>
      select('第 ' + index + ' 种毛线','lot'+index,options) +
      number('对应股数','ply'+index,1,'min="1" max="100" step="1" required')).join('') +
    '</div><button class="btn primary">估算</button></form><div class="card" id="mixed-result" aria-live="polite"><h3>按批次用量</h3></div></div>';
}
function mixedYarnResult(fields) {
  const panel = document.querySelector('#mixed-result');
  const grouped = new Map();
  for (const index of [1,2,3]) {
    const key = value(fields,'lot'+index);
    if (key) grouped.set(key,(grouped.get(key) ?? 0) + numeric(fields,'ply'+index));
  }
  panel.innerHTML = '<h3>按批次用量</h3>' + ([...grouped].map(([key,strands]) => {
    const lot = by(state.yarn,key);
    const meters = numeric(fields,'path') * strands;
    const grams = meters / lot.meters * lot.skein;
    const free = available(state,lot.id);
    const shortage = Math.max(0,grams-free);
    return row(lot.name,'需 ' + num(grams) + ' g / ' + num(meters) + ' m · available ' + num(free) + ' g · 已预留 ' +
      num(reserved(state,key)) + ' g',shortage ? '需另购 ' + num(Math.ceil(shortage/lot.skein)) + ' 团' : 'Enough in Stash');
  }).join('') || '<p>请选择毛线。</p>');
}
function swatchYarnForm() {
  const known = state.swatches.filter(item => item.dryWeight > 0);
  if (!known.length) return empty('暂无记录干重的样片','',link('Swatches','swatches'));
  return '<div class="grid two"><form class="card" id="swatch-yarn-form">' +
    select('样片','swatch',known.map(item => [item.id,item.name])) +
    number('同针法织物面积 (cm²)','area','','min=".01" step="any" required') +
    number('余量 (%)','extra',10,'min="0" max="1000" step="any" required') +
    '<button class="btn primary">估算</button></form><div class="card" id="swatch-yarn-result" aria-live="polite"><h3>估算重量</h3></div></div>';
}
function swatchYarnResult(fields) {
  const sample = by(state.swatches,value(fields,'swatch'));
  const reading = sample.after ?? sample.before;
  const estimate = sample.dryWeight / (reading.width*reading.height) * numeric(fields,'area') * (1+numeric(fields,'extra')/100);
  document.querySelector('#swatch-yarn-result').innerHTML = '<h3>估算重量</h3><p>约 ' + num(estimate) + ' g</p>';
}
function finished(key) {
  const item = by(state.finished,key);
  if (item) {
    const {care} = item;
    return top(item.name,link('所有成品','finished')) + photoMarkup(item) + (item.pattern ? '<p class="muted">' + esc(item.pattern) + '</p>' : '') + '<div class="grid two"><section class="card"><h3>实际用线</h3>' +
      (item.materials.map(material => row([material.name,material.color].filter(Boolean).join(' · '),material.fiber || '',num(material.grams) + ' g')).join('') || '<p>无用线记录</p>') +
      '</section><section class="card"><h3>洗护快照</h3><p>' + esc(care.wash.join(' / ')) + '</p>' +
      (care.temp != null ? '<p>已知最低洗涤温度上限 · ' + num(care.temp) + ' °C</p>' : '') +
      (care.noTumble ? '<p>不可Tumble drying</p>' : '') +
      (care.cycle ? '<p>机洗程序 · ' + esc(caption([['gentle','Gentle'],['wool','Wool'],['normal','Normal']],care.cycle)) + '</p>' : '') + (care.drying ? '<p>' + esc(caption([['flat','Dry flatDrying'],['line','Line dryDrying'],['shade','Dry in shade']],care.drying)) + '</p>' : care.flat ? '<p>Dry flatDrying</p>' : '') +
      [['bleach','Bleach'],['iron','Ironing'],['steam','Steam'],['dryClean','Dry cleaning']].map(([key,label]) =>
        care[key] === false ? '<p>禁止' + label + '</p>' : care[key] === true ? '<p>允许' + label + '</p>' : '').join('') +
      (care.maxIron != null && care.iron !== false ? '<p>已知最低Ironing温度上限 · ' + num(care.maxIron) + ' °C</p>' : '') +
      (item.sizing ? resultMarkup(item.sizing) : '') +
      care.warnings.map(warning => '<p>' + esc(warning) + '</p>').join('') +
      care.sources.map(source => '<p class="muted">来源 · ' + esc(source) + '</p>').join('') +
      item.materials.filter(material => material.care?.notes || material.care?.detergent || material.care?.blocking).map(material =>
        row(material.name,[material.care.detergent,material.care.blocking,material.care.notes].filter(Boolean).join(' · '))).join('') +
      '</section></div>';
  }
  return top('成品与洗护') + (state.finished.length ? '<div class="card">' + state.finished.map(value =>
    row(value.name,date(value.at),link('查看成品','finished/' + value.id))).join('') + '</div>' :
    empty('还没有成品','在项目中记录实际用线并完成项目后，成品将出现在这里。',link('查看项目','projects')));
}
function profiles(key) {
  const profile = by(state.profiles,key);
  if (!key) return top('Measurements',btn('＋ 新建档案','profile-edit','','primary')) +
    (state.profiles.length ? '<div class="card">' + state.profiles.map(item =>
      row(item.name,item.history.length + ' 条测量记录',link('打开','measurements/' + item.id))).join('') + '</div>' :
      empty('还没有尺寸档案','',btn('新建档案','profile-edit')));
  if (!profile) return missing('measurements');
  const latest = measuring.flatMap(([code,label]) => {
    const entry = measurement(profile,code);
    return entry ? [row(label,num(fromCM(entry.cm)) + ' ' + unit(),esc(entry.date))] : [];
  });
  const history = profile.history.slice().reverse().sort((first,second) => second.date.localeCompare(first.date));
  return top(profile.name,link('尺寸档案','measurements') + btn('编辑档案','profile-edit',key) + btn('＋ 记录尺寸','measure-add',key,'primary')) +
    '<div class="grid two"><section class="card"><h3>最新身体尺寸</h3>' + (latest.join('') || '<p>暂无记录</p>') +
    '</section><section class="card"><h3>测量历史</h3>' + (history.map(entry =>
      row(caption(measuring,entry.key) || entry.key,[entry.date,entry.notes].filter(Boolean).join(' · '),num(fromCM(entry.cm)) + ' ' + unit())).join('') || '<p>暂无记录</p>') +
    '</section></div>';
}
function profileEdit(key) {
  const profile = by(state.profiles,key);
  open(profile ? '编辑尺寸档案' : '新建尺寸档案',field('档案名称','name',profile?.name,'required maxlength="120"'),async fields => {
    const name = value(fields,'name');
    check(name,'请输入档案名称。');
    const recordID = profile?.id || id();
    await change(next => {
      if (profile) by(next.profiles,key).name = name;
      else next.profiles.push({id:recordID,name,history:[]});
    });
    location.hash = 'measurements/' + recordID;
  });
}
function measurementEdit(profileID) {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  open('记录身体尺寸',select('测量部位','key',measuring,'bust') +
    number('身体尺寸 (' + unit() + ')','amount','','min=".01" step="any" required') +
    field('测量日期','date',localDate,'type="date" required') + notes(),
    fields => change(next => {
      const cm = toCM(numeric(fields,'amount'));
      check(Number.isFinite(cm) && cm > 0 && measuring.some(([code]) => code === value(fields,'key')), '请输入有效的测量值。');
      by(next.profiles,profileID).history.push({id:id(),key:value(fields,'key'),cm,date:value(fields,'date'),notes:value(fields,'notes')});
    }));
}
function shapingTool() {
  return top('Shaping calculator',link('Tools','tools')) + '<div class="grid two"><form class="card" id="shape-form">' +
    '<div class="fields-grid">' +
    number('起始针数','start','','min="1" max="10000" step="1" required') +
    number('目标针数','end','','min="1" max="10000" step="1" required') +
    number('Available rows','rows','','min="1" max="10000" step="1" required') +
    number('每次加减针数','delta',2,'min="1" max="10000" step="1" required') +
    number('花样倍数','multiple',1,'min="1" max="10000" step="1" required') +
    number('固定针数','fixed',0,'min="0" max="10000" step="1" required') + '</div>' +
    select('允许行','side',[['all','所有行'],['rs','只在正面行（奇数）'],['ws','只在反面行（偶数）']]) +
    field('限定行号（如 2, 4, 6–10）','allowed') +
    select('两侧对称','symmetric',[['no','不限'],['yes','对称']]) + '<button class="btn primary">计算</button></form>' +
    '<section class="card" id="shape-result" aria-live="polite"><h3>加减针安排</h3></section></div>';
}
function shapeResult(fields) {
  const panel = document.querySelector('#shape-result');
  try {
    const rows = numeric(fields,'rows');
    const allowedText = value(fields,'allowed');
    let allowed;
    if (allowedText) {
      allowed = new Set();
      for (const input of allowedText.split(/[,， ]+/).filter(Boolean)) {
        const match = /^(\d+)(?:[-–](\d+))?$/.exec(input);
        check(match,'请用逗号分隔行号或范围。');
        const low = Number(match[1]), high = Number(match[2] ?? match[1]);
        check(low > 0 && low <= high && high <= rows,'限定行号必须在可用范围内。');
        for (let row = low; row <= high; row++) allowed.add(row);
      }
    }
    const result = shaping({start:numeric(fields,'start'),end:numeric(fields,'end'),rows,change:numeric(fields,'delta'),
      side:value(fields,'side'),allowed,symmetric:value(fields,'symmetric') === 'yes',
      multiple:numeric(fields,'multiple'),fixed:numeric(fields,'fixed')});
    panel.innerHTML = '<h3>加减针安排</h3><p>' + num(result.length) + ' 次塑形 · ' + num(rows-result.length) + ' 行平织</p>' +
      '<ol class="result-list">' + result.map(event => '<li>' + row('第 ' + event.row + ' 行',event.delta > 0 ? '加 ' + event.delta + ' sts' :
      '减 ' + Math.abs(event.delta) + ' sts',num(event.total) + ' sts') + '</li>').join('') + '</ol>';
  } catch (failure) { panel.textContent = failure.message; }
}
function rulerTool() {
  const stored = prefs().ruler;
  const calibrated = stored?.scale === devicePixelRatio && stored?.width === screen.width;
  return top('Screen ruler',link('Tools','tools')) +
    '<div class="grid two"><form class="card" id="ruler-form"><h3>校准</h3>' +
    '<p class="panel-heading">把标准银行卡的长边贴在屏幕上，将对照线调到 85.60 mm。浏览器缩放后请重新校准。</p>' +
    '<div class="ruler-reference" id="ruler-reference" aria-hidden="true"></div>' +
    '<label>对照线长度<input name="reference" type="range" min="100" max="340" step="1" value="' + esc(calibrated ? Math.round(stored.points*8.56) : 260) + '"></label>' +
    '<button class="btn primary">保存校准</button></form><section class="card"><h3>' + (calibrated ? '已校准' : '未校准') + '</h3>' +
    (calibrated ? select('方向','axis',[['h','横向'],['v','纵向']],prefs().axis) +
      select('刻度','rulerUnit',[['cm','厘米'],['in','英寸']],prefs().rulerUnit || unit()) +
      '<canvas id="ruler-canvas" aria-label="Screen ruler"></canvas>' : '') + '</section></div>';
}
function renderRuler() {
  const reference = document.querySelector('#ruler-reference');
  if (reference) reference.style.width = document.querySelector('#ruler-form').elements.reference.value + 'px';
  const canvas = document.querySelector('#ruler-canvas');
  if (!canvas) return;
  const parent = canvas.parentElement;
  const vertical = parent.querySelector('[name=axis]').value === 'v';
  const inches = parent.querySelector('[name=rulerUnit]').value === 'in';
  canvas.style.height = vertical ? '280px' : '58px';
  const {width,height} = canvas.getBoundingClientRect();
  const scale = devicePixelRatio;
  canvas.width = Math.round(width*scale); canvas.height = Math.round(height*scale);
  const context = canvas.getContext('2d');
  context.scale(scale,scale);
  context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
  context.fillStyle = context.strokeStyle;
  context.font = '12px system-ui';
  const major = inches ? 8 : 10;
  const step = prefs().ruler.points * (inches ? 2.54 : 1) / major;
  const span = vertical ? height : width;
  for (let index = 0; 8+index*step < span-8; index++) {
    const position = 8 + index*step;
    const tick = index%major === 0 ? 25 : index%(major/2) === 0 ? 17 : 9;
    context.beginPath();
    if (vertical) { context.moveTo(0,position); context.lineTo(tick,position); }
    else { context.moveTo(position,0); context.lineTo(position,tick); }
    context.stroke();
    if (index%major === 0) context.fillText(index/major,vertical ? 31 : position-3,vertical ? position+4 : 42);
  }
}
function rulerSave(data) {
  const reference = numeric(data,'reference');
  const line = document.querySelector('#ruler-reference');
  check(Math.abs(line.getBoundingClientRect().width-reference) < 1,'屏幕空间不足，请横放设备后校准。');
  return change(next => {
    next.preferences.ruler = {points:reference/8.56,scale:devicePixelRatio,width:screen.width};
  });
}
function settings() {
  return top('设置与备份') + '<div class="grid two"><section class="card"><h3>本机数据</h3><p>资料保存在当前浏览器。请定期导出备份，换设备时可导入网页版 JSON。</p><div class="actions">' +
    btn('导出备份','export','','primary') + btn('从备份恢复','import') +
    '</div></section><section class="card"><h3>示例工作区</h3><p>在独立工作区试用毛线预留、项目和计数。</p><div class="actions">' +
    btn(demo ? '回到个人工作区' : '打开示例','demo') + '</div></section>' +
    '<section class="card"><h3>显示与单位</h3><div class="actions">' + btn('设置单位','unit-edit') +
    '</div></section><section class="card"><h3>在线毛线搜索</h3><p data-online-status>' + esc(onlineStatus()) +
    '</p><div class="actions">' + btn('配置 HTTPS 服务','search-config') + '</div></section></div>';
}
function missing(destination) { return top('Record unavailable') + empty('Record not found','可能已经切换到另一工作区。',link('返回',destination)); }

const value = (fields, key) => String(fields.get(key) ?? '').trim();
const numeric = (fields, key) => value(fields,key) === '' ? undefined : Number(value(fields,key));
const variantLabel = color => [color.name,color.code].filter(Boolean).join(' · ');
function purchaseFields(key) {
  return '<div data-purchase><div class="fields-grid">' +
    select('Purchase unit','purchase-unit-' + key,[['skeins','Skeins'],['grams','Actual weight (g)']],'skeins') +
    '<div>' + number('Purchase quantity','amount-' + key,1,'min="1" step="1" required') +
    '<div class="actions" data-purchase-stepper><button type="button" class="btn" data-purchase-step="-1" aria-label="Decrease skeins">−</button>' +
    '<button type="button" class="btn" data-purchase-step="1" aria-label="Increase skeins">+</button></div></div>' +
    '</div><output class="muted" data-purchase-preview></output></div>';
}
function readPurchase(fields,key) {
  return purchaseAmounts(value(fields,'purchase-unit-' + key),numeric(fields,'amount-' + key),numeric(fields,'skein'),numeric(fields,'meters'));
}
function updatePurchases() {
  const fields = new FormData(form);
  for (const row of form.querySelectorAll('[data-purchase]')) {
    const amount = row.querySelector('input');
    const key = amount.name.slice('amount-'.length);
    const actual = value(fields,'purchase-unit-' + key) === 'grams';
    amount.min = actual ? '.01' : '1';
    amount.step = actual ? 'any' : '1';
    amount.inputMode = actual ? 'decimal' : 'numeric';
    row.querySelector('[data-purchase-stepper]').hidden = actual;
    const preview = row.querySelector('[data-purchase-preview]');
    try {
      const {grams,meters} = readPurchase(fields,key);
      preview.textContent = [num(grams) + ' g',Number.isFinite(meters) ? num(meters) + ' m' : 'Length unknown'].join(' · ');
    } catch (failure) { preview.textContent = failure.message; }
  }
}
function catalogSpecifications(input) {
  const range = (minimum,maximum) => minimum && maximum && minimum !== maximum ? minimum + '–' + maximum :
    minimum && maximum ? String(minimum) : minimum ? 'Minimum ' + minimum : maximum ? 'Maximum ' + maximum : '';
  const gauge = range(input?.gauge?.min,input?.gauge?.max);
  const needle = range(input?.tools?.needleMin,input?.tools?.needleMax);
  const hook = range(input?.tools?.hookMin,input?.tools?.hookMax);
  const specs = [input?.yardage && input.yardage + ' yd',gauge && 'Gauge ' + gauge +
    (input.gauge.divisor ? ' sts / ' + input.gauge.divisor + ' in' : ' sts'),
    needle && 'Needles ' + needle + ' mm',hook && 'Hook ' + hook + ' mm'].filter(Boolean);
  return specs.length ? '<p class="muted">' + esc(specs.join(' · ')) + '</p>' : '';
}

function lotEdit(lot, seed) {
  const input = lot ?? seed;
  const care = input?.care ?? {};
  const product = by(state.products,input?.product);
  const variants = input?.colorways ?? [];
  const multi = !lot && (input?.kind === 'ravelry' || variants.length > 0);
  let picker;
  const initialFiber = input?.fibers?.length ? input.fibers : input?.fiber ? [{name:input.fiber}] : [];
  const fibers = initialFiber.length ? initialFiber : [{}];
  open(lot ? 'Edit yarn' : 'Add yarn',
    (lot ? '<p class="muted panel-heading">Product specifications and care apply to all lots of this yarn.</p>' : '') +
    (!lot && !seed && state.products.length ? select('Reuse a yarn','existingProduct',[['','New yarn'],...state.products.map(item => [item.id,[item.brand,item.name].filter(Boolean).join(' · ')])]) : '') +
    field('Yarn name','name',input?.name,'required maxlength="120"') + '<div class="fields-grid">' +
    field('Brand','brand',input?.brand) + field('Yarn weight','weight',input?.weight,'list="weight-categories"') +
    (multi ? '' : field('Color','color',input?.color) + field('Color code','colorCode',input?.colorCode) + field('Dye lot','batch',lot?.batch)) +
    field('Storage location','location',lot?.location) +
    number('Weight per skein (g)','skein',input?.skein,'min=".01" step="any"') +
    number('Length per skein (m)','meters',input?.meters,'min=".01" step="any"') + '</div>' +
    '<datalist id="weight-categories">' + ['Lace','Fingering','Sport','DK','Worsted','Aran','Bulky','Super Bulky'].map(value => opt(value,value)).join('') + '</datalist>' +
    catalogSpecifications(input) +
    (multi ? '<section id="colorway-picker"><h3>Select colorways</h3>' +
      (variants.length ? field('Search names or color codes','variantFilter','','type="search" autocomplete="off"') +
        '<div class="colorway-grid" aria-label="Available colorways"></div><p data-no-colorways class="muted" hidden>No matching colorways.</p>' :
        '<p class="muted">No catalog colorways available.</p>') +
      '<p class="muted" data-colorway-status role="status"></p>' +
      '<button type="button" class="btn" data-retry-colorway-images hidden>Retry colorway images</button>' +
      '<button type="button" class="btn" data-add-manual-color>＋ Add a manual colorway</button>' +
      '<div class="colorway-lots"></div></section>' : '<div id="variant-preview">' + variantPreview(input,null) + '</div>') +
    select('Superwash treatment','superwash',[['','Unknown'],['yes','Superwash'],['no','Non-superwash']],input?.superwash == null ? '' : input.superwash ? 'yes' : 'no') +
    field('Product URL','productSource',input?.source,'type="url"') + productEvidence(input) +
    (input?.warning ? '<p class="muted panel-heading" role="status">' + esc(input.warning) + '</p>' : '') +
    (input?.kind ? candidateDifferences(input) : '') +
    '<div id="fiber-fields">' + fibers.map((fiber,index) => fiberFields(fiber,index)).join('') + '</div>' +
    btn('＋ Add fiber','fiber-add') +
    (lot || multi ? '' : purchaseFields('single')) +
    (multi ? '' : fileField('Lot photo') + optionalPhoto(lot)) + notes(lot?.notes) +
    '<h3 class="panel-heading">Label care</h3>' + careFields(care), async fields => {
      const selections = multi ? await readColorwayLots(fields,variants) : [{
        color:value(fields,'color'),colorCode:value(fields,'colorCode'),batch:value(fields,'batch'),
        purchase:lot ? undefined : readPurchase(fields,'single'),
        photo:await safeFile(fields.get('photo'),'image',3*1024*1024)
      }];
      const pendingImages = new Map();
      const purchaseWorkspace = workspace();
      await change(next => {
        const name = value(fields,'name');
        check(name,'请输入Yarn name。');
        const structuredFibers = [...fields.keys()].filter(key => key.startsWith('fiber-')).map(key =>
          ({name:value(fields,key),percent:numeric(fields,'percent-' + key.slice(6))})).filter(item => item.name || item.percent != null);
        check(structuredFibers.every(item => item.name && (item.percent == null || item.percent > 0 && item.percent <= 100)) &&
          structuredFibers.reduce((sum,item) => sum + (item.percent ?? 0),0) <= 100.00001, 'Check fiber names and percentages.');
        const specs = {name,brand:value(fields,'brand'),weight:value(fields,'weight'),
          location:value(fields,'location'),fiber:structuredFibers.map(item => (item.percent == null ? '' : item.percent + '% ') + item.name).join(' · '),
          fibers:structuredFibers,notes:value(fields,'notes'),skein:numeric(fields,'skein'),meters:numeric(fields,'meters'),
          superwash:triValue(fields,'superwash'),source:urlValue(value(fields,'productSource')),retrievedAt:input?.retrievedAt,
          kind:input?.kind,evidence:input?.evidence,gauge:input?.gauge,tools:input?.tools,yardage:input?.yardage,
          catalogId:input?.source === value(fields,'productSource') ?
            input.catalogId || (/^ravelry:[1-9][0-9]*$/.test(input.id) ? input.id : undefined) : undefined,
          care:readCare(fields)};
        if (input?.evidence) {
          const matches = {'name':specs.name === input.name,'brand':specs.brand === input.brand,'fiber':specs.fiber === input.fiber,
            'grams':specs.skein === input.skein,'meters':specs.meters === input.meters,'weight':specs.weight === input.weight};
          specs.evidence = specs.source === input.source ? Object.fromEntries(Object.entries(input.evidence)
            .filter(([key]) => matches[key])) : {};
        }
        const productID = product?.id || value(fields,'existingProduct') ||
          (specs.catalogId && next.products.find(item => item.catalogId === specs.catalogId)?.id);
        if (!lot && !productID) {
          const match = next.products.find(item => item.name?.toLowerCase() === specs.name.toLowerCase() &&
            item.brand?.toLowerCase() === specs.brand.toLowerCase() &&
            (!item.catalogId || !specs.catalogId || item.catalogId === specs.catalogId));
          if (match) {
            const conflicting = ['skein','meters','weight','superwash'].some(key => specs[key] !== '' &&
              specs[key] != null && match[key] !== '' && match[key] != null && specs[key] !== match[key]);
            check(!conflicting,'已存在同名产品且规格不同。请复用已有产品，或先在该产品的批次编辑规格。');
            if (specs.source && (!match.source || match.source === specs.source)) {
              const fields = {skein:'grams',meters:'meters',weight:'weight',fiber:'fiber'};
              for (const [field,evidenceKey] of Object.entries(fields)) {
                if ((match[field] == null || match[field] === '') && specs.evidence?.[evidenceKey]) {
                  match[field] = specs[field];
                  if (field === 'fiber') match.fibers = specs.fibers;
                  match.evidence = {...match.evidence,[evidenceKey]:specs.evidence[evidenceKey]};
                  match.source = specs.source;
                }
              }
            }
          }
        }
        for (const {color,colorCode,batch,photo,purchase,variant} of selections) {
          const record = lot ? by(next.yarn,lot.id) : {id:id()};
          const selectedId = variant?.catalogId || (/^[1-9][0-9]*$/.test(variant?.id) ? variant.id : undefined);
          Object.assign(record,specs,{color,colorCode,batch,product:productID || record.product,
            catalogColorId:selectedId && specs.catalogId ? selectedId :
              lot?.color === color && lot?.colorCode === colorCode ? lot.catalogColorId : undefined});
          if (photo || value(fields,'removePhoto')) record.photo = photo ?? undefined;
          if (!lot) next.yarn.push(record);
          catalogLot(next,record,{shareEdits:!!lot});
          const savedColor = by(next.colors,record.colorway);
          if (!savedColor.image) {
            if (variant?.imageProvenance?.retain !== false) Object.assign(savedColor,colorwayImage(variant));
            if (!savedColor.image && selectedId && specs.catalogId) pendingImages.set(savedColor.id,selectedId);
          }
          if (!lot) post(next,record.id,purchase.grams,'购入',undefined,purchase);
        }
      });
      if (pendingImages.size) picker?.keepImagesFor(pendingImages,purchaseWorkspace);
    });
  if (multi) picker = setupColorwayPicker(input,variants);
  updatePurchases();
  form.elements.existingProduct?.addEventListener('change', event => {
    const current = by(state.products,event.target.value);
    if (current) lotEdit(null,{...current,product:current.id,colorways:state.colors.filter(item => item.product === current.id)});
  });
}

async function readColorwayLots(fields, variants) {
  const selections = [];
  for (const key of fields.keys()) {
    if (!key.startsWith('selected-colorway-')) continue;
    const row = key.slice('selected-colorway-'.length);
    const variant = value(fields,key) ? variants[Number(value(fields,key))] : undefined;
    const color = variant?.name ?? value(fields,'color-' + row);
    const colorCode = variant?.code ?? value(fields,'color-code-' + row);
    const purchase = readPurchase(fields,row);
    const photo = await safeFile(fields.get('photo-' + row),'image',3*1024*1024);
    selections.push({color,colorCode,purchase,photo,batch:value(fields,'batch-' + row),variant});
  }
  check(selections.length,'请选择颜色 code或添加Manual lot。');
  return selections;
}

function setupColorwayPicker(input, variants) {
  const root = form.querySelector('#colorway-picker');
  const grid = root.querySelector('.colorway-grid');
  const lots = root.querySelector('.colorway-lots');
  const status = root.querySelector('[data-colorway-status]');
  const retry = root.querySelector('[data-retry-colorway-images]');
  const selected = new Map();
  let manual = 0;

  function addRow(key,color,index = '') {
    const row = document.createElement('section');
    row.className = 'colorway-lot';
    row.innerHTML = '<h4>' + esc(color ? variantLabel(color) : 'Manual lot') + '</h4>' +
      '<input type="hidden" name="selected-colorway-' + key + '" value="' + esc(index) + '">' +
      '<div class="fields-grid">' +
      (color ? '' : field('Color','color-' + key,input.color) + field('Color code','color-code-' + key,input.colorCode)) +
      field('Dye lot','batch-' + key,'') + '</div>' + purchaseFields(key) +
      '<label>Lot photo<input type="file" name="photo-' + key + '" accept="image/*"></label>' +
      '<button type="button" class="btn" data-remove-colorway>Remove lot</button>';
    row.querySelector('[data-remove-colorway]').addEventListener('click',() => {
      selected.delete(key);
      row.remove();
      const option = grid?.querySelector('[data-variant-index="' + index + '"]');
      option?.setAttribute('aria-pressed','false');
      (option && !option.hidden ? option : root.querySelector('[data-add-manual-color]')).focus();
    });
    selected.set(key,row);
    lots.append(row);
    updatePurchases();
  }

  const addManual = () => addRow('manual-' + manual++,null);
  root.querySelector('[data-add-manual-color]').addEventListener('click',addManual);
  if (!grid) {
    status.textContent = colorwayImageStatus(input.imageLookup ? 'ready' :
      input.imagePermissionRequired ? 'permission' : 'unsupported',0,0);
    addManual();
    return;
  }

  grid.innerHTML = variants.map((color,index) => '<button type="button" class="colorway-option" aria-pressed="false" data-variant-index="' +
    index + '"><span class="colorway-picture" aria-hidden="true"></span><span>' + esc(variantLabel(color)) + '</span></button>').join('');
  const buttons = [...grid.querySelectorAll('[data-variant-index]')];
  grid.addEventListener('click',event => {
    const button = event.target.closest('[data-variant-index]');
    if (!button) return;
    const index = Number(button.dataset.variantIndex);
    const row = selected.get(index);
    if (row) { row.remove(); selected.delete(index); }
    else {
      addRow(index,variants[index],index);
      const image = button.querySelector('img');
      if (image) image.loading = 'eager';
    }
    button.setAttribute('aria-pressed',String(!row));
  });
  root.querySelector('[name=variantFilter]').addEventListener('input',event => {
    const query = event.target.value.trim().normalize('NFKC').toLowerCase();
    buttons.forEach((button,index) => {
      button.hidden = !variantLabel(variants[index]).normalize('NFKC').toLowerCase().includes(query);
    });
    root.querySelector('[data-no-colorways]').hidden = buttons.some(button => !button.hidden);
  });

  let firstImage = false;
  let imageState = input.imageLookup || variants.some(color => imageLink(color.image)) ? 'ready' :
    input.imagePermissionRequired ? 'permission' : 'unsupported';
  const failures = new Set();
  const started = performance.now();
  function reportImages() {
    const attribution = [...new Set(variants.map(color => color.imageProvenance?.attribution).filter(Boolean))];
    status.textContent = [colorwayImageStatus(imageState,variants.filter(color => imageLink(color.image)).length,
      variants.length,failures.size),...attribution].join(' ');
    retry.hidden = imageState !== 'failed' && !failures.size;
  }
  function showImages(retrying = false) {
    buttons.forEach((button,index) => {
      const color = variants[index];
      const image = imageLink(color.image);
      const picture = button.querySelector('.colorway-picture');
      if (!image || picture.firstElementChild || (retrying && !failures.has(index))) return;
      const img = document.createElement('img');
      img.alt = '';
      img.loading = selected.has(index) ? 'eager' : 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load',() => {
        failures.delete(index);
        picture.removeAttribute('data-image-failed');
        reportImages();
        if (firstImage) return;
        firstImage = true;
        performance.measure('stitch-yarn-first-colorway-image',{start:started,end:performance.now()});
      });
      img.addEventListener('error',() => {
        failures.add(index);
        picture.setAttribute('data-image-failed','');
        img.remove();
        reportImages();
      });
      img.src = image;
      picture.append(img);
    });
  }
  showImages();
  reportImages();
  let saved = false;
  let loaded;
  function loadCatalog() {
    imageState = 'loading';
    reportImages();
    const controller = new AbortController();
    const cancel = () => { if (!saved) controller.abort(); };
    const timer = setTimeout(() => controller.abort(),15000);
    dialog.addEventListener('close',cancel,{once:true});
    loaded = localYarn.colorwayImages(input.id,controller.signal).then(images => {
      if (root.isConnected && dialog.open) {
        for (const color of variants) Object.assign(color,images.get(color.id));
        showImages();
        performance.measure('stitch-yarn-colorway-image-lookup',{start:started,end:performance.now()});
        imageState = 'ready';
        reportImages();
      }
      return images;
    }).catch(() => {
      if (root.isConnected && dialog.open) {
        imageState = 'failed';
        reportImages();
      }
      return new Map();
    }).finally(() => {
      clearTimeout(timer);
      dialog.removeEventListener('close',cancel);
    });
  }
  retry.addEventListener('click',() => {
    if (imageState === 'failed') loadCatalog();
    else showImages(true);
  });
  if (!input.imageLookup) return;
  loadCatalog();
  return {
    keepImagesFor(targets,purchaseWorkspace) {
      saved = true;
      loaded.then(async images => {
        if (!images.size) return;
        for (let attempt = 0; saving && attempt < 20; attempt++) {
          await new Promise(resolve => setTimeout(resolve,100));
        }
        if (saving || workspace() !== purchaseWorkspace) return;
        const updates = state.colors.filter(color => !color.image && color.catalogId === targets.get(color.id) &&
          images.get(color.catalogId)?.image && images.get(color.catalogId).imageProvenance?.retain !== false);
        if (!updates.length) return;
        await change(next => {
          for (const update of updates) {
            const color = by(next.colors,update.id);
            if (color && !color.image && color.catalogId === update.catalogId) {
              Object.assign(color,images.get(color.catalogId));
            }
          }
        },route()[0] === 'stash');
      }).catch(() => {});
    }
  };
}
function variantPreview(product,color) {
  const price = color ? color.price : product?.price;
  let display = '';
  if (price) {
    try { display = new Intl.NumberFormat('zh-CN',{style:'currency',currency:price.currency}).format(price.amount); }
    catch { display = price.currency + ' ' + num(price.amount); }
  }
  return (color?.image ? yarnImage(color.image,[color.name,color.code].filter(Boolean).join(' · ')) :
    product?.image ? yarnImage(product.image,'Product photo') + '<p class="muted">Product photo</p>' : '') +
    (color && !color.image ? '<p class="muted">No photo for this colorway.</p>' : '') +
    (display ? '<p class="muted panel-heading">' + (color ? 'Colorway price' : 'Listed price') + ' · ' + esc(display) + '</p>' : '');
}
function candidateDifferences(input) {
  const product = state.products.find(item => item.name?.toLowerCase() === input.name?.toLowerCase() &&
    item.brand?.toLowerCase() === input.brand?.toLowerCase());
  if (!product) return '';
  const differs = [['skein','Weight per skein'],['meters','Length per skein'],['weight','Yarn weight']].filter(([key]) =>
    product[key] != null && product[key] !== '' && input[key] != null && input[key] !== '' && product[key] !== input[key]);
  return differs.length ? '<div class="sample"><div><strong>Specifications differ from the local yarn</strong>' + differs.map(([key,label]) =>
    '<p>' + esc(label + ' · 本地 ' + product[key] + ' / 来源 ' + input[key]) + '</p>').join('') + '</div></div>' : '';
}
function productEvidence(input) {
  const details = Object.entries(input?.evidence ?? {}).filter(([key,value]) =>
    evidenceNames[key] && value && typeof value.quote === 'string');
  if (!details.length) return '';
  return '<details class="source-details"><summary>Field sources</summary>' +
    details.map(([key,value]) => row(evidenceNames[key],value.quote,esc(value.method))).join('') + '</details>';
}
function fiberFields(fiber,index) {
  return '<div class="fields-grid">' + field('Fiber','fiber-' + index,fiber.name) +
    number('Percentage (%)','percent-' + index,fiber.percent,'min="0.01" max="100" step="any"') + '</div>';
}
const tri = (label,name,value) => select(label,name,[['','Unknown'],['yes','允许'],['no','禁止']],value == null ? '' : value ? 'yes' : 'no');
const triValue = (fields,name) => ({yes:true,no:false})[value(fields,name)];
function careFields(care) {
  return '<div class="fields-grid">' +
    select('Verification','verification',[['','Unknown'],['label','Physical label'],['manufacturer','Manufacturer'],['confirmed','User verified'],['general','Catalog guidance']],care.verification ?? (care.source ? 'confirmed' : '')) +
    select('Washing method','wash',[['','Unknown'],['手洗','Hand wash only'],['机洗','Machine wash only'],['两者','Hand or machine wash'],['不可水洗','Do not wet wash']],care.wash) +
    number('Maximum temperature (°C)','temp',care.temp,'min="0" max="100" step="1"') +
    select('Wash cycle','cycle',[['','Unknown'],['gentle','Gentle'],['wool','Wool'],['normal','Normal']],care.cycle) +
    select('Tumble drying','tumble',[['','Unknown'],['yes','允许'],['no','Do not tumble dry']],care.noTumble ? 'no' : care.tumble ? 'yes' : '') +
    select('Drying','dry',[['','Unknown'],['flat','Dry flat'],['line','Line dry'],['shade','Dry in shade']],care.drying ?? (care.flat ? 'flat' : '')) +
    tri('Bleach','bleach',care.bleach) + tri('Ironing','iron',care.iron) +
    tri('Steam','steam',care.steam) + tri('Dry cleaning','dryClean',care.dryClean) +
    number('IroningMaximum temperature (°C)','maxIron',care.maxIron,'min="0" max="250" step="1"') + '</div>' +
    field('Care source (label or link)','source',care.source) +
    field('Detergent and agitation restrictions','detergent',care.detergent) + field('Blocking guidance','blockingCare',care.blocking) +
    '<label>Care notes<textarea name="careNotes">' + esc(care.notes) + '</textarea></label>';
}
function readCare(fields) {
  const verification = value(fields,'verification');
  const source = value(fields,'source');
  check(!['label','manufacturer','confirmed'].includes(verification) || source,'请填写已核实洗护的来源。');
  return {verification:verification || 'unknown',source,wash:value(fields,'wash'),temp:numeric(fields,'temp'),
    cycle:value(fields,'cycle'),drying:value(fields,'dry'),flat:value(fields,'dry') === 'flat',
    noTumble:value(fields,'tumble') === 'no',tumble:value(fields,'tumble') === 'yes',
    bleach:triValue(fields,'bleach'),iron:triValue(fields,'iron'),steam:triValue(fields,'steam'),dryClean:triValue(fields,'dryClean'),
    maxIron:numeric(fields,'maxIron'),detergent:value(fields,'detergent'),blocking:value(fields,'blockingCare'),notes:value(fields,'careNotes')};
}
function patternEdit(pattern) {
  open(pattern ? '编辑图样' : '导入图样',field('图样名称','name',pattern?.name,'required maxlength="120"') +
    field('设计师','author',pattern?.author) + field('图样网页','url',pattern?.url,'type="url"') +
    '<label>本地 PDF（最多 30 MB）<input name="pdf" type="file" accept="application/pdf,.pdf"></label>' +
    (pattern?.filename ? '<p class="muted">当前文件 · ' + esc(pattern.filename) + '</p>' : '') +
    fileField('图样照片') + optionalPhoto(pattern) + notes(pattern?.notes),async fields => {
      const file = fields.get('pdf');
      const pdf = await safeFile(file,'pdf',30*1024*1024);
    const photo = await safeFile(fields.get('photo'),'image',3*1024*1024);
      await change(next => {
        const record = pattern ? by(next.patterns,pattern.id) : {id:id()};
        const name = value(fields,'name');
        check(name,'请输入图样名称。');
        Object.assign(record,{name,author:value(fields,'author'),url:urlValue(value(fields,'url')),notes:value(fields,'notes'),updatedAt:today()});
        if (pdf) {
          record.pdf = pdf; record.filename = file.name; record.page = 1;
          for (const project of next.projects.filter(item => item.pattern === record.id)) project.page = 1;
        }
        if (photo || value(fields,'removePhoto')) record.photo = photo ?? undefined;
        if (!pattern) next.patterns.push(record);
      });
    });
}
function projectEdit(project) {
  open(project ? '编辑项目' : 'New project',field('项目名称','name',project?.name,'required maxlength="120"') +
    select('项目状态','status',statuses.filter(([key]) => key !== 'finished'),project?.status || 'active') +
    select('制作方式','craft',[['knit','棒针'],['crochet','钩针']],project?.craft) +
    select('服装类别','category',[['','未指定'],...categories.map(item => [item,item])],project?.category) +
    select('Measurements','profile',[['','暂不关联'],...state.profiles.map(item => [item.id,item.name])],project?.profile) +
    select('Patterns','pattern',[['','暂不关联'],...state.patterns.map(item => [item.id,item.name])],project?.pattern) +
    select('样片','swatch',[['','暂不关联'],...state.swatches.map(item => [item.id,item.name])],project?.swatch) +
    (!project ? field('首个编织阶段','section','主体') : '') + fileField('项目封面') + optionalPhoto(project) + notes(project?.notes),async fields => {
      const photo = await safeFile(fields.get('photo'),'image',3*1024*1024);
      let key;
      await change(next => {
        const record = project ? by(next.projects,project.id) : {id:id(),yarn:[],sections:[],at:today()};
        key = record.id;
        const name = value(fields,'name');
        check(name && !record.completed,'请输入名称，且项目须处于进行中。');
        if (record.pattern !== value(fields,'pattern')) record.page = 1;
        Object.assign(record,{name,pattern:value(fields,'pattern'),swatch:value(fields,'swatch'),notes:value(fields,'notes'),
          status:value(fields,'status'),craft:value(fields,'craft'),category:value(fields,'category'),profile:value(fields,'profile')});
        if (photo || value(fields,'removePhoto')) record.photo = photo ?? undefined;
        if (!editable(record)) next.reservations = next.reservations.filter(item => item.project !== record.id);
        if (!project) {
          if (value(fields,'section')) {
            record.active = id();
            record.sections.push({id:record.active,name:value(fields,'section'),counter:counter()});
          }
          next.projects.unshift(record);
        }
      });
      location.hash = 'projects/' + key;
    });
}
function readingFields(prefix, current) {
  return '<div class="fields-grid">' +
    [['stitches','针数'],['rows','行数'],['width','宽度 (' + unit() + ')'],['height','高度 (' + unit() + ')']].map(([key,label]) =>
      number(label,prefix+key,current?.[key] == null ? '' : ['width','height'].includes(key) ? fromCM(current[key]) : current[key],'min=".01" step="any"')).join('') + '</div>';
}
function swatchEdit(sample) {
  open(sample ? '编辑样片' : '添加样片',field('样片名称','name',sample?.name,'required maxlength="120"') +
    select('毛线','yarn',[['','不关联'],...state.yarn.map(lot => [lot.id,lot.name])],sample?.yarn) +
    field('针法','stitch',sample?.stitch) + number('针号 (mm)','needle',sample?.needle,'min=".01" step="any"') +
    '<h3 class="panel-heading">定型前</h3>' + readingFields('pre-',sample?.before) +
    '<h3 class="panel-heading">定型后（可选）</h3>' + readingFields('post-',sample?.after) +
    select('编织方式','worked',[['flat','平织'],['round','圈织']],sample?.worked) +
    number('股数','strands',sample?.strands ?? 1,'min="1" max="100" step="1" required') +
    number('干燥重量 (g)','dryWeight',sample?.dryWeight,'min=".01" step="any"') +
    fileField('样片照片') + optionalPhoto(sample) + notes(sample?.notes), async fields => {
      const photo = await safeFile(fields.get('photo'),'image',3*1024*1024);
      await change(next => {
      const reading = prefix => Object.fromEntries(['stitches','rows','width','height'].map(key => {
        const amount = numeric(fields,prefix+key);
        return [key,amount != null && ['width','height'].includes(key) ? toCM(amount) : amount];
      }));
      const before = reading('pre-');
      const after = reading('post-');
      gauge(before);
      const anyAfter = Object.values(after).some(entry => entry !== undefined);
      if (anyAfter) gauge(after);
      const record = sample ? by(next.swatches,sample.id) : {id:id()};
      const name = value(fields,'name');
      check(name,'请输入样片名称。');
      Object.assign(record,{name,before,after:anyAfter ? after : null,yarn:value(fields,'yarn'),stitch:value(fields,'stitch'),needle:numeric(fields,'needle'),worked:value(fields,'worked'),
        strands:numeric(fields,'strands'),dryWeight:numeric(fields,'dryWeight'),notes:value(fields,'notes')});
      if (photo || value(fields,'removePhoto')) record.photo = photo ?? undefined;
      if (!sample) next.swatches.push(record);
      });
    });
}
function sectionEdit(key) {
  const [projectID, sectionID] = key.split('/');
  const owner = by(state.projects,projectID);
  const item = by(owner?.sections ?? [],sectionID);
  open(item ? '编辑编织阶段' : '添加编织阶段',
    field('阶段名称','name',item?.name,'required maxlength="120"') +
    number('预计行数','target',item?.target,'min="1" max="1000000" step="1"') +
    number('针数（可选）','stitches',item?.stitches,'min="1" max="1000000" step="1"') +
    (item ? select('阶段状态','done',[['open','进行中'],['done','已完成']],item.done ? 'done' : 'open') +
      select('阶段顺序','position',owner.sections.map((section,index) => [String(index),String(index+1)]),String(owner.sections.indexOf(item))) +
      btn('删除阶段','section-delete',key,'danger') : '') + notes(item?.notes),
    fields => change(next => {
      const project = by(next.projects,projectID);
      check(editable(project),'项目不可编辑。');
      const section = item ? by(project.sections,sectionID) : {id:id(),counter:counter()};
      section.name = value(fields,'name');
      check(section.name,'请输入阶段名称。');
      section.target = numeric(fields,'target'); section.done = value(fields,'done') === 'done';
      section.stitches = numeric(fields,'stitches'); section.notes = value(fields,'notes');
      if (item) { project.sections.splice(project.sections.indexOf(section),1); project.sections.splice(numeric(fields,'position'),0,section); }
      if (!item) { project.sections.push(section); project.active = section.id; }
    }));
}
function projectStock(key) {
  const [projectID, yarnID] = key.split('/');
  if (!state.yarn.length) { notify('先在库存Add yarn。'); return; }
  open('分配、预留或记录用线',
    select('毛线批次','yarn',state.yarn.map(lot => [lot.id,lot.name + ' · available ' + num(available(state,lot.id)) + ' g']),yarnID) +
    select('操作','kind',[['reserve','设置预留总量（0 释放）'],['use','记录消耗'],['frog','拆线退回']]) +
    number('重量 (g)','grams','','min="0" step="any" required'),fields => change(next => {
      const project = by(next.projects,projectID);
      check(editable(project),'项目不可编辑。');
      const yarn = value(fields,'yarn');
      const grams = numeric(fields,'grams');
      if (!project.yarn.includes(yarn)) project.yarn.push(yarn);
      const kind = value(fields,'kind');
      if (kind === 'reserve') reserve(next,yarn,projectID,grams);
      else {
        check(grams > 0,'请输入正数重量。');
        post(next,yarn,kind === 'use' ? -grams : grams,kind === 'use' ? '消耗' : '拆线退回',projectID);
      }
    }));
}
function finishDialog(key) {
  const project = by(state.projects,key);
  open('完成 ' + project.name,'<p class="panel-heading">只填写尚未记账的实际用量。完工会释放库存预留并保存洗护快照。</p>' +
    project.yarn.map(yarn => number(by(state.yarn,yarn).name + ' · 已记录 ' + num(netUsed(state,key,yarn)) + ' g',yarn)).join(''),
    fields => change(next => finish(next,by(next.projects,key),project.yarn.map(yarn => [yarn,numeric(fields,yarn) ?? 0]))),'确认完工');
}
function countAt(data, key) {
  if (!key) return data.counter;
  const [projectID, sectionID] = key.split('/');
  const project = by(data.projects,projectID);
  const item = by(project?.sections ?? [],sectionID);
  check(item && editable(project),'计数器不可编辑。');
  return item.counter;
}
let embeddedPDF;
function pdfUrl(key) {
  const [patternID, projectID] = key.split('/');
  const pattern = by(state.patterns,patternID);
  if (!pattern?.pdf) return;
  const page = by(state.projects,projectID)?.page ?? pattern.page ?? 1;
  const data = atob(pattern.pdf.split(',')[1]);
  const bytes = Uint8Array.from(data, character => character.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})) + '#page=' + page;
}
function attachPDF() {
  if (embeddedPDF) URL.revokeObjectURL(embeddedPDF.split('#')[0]);
  embeddedPDF = undefined;
  const frame = document.querySelector('#pdf-frame');
  if (frame) {
    embeddedPDF = pdfUrl(route().slice(1).join('/'));
    if (embeddedPDF) frame.src = embeddedPDF;
  }
}
function showSizingMode() {
  const form = document.querySelector('#size-form');
  if (!form) return;
  const mode = form.elements.mode.value;
  const adjust = mode === 'adjust';
  form.querySelector('#target-input').style.display = mode === 'target' ? 'grid' : 'none';
  form.querySelector('#body-input').hidden = mode !== 'body';
  form.querySelector('#height-input').hidden = adjust;
  form.elements.basis.disabled = mode === 'body';
  const profile = by(state.profiles,form.elements.profile.value);
  const measured = measurement(profile,form.elements.measure.value);
  if (profile) form.elements.body.value = measured ? fromCM(measured.cm).toFixed(2) : '';
  form.elements.body.readOnly = !!profile;
  const hint = form.querySelector('#geometry-hint');
  const basis = mode === 'body' ? '全周长' : form.elements.basis.value;
  hint.parentElement.dataset.basis = ['全周长','单袖周长'].includes(basis) ? 'round' : 'flat';
  hint.textContent = {
    '全周长':'全周长 · 围绕成衣一整圈',
    'Dry flat宽度':'Dry flat宽度 · 从一侧边缘量到另一侧',
    '独立片宽':'独立片宽 · 单独前片或后片的宽度',
    '单袖周长':'单袖周长 · 围绕一只袖筒'
  }[basis] ?? '';
  form.querySelector('#original-input').style.display = adjust ? 'grid' : 'none';
  const useSwatch = !!form.elements.swatch.value;
  form.elements.stitches.disabled = useSwatch;
  form.elements.rows.disabled = useSwatch;
}
function exportData() {
  const blob = new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = 'stitch-studio-web-' + new Date().toISOString().slice(0,10) + '.json';
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href),2000);
}
function importData() {
  open('恢复网页版备份','<p class="panel-heading">恢复会替换当前工作区。请先导出需要保留的资料。</p>' +
    '<label>网页版备份<input type="file" name="backup" accept=".json,application/json" required></label>',async fields => {
      const file = fields.get('backup');
      check(file?.size,'请选择 JSON 文件。');
      const imported = validate(JSON.parse(await file.text()));
      for (const pattern of imported.patterns) pattern.url = urlValue(pattern.url);
      await change(next => Object.assign(next,imported));
      location.hash = 'studio';
    },'替换当前工作区');
}
const handlers = {
  close: () => dialog.close(),
  quick: () => open('Quick add','<div class="grid two">' + tile('◈','Add yarn','','lot-edit') +
    tile('▤','导入图样','','pattern-edit') + tile('▣','New project','','project-edit') + tile('▧','添加样片','','swatch-edit') + '</div>'),
  demo: async () => {
    check(!saving,'A save is in progress. Try again in a moment.');
    const old = demo;
    demo = !demo;
    try { await load(); sizingDraft = undefined; sizingResult = undefined; location.hash = 'studio'; render(); }
    catch (failure) { demo = old; throw failure; }
  },
  'profile-edit': profileEdit,
  'measure-add': measurementEdit,
  'unit-edit': () => open('尺寸单位',select('长度单位','unit',[['cm','厘米'],['in','英寸']],unit()),
    fields => change(next => { next.preferences.unit = value(fields,'unit'); })),
  'search-config': () => open('授权毛线搜索',
    field('HTTPS 服务根地址','endpoint',prefs().endpoint,'type="url"') +
    '<p class="muted">查询发送到此服务。请仅配置有权使用且允许浏览器访问的数据源。</p>',
    fields => change(next => { next.preferences.endpoint = searchEndpoint(value(fields,'endpoint')); })),
  'lot-edit': key => lotEdit(by(state.yarn,key)),
  'fiber-add': () => {
    const fields = document.querySelector('#fiber-fields');
    fields.insertAdjacentHTML('beforeend',fiberFields({},fields.children.length));
    fields.lastElementChild.querySelector('input').focus();
  },
  'lot-layout': () => { lotLayout = lotLayout === 'grid' ? 'list' : 'grid'; render(); },
  'lot-filter': lotFilter,
  'lot-filter-clear': () => { lotFilters = {}; dialog.close(); render(); },
  'catalog-candidate': key => {
    const product = by(state.products,key);
    if (product) lotEdit(null,{...product,product:key,colorways:state.colors.filter(item => item.product === key)});
  },
  'yarn-candidate': useCandidate,
  'yarn-link-add': key => {
    const item = candidates[Number(key)];
    if (item?.linkOnly) lotEdit(null,{source:item.source});
  },
  'yarn-ai': confirmYarnAI,
  'lot-archive': key => change(next => archiveLot(next,key,!by(next.yarn,key)?.archived)),
  'lot-delete': key => open('删除毛线批次','<p>将删除该批次和独立流水。有关联的批次可归档。</p>',
    async () => { await change(next => removeLot(next,key)); location.hash = 'stash'; },'删除'),
  'pattern-edit': key => patternEdit(by(state.patterns,key)),
  'project-edit': key => projectEdit(by(state.projects,key)),
  'swatch-edit': key => swatchEdit(by(state.swatches,key)),
  'lot-post': key => open('Record stock change',
    select('操作','kind',kinds) + number('重量 (g)，调整可用负数','grams','','step="any" required'),
    fields => change(next => {
      const kind = value(fields,'kind');
      const grams = numeric(fields,'grams');
      check(kind === '调整' || grams > 0,'请输入正数重量。');
      post(next,key,['消耗','丢弃','赠送'].includes(kind) ? -grams : grams,kind);
    })),
  pdf: key => {
    const url = pdfUrl(key);
    if (url) {
      const anchor = document.createElement('a');
      anchor.href = url; anchor.target = '_blank'; anchor.rel = 'noopener';
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url.split('#')[0]),60000);
    }
  },
  'pdf-page': key => {
    const [patternID,projectID] = key.split('/');
    const current = (by(state.projects,projectID) ?? by(state.patterns,patternID)).page ?? 1;
    open('记住阅读页码',number('页码','page',current,'min="1" max="1000000" step="1" required'),fields => change(next => {
      (by(next.projects,projectID) ?? by(next.patterns,patternID)).page = numeric(fields,'page');
    }));
  },
  'section-edit': sectionEdit,
  'section-delete': key => open('删除编织阶段','<p>此阶段的计数和记录也会删除。</p>',() => change(next => {
    const [projectID,sectionID] = key.split('/');
    const project = by(next.projects,projectID);
    check(editable(project),'项目不可编辑。');
    project.sections = project.sections.filter(section => section.id !== sectionID);
    if (project.active === sectionID) project.active = project.sections[0]?.id;
  }),'删除'),
  'section-select': key => change(next => {
    const [projectID,sectionID] = key.split('/');
    by(next.projects,projectID).active = sectionID;
  }),
  'project-stock': projectStock,
  finish: finishDialog,
  'size-save': key => change(next => {
    const project = by(next.projects,key);
    check(sizingResult && editable(project),'请先计算尺码。');
    project.sizing = sizingResult;
    if (sizingDraft?.swatch) project.swatch = sizingDraft.swatch;
    if (sizingDraft?.profile) project.profile = sizingDraft.profile;
    notify('Saved到项目');
  }),
  'counter-config': key => {
    const current = countAt(state,key);
    open('SettingsRow counter',number('已完成行数','rows',current.rows,'min="0" max="1000000" step="1" required') +
      number('每个花样重复行数','repeat',current.repeat,'min="1" max="1000000" step="1" required'),fields => change(next => {
        const count = countAt(next,key);
            step(count,'set',numeric(fields,'rows')); step(count,'repeat',numeric(fields,'repeat'));
      }));
  },
  'counter-reset': key => open('重置已完成行数','<p>行数将归零。可用撤销恢复。</p>',
    () => change(next => step(countAt(next,key),'reset')),'重置'),
  export: exportData,
  import: importData
};
for (const operation of ['plus','minus','undo','redo']) {
  handlers['counter-'+operation] = async key => {
    await change(next => {
      step(countAt(next,key),operation);
      const project = by(next.projects,key.split('/')[0]);
      if (project) project.workedAt = today();
    });
    const button = [...content.querySelectorAll('[data-action="counter-' + operation + '"]')].find(item => item.dataset.id === key);
    if (button && !button.disabled) button.focus({preventScroll:true});
  };
}
document.addEventListener('click', async event => {
  const stepper = event.target.closest('[data-purchase-step]');
  if (stepper) {
    const quantity = stepper.closest('[data-purchase]').querySelector('input');
    quantity.value = String(Math.max(1,(Number.isSafeInteger(quantity.valueAsNumber) ? quantity.valueAsNumber : 1) +
      Number(stepper.dataset.purchaseStep)));
    updatePurchases();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = handlers[button.dataset.action];
  if (!action) return;
  try { await action(button.dataset.id ?? ''); }
  catch (failure) { if (dialog.open) error.textContent = failure.message; else notify(failure.message); }
});
document.addEventListener('input', event => {
  if (event.target.form === form && /^(skein$|meters$|amount-|purchase-unit-)/.test(event.target.name)) {
    updatePurchases();
  }
  if (event.target.form?.id === 'search-yarn-form') {
    if (!event.isComposing) searchYarn(event.target.form);
    return;
  }
  if (event.target.form?.id === 'ruler-form') renderRuler();
  if (event.target.id !== 'search') return;
  filter = event.target.value;
  document.querySelector('#lot-list').innerHTML = lotList(filteredLots());
});
document.addEventListener('compositionend',event => {
  if (event.target.form?.id === 'search-yarn-form') searchYarn(event.target.form);
});
document.addEventListener('change', event => {
  if (event.target.id === 'stock-filter') { stockFilter = event.target.value; render(); }
  if (event.target.id === 'lot-group') { lotGroup = event.target.value; render(); }
  if (event.target.form?.id === 'size-form') showSizingMode();
  if (document.querySelector('#ruler-canvas') && ['axis','rulerUnit'].includes(event.target.name)) {
    const axis = document.querySelector('[name=axis]').value;
    const rulerUnit = document.querySelector('[name=rulerUnit]').value;
    change(next => Object.assign(next.preferences,{axis,rulerUnit})).catch(failure => notify(failure.message));
  }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  if (!submit || saving || !button || button.disabled) return;
  error.textContent = '';
  const data = new FormData(form);
  button.disabled = true;
  try {
    const afterClose = await submit(data);
    dialog.close();
    if (typeof afterClose === 'function') await afterClose();
    else notify('Saved');
  }
  catch (failure) { error.textContent = failure.message; }
  finally { button.disabled = false; }
});
content.addEventListener('submit', event => {
  const target = event.target;
  if (!['size-form','yarn-form','search-yarn-form','shape-form','ruler-form','mixed-yarn-form','swatch-yarn-form'].includes(target.id)) return;
  event.preventDefault();
  const data = new FormData(target);
  if (target.id === 'search-yarn-form') { searchYarn(target,true); return; }
  if (target.id === 'mixed-yarn-form') { mixedYarnResult(data); return; }
  if (target.id === 'swatch-yarn-form') { swatchYarnResult(data); return; }
  if (target.id === 'shape-form') { shapeResult(data); return; }
  if (target.id === 'ruler-form') { rulerSave(data).catch(failure => notify(failure.message)); return; }
  if (target.id === 'size-form') {
    sizingDraft = Object.fromEntries(data);
    sizingResult = undefined;
    try {
      const sample = by(state.swatches,value(data,'swatch'));
      const span = unit() === 'in' ? 10.16 : 10;
      const actual = sample ? gauge(value(data,'blocking') === 'before' ? sample.before : sample.after ?? sample.before) :
        gauge({stitches:numeric(data,'stitches'),rows:numeric(data,'rows'),width:span,height:span});
      const adjust = value(data,'mode') === 'adjust';
      const bodyMode = value(data,'mode') === 'body';
      const body = measurement(by(state.profiles,value(data,'profile')),value(data,'measure'))?.cm ?? toCM(numeric(data,'body'));
      if (bodyMode) check(body > 0,'请选择有记录的身体尺寸，或手动填写。');
      const targetWidth = adjust ? numeric(data,'originalStitches') / (numeric(data,'originalGauge') / span) :
        bodyMode ? body + toCM(numeric(data,'ease') ?? 0) : toCM(numeric(data,'width'));
      const targetHeight = adjust ? numeric(data,'originalRows') / (numeric(data,'originalRowGauge') / span) : toCM(numeric(data,'height'));
      sizingResult = size({actual,targetWidth,targetHeight,multiple:numeric(data,'multiple'),fixed:numeric(data,'fixed'),
        rowMultiple:numeric(data,'rowMultiple'),basis:bodyMode ? '全周长' : value(data,'basis')});
      sizingResult.category = value(data,'category');
      if (adjust) sizingResult.unadjusted = {width:numeric(data,'originalStitches')/actual.stitches,height:numeric(data,'originalRows')/actual.rows};
      render();
    } catch (failure) {
      document.querySelector('#size-result').textContent = failure.message;
    }
  } else {
    const weightUnit = value(data,'weightUnit');
    const lengthUnit = value(data,'lengthUnit');
    const grams = numeric(data,'grams') * units[weightUnit], meters = numeric(data,'meters') * units[lengthUnit];
    const entered = numeric(data,'quantity'), strands = numeric(data,'strands');
    const byWeight = value(data,'direction') === 'weight';
    const totalMeters = byWeight ? entered * units[weightUnit] / grams * meters : entered * units[lengthUnit] * strands;
    const totalWeight = totalMeters / meters * grams;
    document.querySelector('#yarn-result').innerHTML = '<h3>估算结果</h3><p>总用量 ' + num(totalWeight) + ' g / ' +
      num(totalMeters) + ' m</p><p>需 ' + num(Math.ceil(totalMeters/meters)) + ' 团</p>' +
      (strands > 1 ? '<p>单股路径约 ' + num(totalMeters/strands) + ' m</p>' : '');
  }
});
window.addEventListener('hashchange', () => {
  if (!state) return;
  if (route()[1] !== 'size') { sizingDraft = undefined; sizingResult = undefined; }
  clearTimeout(searchDelay);
  searchRun?.abort();
  productRun?.abort();
  render(); content.focus({preventScroll:true}); window.scrollTo(0,0);
});
window.addEventListener('resize',renderRuler);
try {
  db = await openDB();
  await load();
  localYarn.status(AbortSignal.timeout(2500)).then(status => { gatewayStatus = status; }).catch(() => { gatewayStatus = null; })
    .finally(() => {
      document.querySelectorAll('[data-online-status]').forEach(item => { item.textContent = onlineStatus(); });
      const search = document.querySelector('#search-yarn-form');
      if (search?.elements.query.value) searchYarn(search);
    });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (failure) {
  content.textContent = '无法打开浏览器存储。请检查隐私或存储设置后重试。' + failure.message;
}
