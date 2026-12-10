import {blank, example, id, today, counter, stock, reserved, available, netUsed, post, reserve, step, size, gauge, finish, validate, check} from './domain.js';

const nav = document.querySelector('#nav');
const content = document.querySelector('#content');
const dialog = document.querySelector('#dialog');
const form = document.querySelector('#form');
const error = document.querySelector('#form-error');
const toast = document.querySelector('#toast');
const pages = [['studio','⌂','工作室'],['stash','◈','库存'],['patterns','▤','图样'],['projects','▣','项目'],['tools','✣','工具'],['settings','⚙','设置']];
let db, state, snapshotVersion, demo = false, saving = false, submit, toastTimer;
let filter = '', stockFilter = 'all', sizingDraft, sizingResult;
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
const top = (title, actions = '', label = 'STITCH STUDIO') => '<header class="top"><div><p class="eyebrow">' + label + '</p><h1>' + esc(title) + '</h1></div><div class="actions">' + actions + '</div></header>';
const section = (title, inside, action = '') => '<section class="section"><div class="section-title"><h2>' + esc(title) + '</h2>' + action + '</div>' + inside + '</section>';
const empty = (title, text, action = '') => '<div class="empty"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + action + '</div>';
const row = (title, sub, actions = '') => '<div class="row"><div><strong>' + esc(title) + '</strong><p class="muted">' + esc(sub) + '</p></div><div class="actions">' + actions + '</div></div>';
const alt = (value, fallback) => value === '' || value == null ? fallback : value;
const opt = (value, label, current) => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>';
const field = (label, name, value = '', opts = '') => '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value) + '" ' + opts + '></label>';
const number = (label, name, value = '', opts = 'min="0" step="any"') => field(label, name, value, 'type="number" inputmode="decimal" ' + opts);
const select = (label, name, list, current = '') => '<label>' + esc(label) + '<select name="' + name + '">' + list.map(([value, title]) => opt(value, title, current)).join('') + '</select></label>';
const notes = value => '<label>备注<textarea name="notes">' + esc(value) + '</textarea></label>';
const by = (list, key) => list.find(value => value.id === key);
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
      if (request.result?.revision !== expected) { tx.abort(); reject(new Error('另一标签页已更新工作室。请刷新后重试。')); return; }
      store.put({value, revision}, key);
    };
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(tx.error ?? new Error('无法保存数据，请检查浏览器存储空间。'));
  });
}
const workspace = () => demo ? 'example' : 'personal';
async function load() {
  const entry = await read(workspace());
  state = entry?.value ?? (demo ? example() : blank());
  snapshotVersion = entry?.revision;
  render();
}
async function change(apply) {
  check(!saving, '正在保存，请稍后再试。');
  saving = true;
  try {
    const next = structuredClone(state);
    await apply(next);
    snapshotVersion = await persist(workspace(), next, snapshotVersion);
    state = next;
    render();
  } finally { saving = false; }
}
function open(title, fields, action, saveLabel = '保存') {
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#fields').innerHTML = fields;
  document.querySelector('#dialog-actions').innerHTML = btn('取消','close') + (action ? '<button class="btn primary" type="submit">' + esc(saveLabel) + '</button>' : '');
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
  const selected = pages.some(([slug]) => slug === page) ? page : page === 'swatches' || page === 'finished' ? 'studio' : 'tools';
  nav.innerHTML = pages.map(([slug, icon, title]) => '<a href="#' + slug + '"' + (selected === slug ? ' aria-current="page"' : '') + '><span aria-hidden="true">' + icon + '</span>' + title + '</a>').join('');
  let view;
  switch (page) {
    case 'stash': view = key ? lotDetail(by(state.yarn, key)) : stash(); break;
    case 'patterns': view = key ? patternDetail(by(state.patterns, key), extra) : patterns(); break;
    case 'projects': view = key ? projectDetail(by(state.projects, key)) : projects(); break;
    case 'swatches': view = swatches(); break;
    case 'finished': view = finished(key); break;
    case 'tools': view = tools(key); break;
    case 'settings': view = settings(); break;
    default: view = dashboard();
  }
  const demoBar = demo ? '<div class="sample"><span>示例工作区 · 与个人数据分开保存</span>' + btn('返回个人工作区','demo') + '</div>' : '';
  content.innerHTML = demoBar + view;
  showSizingMode();
  attachPDF();
}
function dashboard() {
  const active = state.projects.filter(project => !project.completed);
  return top('编织工作室', btn('＋ 快速添加','quick','', 'primary')) +
    '<section class="hero"><div><h2>接着织下去</h2><p>从毛线、样片到成品，随手记录每一行。</p>' +
    (active.length ? link('继续 ' + active[0].name,'projects/' + active[0].id) : btn('开始新项目','project-edit')) +
    '</div></section><div class="stats">' +
    [[state.yarn.length,'批毛线'],[state.patterns.length,'份图样'],[active.length,'项目进行中'],[state.finished.length,'件成品']]
      .map(([value,label]) => '<div class="stat"><strong>' + value + '</strong><small>' + label + '</small></div>').join('') + '</div>' +
    section('正在编织', active.length ? '<div class="grid">' + active.map(projectCard).join('') + '</div>' : empty('还没有进行中的项目','创建一个项目，关联图样、库存或样片。', demo ? '' : btn('体验示例项目','demo')), link('全部项目','projects')) +
    section('快捷工具','<div class="grid">' + tile('＋','行计数','tools/counter') + tile('↔','Gauge 与尺码','tools/size') + tile('≋','用线换算','tools/yarn') + '</div>') +
    section('资料库','<div class="grid">' + tile('▧','样片库','swatches') + tile('✓','成品与洗护','finished') + tile('⚙','设置与备份','settings') + '</div>');
}
function projectCard(project) {
  const current = by(project.sections, project.active) ?? project.sections[0];
  return '<article class="card"><span class="tag">' + (project.completed ? '已完成' : '进行中') + '</span><h3>' + esc(project.name) +
    '</h3><p>' + esc(current ? current.name + ' · 已织 ' + current.counter.rows + ' 行' : '还未添加编织阶段') + '</p>' +
    (current?.target ? '<div class="progress" role="progressbar" aria-label="阶段进度" aria-valuenow="' + Math.min(current.counter.rows,current.target) + '" aria-valuemax="' + current.target + '"><span style="width:' + Math.min(100, current.counter.rows / current.target * 100) + '%"></span></div>' : '') +
    '<div class="actions">' + link(project.completed ? '查看' : '继续编织', 'projects/' + project.id, 'primary') + '</div></article>';
}
function filteredLots() {
  return state.yarn.filter(item => {
    const target = [item.name,item.brand,item.color,item.fiber,item.location].join(' ').toLowerCase();
    return target.includes(filter.trim().toLowerCase()) && (stockFilter === 'all' || (stockFilter === 'in' && stock(state,item.id) > 0) ||
      (stockFilter === 'reserved' && reserved(state,item.id) > 0) || (stockFilter === 'zero' && stock(state,item.id) <= 0));
  });
}
function stash() {
  return top('毛线库存',btn('＋ 添加毛线','lot-edit','','primary')) + '<div class="filters">' +
    '<input id="search" type="search" placeholder="按名称、颜色、成分或存放位置搜索" aria-label="搜索库存" value="' + esc(filter) + '">' +
    '<select id="stock-filter" aria-label="库存筛选">' + [['all','全部批次'],['in','有库存'],['reserved','有预留'],['zero','已用完']].map(([key,label]) => opt(key,label,stockFilter)).join('') +
    '</select></div><div id="lot-list">' + lotList(filteredLots()) + '</div>';
}
function lotList(list) {
  return list.length ? '<div class="grid">' + list.map(lot => '<article class="card">' +
    (lot.photo ? '<div class="sample-swatch"><img src="' + esc(lot.photo) + '" alt=""></div>' : '') +
    '<span class="tag">' + esc(lot.color || '颜色未填写') + '</span><h3>' + esc(lot.name) + '</h3><p>' + esc(lot.brand || lot.fiber) +
    '</p><p><strong>' + num(available(state,lot.id)) + ' g</strong> 可用' + (reserved(state,lot.id) ? ' · 预留 ' + num(reserved(state,lot.id)) + ' g' : '') +
    '</p><div class="actions">' + link('查看库存','stash/' + lot.id) + '</div></article>').join('') + '</div>' :
    empty('没有匹配的毛线','添加你已有的毛线，也可以调整搜索条件。');
}
function lotDetail(lot) {
  if (!lot) return missing('stash');
  const entries = state.ledger.filter(entry => entry.yarn === lot.id).slice().reverse();
  const grams = stock(state,lot.id);
  return top(lot.name, btn('编辑','lot-edit',lot.id) + link('库存','stash')) +
    '<div class="card">' + (lot.photo ? '<div class="sample-swatch"><img src="' + esc(lot.photo) + '" alt=""></div>' : '') +
    '<p>' + esc([lot.brand,lot.color,lot.fiber,lot.batch && '批号 ' + lot.batch,lot.location].filter(Boolean).join(' · ')) + '</p>' +
    '<h3>' + num(grams) + ' g 实物库存</h3><p>' + num(available(state,lot.id)) + ' g 可用 · ' + num(reserved(state,lot.id)) + ' g 预留' +
    (lot.meters && lot.skein ? ' · 约 ' + num(grams / lot.skein * lot.meters) + ' m' : '') + '</p>' +
    (lot.notes ? '<p class="notes">' + esc(lot.notes) + '</p>' : '') +
    '<div class="actions">' + btn('记录库存流水','lot-post',lot.id,'primary') + '</div></div>' +
    section('库存流水','<div class="card">' + entries.map(entry => row(entry.kind, date(entry.at), '<strong>' + (entry.delta > 0 ? '+' : '') + num(entry.delta) + ' g</strong>')).join('') + '</div>');
}
function patterns() {
  return top('图样库',btn('＋ 导入图样','pattern-edit','','primary')) +
    (state.patterns.length ? '<div class="grid">' + state.patterns.map(pattern => '<article class="card"><span class="tag">' +
      (pattern.pdf ? '本地 PDF' : '图样资料') + '</span><h3>' + esc(pattern.name) + '</h3><p>' + esc(pattern.author) +
      '</p><div class="actions">' + link('打开图样','patterns/' + pattern.id) + '</div></article>').join('') + '</div>' :
    empty('图样库还是空的','导入自己的 PDF，也可以保存图样网址或备注。',btn('导入图样','pattern-edit')));
}
function patternDetail(pattern, projectID) {
  if (!pattern) return missing('patterns');
  const project = by(state.projects,projectID);
  const page = project ? project.page || 1 : pattern.page || 1;
  const key = pattern.id + (project ? '/' + project.id : '');
  return top(pattern.name,btn('编辑','pattern-edit',pattern.id) + (project ? link('返回项目','projects/' + project.id) : link('图样','patterns'))) +
    '<div class="card"><p>' + esc(pattern.author) + '</p><p class="notes">' + esc(pattern.notes) + '</p><div class="actions">' +
    (pattern.url ? '<a class="btn" href="' + esc(pattern.url) + '" target="_blank" rel="noopener noreferrer">访问原始页面</a>' : '') +
    (pattern.pdf ? btn('在新标签页打开 PDF','pdf',key,'primary') + btn('记住页码 · ' + page,'pdf-page',key) : '') + '</div></div>' +
    (pattern.pdf ? section('PDF 阅读','<iframe class="pdf" id="pdf-frame" title="图样 PDF"></iframe><p class="muted">若浏览器内嵌预览只显示第一页，可在新标签页打开。页码需手动保存。</p>') : '');
}
function projects() {
  return top('编织项目',btn('＋ 新建项目','project-edit','','primary')) +
    (state.projects.length ? '<div class="grid">' + state.projects.map(projectCard).join('') + '</div>' : empty('还没有编织项目','添加计划、阶段和行计数。',btn('新建项目','project-edit')));
}
function projectDetail(project) {
  if (!project) return missing('projects');
  const current = by(project.sections,project.active) ?? project.sections[0];
  const pattern = by(state.patterns,project.pattern);
  const sample = by(state.swatches,project.swatch);
  const key = project.id + '/' + (current?.id || '');
  const materials = project.yarn.map(yarn => {
    const lot = by(state.yarn,yarn);
    const held = state.reservations.find(entry => entry.yarn === yarn && entry.project === project.id)?.grams ?? 0;
    return row(lot.name, '已用 ' + num(netUsed(state,project.id,yarn)) + ' g · 预留 ' + num(held) + ' g',
      project.completed ? '' : btn('记录用线','project-stock',project.id + '/' + yarn));
  }).join('');
  return top(project.name,link('项目','projects') + (project.completed ? '' : btn('编辑','project-edit',project.id))) +
    '<div class="grid two"><div class="card"><span class="tag">' + (project.completed ? '已完成' : '进行中') + '</span><h3>项目资料</h3>' +
    '<p class="notes">' + esc(project.notes) + '</p>' + (sample ? '<p>样片 · ' + esc(sample.name) + '</p>' : '') + '<div class="actions">' +
    (pattern ? link('阅读图样','patterns/' + pattern.id + '/' + project.id) : '') +
    (!project.completed ? link('计算尺码','tools/size/' + project.id) : '') + '</div>' + (project.sizing ? resultMarkup(project.sizing) : '') + '</div>' +
    (current ? countPanel(current.counter,key,current.name,!!project.completed) : empty('还没有编织阶段','为项目添加一个阶段，单独保存行数。', project.completed ? '' : btn('添加阶段','section-edit',project.id))) +
    '</div>' + section('编织阶段','<div class="card">' + (project.sections.length ? project.sections.map(item =>
    row(item.name,(item.done ? '已完成 · ' : '') + '已织 ' + item.counter.rows + (item.target ? ' / ' + item.target : '') + ' 行',
      btn(item.id === current?.id ? '当前阶段' : '切换','section-select',project.id + '/' + item.id,'',item.id === current?.id) +
      (project.completed ? '' : btn('编辑','section-edit',project.id + '/' + item.id)))).join('') : '<p>暂无阶段</p>') + '</div>',
      project.completed ? '' : btn('＋ 添加阶段','section-edit',project.id)) +
    section('项目用线','<div class="card">' + (materials || '<p>还未分配毛线。</p>') + '</div>',project.completed ? '' : btn('分配与预留','project-stock',project.id)) +
    section('成品',project.completed ? link('查看成品与洗护','finished/' + (state.finished.find(item => item.project === project.id)?.id || '')) : btn('完成项目','finish',project.id,'primary'));
}
function countPanel(value, key, title = '行计数', readOnly = false) {
  return '<section class="counter"><p class="eyebrow">' + esc(title) + '</p><p class="big">' + value.rows +
    '</p><p>已完成行数 · 下一行 ' + (value.rows+1) + '</p><p class="muted">花样第 ' + (value.rows % value.repeat + 1) + ' / ' + value.repeat + ' 行 · 已完成 ' +
    Math.floor(value.rows / value.repeat) + ' 次重复</p>' + (readOnly ? '' :
    btn('＋ 下一行','counter-plus',key,'primary',value.rows >= 1000000) + '<div class="actions">' +
    btn('−1 行','counter-minus',key,'',value.rows === 0) + btn('撤销','counter-undo',key,'',!value.past.length) + btn('重做','counter-redo',key,'',!value.future.length) + '</div>' +
    '<div class="actions" style="margin-top:8px">' + btn('设置行数和重复','counter-config',key) + btn('重置','counter-reset',key,'danger',value.rows === 0) + '</div>') + '</section>';
}
function swatches() {
  return top('样片库',btn('＋ 添加样片','swatch-edit','','primary')) +
    (state.swatches.length ? '<div class="grid">' + state.swatches.map(item => {
      const current = gauge(item.after ?? item.before);
      return '<article class="card"><span class="tag">' + (item.after ? '定型后' : '定型前') + '</span><h3>' + esc(item.name) +
        '</h3><p>' + num(current.stitches * 10) + ' 针 × ' + num(current.rows * 10) + ' 行 / 10 cm</p><p>' +
        esc([by(state.yarn,item.yarn)?.name,item.stitch,item.needle && item.needle + ' mm'].filter(Boolean).join(' · ')) +
        '</p><div class="actions">' + btn('编辑','swatch-edit',item.id) + link('用于尺码','tools/size//'+item.id) + '</div></article>';
    }).join('') + '</div>' : empty('还没有样片','输入实际测量的针数、行数及样片尺寸。',btn('添加样片','swatch-edit')));
}
function resultMarkup(result) {
  return '<div class="section"><h3>' + num(result.stitches) + ' 针 × ' + num(result.rows) + ' 行</h3><p>预计 ' + esc(result.basis) + ' ' +
    num(result.width) + ' × ' + num(result.height) + ' cm</p><p>与目标差值 ' + num(result.width-result.targetWidth) + ' × ' +
    num(result.height-result.targetHeight) + ' cm</p></div>';
}
function tools(key) {
  const [, , projectID, swatchID] = route();
  if (key === 'counter') return top('行计数',link('工具','tools')) + countPanel(state.counter,'');
  if (key === 'size') {
    const project = by(state.projects,projectID);
    const values = sizingDraft ?? {swatch:swatchID || project?.swatch || '',basis:'全周长',multiple:1,fixed:0,rowMultiple:1};
    const basis = ['全周长','平铺宽度','独立片宽','单袖周长'].map(label => [label,label]);
    return top('Gauge 与尺码',link('工具','tools')) +
      '<div class="grid two"><form class="card" id="size-form"><h3 class="panel-heading">尺寸输入</h3>' +
      select('计算方式','mode',[['target','按目标尺寸'],['adjust','按原图样 Gauge 调整']],values.mode) +
      select('样片','swatch',[['','手动输入 Gauge'],...state.swatches.map(item => [item.id,item.name])],values.swatch) +
      select('样片条件','blocking',[['after','优先定型后'],['before','仅定型前']],values.blocking) +
      '<div class="fields-grid">' + number('实际针数 / 10 cm','stitches',values.stitches) + number('实际行数 / 10 cm','rows',values.rows) + '</div>' +
      select('宽度基准','basis',basis,values.basis) +
      '<div id="target-input" class="fields-grid">' + number('目标宽度 (cm)','width',values.width) + number('目标长度 (cm)','height',values.height) + '</div>' +
      '<div id="original-input" class="fields-grid">' + number('原图样针数 / 10 cm','originalGauge',values.originalGauge) +
      number('原图样行数 / 10 cm','originalRowGauge',values.originalRowGauge) + number('原图样针数','originalStitches',values.originalStitches) +
      number('原图样行数','originalRows',values.originalRows) + '</div>' +
      '<div class="fields-grid">' + number('针数倍数','multiple',values.multiple,'min="1" step="1" required') +
      number('固定针数','fixed',values.fixed,'min="0" step="1" required') +
      number('行数倍数','rowMultiple',values.rowMultiple,'min="1" step="1" required') + '</div>' +
      '<button type="submit" class="btn primary">计算</button></form><section class="card" id="size-result" aria-live="polite">' +
      (sizingResult ? resultMarkup(sizingResult) + (!project || project.completed ? '' : btn('保存到项目','size-save',project.id,'primary')) :
      '<h3>计算结果</h3><p>输入目标尺寸及 Gauge，适用于宽度和长度明确的编织区域。</p>') + '</section></div>';
  }
  if (key === 'yarn') return top('用线换算',link('工具','tools')) +
    '<div class="grid two"><form class="card" id="yarn-form"><h3>毛线规格</h3>' +
    number('每团重量 (g)','grams','', 'min="0.01" step="any" required') + number('每团长度 (m)','meters','', 'min="0.01" step="any" required') +
    select('换算方向','direction',[['length','长度 → 用量'],['weight','重量 → 长度']]) +
    number('单股路径长度 (m) 或总重量 (g)','quantity','', 'min="0.01" step="any" required') +
    number('相同毛线股数','strands',1,'min="1" max="100" step="1" required') +
    '<button class="btn primary">计算</button></form><section class="card" id="yarn-result" aria-live="polite"><h3>估算结果</h3></section></div>';
  return top('编织工具') + '<div class="grid">' + tile('＋','独立行计数','tools/counter') + tile('↔','Gauge 与尺码','tools/size') +
    tile('≋','用线换算','tools/yarn') + tile('▧','样片库','swatches') + '</div>';
}
function finished(key) {
  const item = by(state.finished,key);
  if (item) {
    const {care} = item;
    return top(item.name,link('所有成品','finished')) + '<div class="grid two"><section class="card"><h3>实际用线</h3>' +
      (item.materials.map(material => row([material.name,material.color].filter(Boolean).join(' · '),material.fiber || '',num(material.grams) + ' g')).join('') || '<p>无用线记录</p>') +
      '</section><section class="card"><h3>洗护快照</h3><p>' + esc(care.wash.join(' / ')) + '</p>' +
      (care.temp != null ? '<p>已知最低洗涤温度上限 · ' + num(care.temp) + ' °C</p>' : '') +
      (care.noTumble ? '<p>不可滚筒烘干</p>' : '') + (care.flat ? '<p>平铺晾干</p>' : '') +
      care.warnings.map(warning => '<p>' + esc(warning) + '</p>').join('') +
      care.sources.map(source => '<p class="muted">来源 · ' + esc(source) + '</p>').join('') + '</section></div>';
  }
  return top('成品与洗护') + (state.finished.length ? '<div class="card">' + state.finished.map(value =>
    row(value.name,date(value.at),link('查看成品','finished/' + value.id))).join('') + '</div>' :
    empty('还没有成品','在项目中记录实际用线并完成项目后，成品将出现在这里。',link('查看项目','projects')));
}
function settings() {
  return top('设置与备份') + '<div class="grid two"><section class="card"><h3>本机数据</h3><p>资料保存在当前浏览器。请定期导出备份，换设备时可导入网页版 JSON。</p><div class="actions">' +
    btn('导出备份','export','','primary') + btn('从备份恢复','import') +
    '</div></section><section class="card"><h3>示例工作区</h3><p>在独立工作区试用毛线预留、项目和计数。</p><div class="actions">' +
    btn(demo ? '回到个人工作区' : '打开示例','demo') + '</div></section></div>';
}
function missing(destination) { return top('记录不可用') + empty('找不到记录','可能已经切换到另一工作区。',link('返回',destination)); }

const value = (fields, key) => String(fields.get(key) ?? '').trim();
const numeric = (fields, key) => value(fields,key) === '' ? undefined : Number(value(fields,key));
function lotEdit(lot) {
  const care = lot?.care ?? {};
  open(lot ? '编辑毛线' : '添加毛线',
    field('毛线名称','name',lot?.name,'required maxlength="120"') + '<div class="fields-grid">' +
    field('品牌','brand',lot?.brand) + field('颜色 / 色号','color',lot?.color) + field('染批','batch',lot?.batch) +
    field('存放位置','location',lot?.location) + number('每团重量 (g)','skein',lot?.skein,'min=".01" step="any"') +
    number('每团长度 (m)','meters',lot?.meters,'min=".01" step="any"') + '</div>' +
    field('成分','fiber',lot?.fiber) + (lot ? '' : number('购入总重量 (g)','initial','','min=".01" step="any" required')) +
    '<label>产品照片<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>' + notes(lot?.notes) +
    '<h3 class="panel-heading">标签洗护</h3>' + '<div class="fields-grid">' +
    select('洗涤方法','wash',[['','未知'],['手洗','仅手洗'],['机洗','仅机洗'],['两者','可手洗或机洗'],['不可水洗','不可水洗']],care.wash) +
    number('温度上限 (°C)','temp',care.temp,'min="0" max="100" step="1"') +
    select('滚筒烘干','tumble',[['','未知'],['no','不可烘干']],care.noTumble ? 'no' : '') +
    select('晾干','dry',[['','未知'],['flat','需平铺']],care.flat ? 'flat' : '') + '</div>' +
    field('已核实的标签或来源','source',care.source), async fields => {
      const photo = await safeFile(fields.get('photo'),'image',3*1024*1024);
      await change(next => {
        const record = lot ? by(next.yarn,lot.id) : {id:id()};
        const name = value(fields,'name');
        check(name,'请输入毛线名称。');
        Object.assign(record,{name,brand:value(fields,'brand'),color:value(fields,'color'),batch:value(fields,'batch'),
          location:value(fields,'location'),fiber:value(fields,'fiber'),notes:value(fields,'notes'),skein:numeric(fields,'skein'),meters:numeric(fields,'meters'),
          care:{wash:value(fields,'wash'),temp:numeric(fields,'temp'),flat:value(fields,'dry') === 'flat',noTumble:value(fields,'tumble') === 'no',source:value(fields,'source')}});
        if (photo) record.photo = photo;
        if (!lot) { next.yarn.push(record); post(next,record.id,numeric(fields,'initial'),'购入'); }
      });
    });
}
function patternEdit(pattern) {
  open(pattern ? '编辑图样' : '导入图样',field('图样名称','name',pattern?.name,'required maxlength="120"') +
    field('设计师','author',pattern?.author) + field('图样网页','url',pattern?.url,'type="url"') +
    '<label>本地 PDF（最多 30 MB）<input name="pdf" type="file" accept="application/pdf,.pdf"></label>' +
    (pattern?.filename ? '<p class="muted">当前文件 · ' + esc(pattern.filename) + '</p>' : '') + notes(pattern?.notes),async fields => {
      const file = fields.get('pdf');
      const pdf = await safeFile(file,'pdf',30*1024*1024);
      await change(next => {
        const record = pattern ? by(next.patterns,pattern.id) : {id:id()};
        const name = value(fields,'name');
        check(name,'请输入图样名称。');
        Object.assign(record,{name,author:value(fields,'author'),url:urlValue(value(fields,'url')),notes:value(fields,'notes')});
        if (pdf) {
          record.pdf = pdf; record.filename = file.name; record.page = 1;
          for (const project of next.projects.filter(item => item.pattern === record.id)) project.page = 1;
        }
        if (!pattern) next.patterns.push(record);
      });
    });
}
function projectEdit(project) {
  open(project ? '编辑项目' : '新建项目',field('项目名称','name',project?.name,'required maxlength="120"') +
    select('图样','pattern',[['','暂不关联'],...state.patterns.map(item => [item.id,item.name])],project?.pattern) +
    select('样片','swatch',[['','暂不关联'],...state.swatches.map(item => [item.id,item.name])],project?.swatch) +
    (!project ? field('首个编织阶段','section','主体') : '') + notes(project?.notes),async fields => {
      let key;
      await change(next => {
        const record = project ? by(next.projects,project.id) : {id:id(),yarn:[],sections:[],at:today()};
        key = record.id;
        const name = value(fields,'name');
        check(name && !record.completed,'请输入名称，且项目须处于进行中。');
        if (record.pattern !== value(fields,'pattern')) record.page = 1;
        Object.assign(record,{name,pattern:value(fields,'pattern'),swatch:value(fields,'swatch'),notes:value(fields,'notes')});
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
    [['stitches','针数'],['rows','行数'],['width','宽度 (cm)'],['height','高度 (cm)']].map(([key,label]) =>
      number(label,prefix+key,current?.[key],'min=".01" step="any"')).join('') + '</div>';
}
function swatchEdit(sample) {
  open(sample ? '编辑样片' : '添加样片',field('样片名称','name',sample?.name,'required maxlength="120"') +
    select('毛线','yarn',[['','不关联'],...state.yarn.map(lot => [lot.id,lot.name])],sample?.yarn) +
    field('针法','stitch',sample?.stitch) + number('针号 (mm)','needle',sample?.needle,'min=".01" step="any"') +
    '<h3 class="panel-heading">定型前</h3>' + readingFields('pre-',sample?.before) +
    '<h3 class="panel-heading">定型后（可选）</h3>' + readingFields('post-',sample?.after),fields => change(next => {
      const reading = prefix => Object.fromEntries(['stitches','rows','width','height'].map(key => [key,numeric(fields,prefix+key)]));
      const before = reading('pre-');
      const after = reading('post-');
      gauge(before);
      const anyAfter = Object.values(after).some(entry => entry !== undefined);
      if (anyAfter) gauge(after);
      const record = sample ? by(next.swatches,sample.id) : {id:id()};
      const name = value(fields,'name');
      check(name,'请输入样片名称。');
      Object.assign(record,{name,before,after:anyAfter ? after : null,yarn:value(fields,'yarn'),stitch:value(fields,'stitch'),needle:numeric(fields,'needle')});
      if (!sample) next.swatches.push(record);
    }));
}
function sectionEdit(key) {
  const [projectID, sectionID] = key.split('/');
  const item = by(by(state.projects,projectID)?.sections ?? [],sectionID);
  open(item ? '编辑编织阶段' : '添加编织阶段',
    field('阶段名称','name',item?.name,'required maxlength="120"') +
    number('预计行数','target',item?.target,'min="1" max="1000000" step="1"') +
    (item ? select('阶段状态','done',[['open','进行中'],['done','已完成']],item.done ? 'done' : 'open') : ''),
    fields => change(next => {
      const project = by(next.projects,projectID);
      check(project && !project.completed,'项目不可编辑。');
      const section = item ? by(project.sections,sectionID) : {id:id(),counter:counter()};
      section.name = value(fields,'name');
      check(section.name,'请输入阶段名称。');
      section.target = numeric(fields,'target'); section.done = value(fields,'done') === 'done';
      if (!item) { project.sections.push(section); project.active = section.id; }
    }));
}
function projectStock(key) {
  const [projectID, yarnID] = key.split('/');
  if (!state.yarn.length) { notify('先在库存添加毛线。'); return; }
  open('分配、预留或记录用线',
    select('毛线批次','yarn',state.yarn.map(lot => [lot.id,lot.name + ' · 可用 ' + num(available(state,lot.id)) + ' g']),yarnID) +
    select('操作','kind',[['reserve','设置预留总量（0 释放）'],['use','记录消耗'],['frog','拆线退回']]) +
    number('重量 (g)','grams','','min="0" step="any" required'),fields => change(next => {
      const project = by(next.projects,projectID);
      check(project && !project.completed,'项目不可编辑。');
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
  check(item && !project.completed,'计数器不可编辑。');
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
  const adjust = form.elements.mode.value === 'adjust';
  form.querySelector('#target-input').style.display = adjust ? 'none' : 'grid';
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
  settings: () => { location.hash = 'settings'; },
  quick: () => open('快速添加','<div class="grid two">' + tile('◈','添加毛线','','lot-edit') +
    tile('▤','导入图样','','pattern-edit') + tile('▣','新建项目','','project-edit') + tile('▧','添加样片','','swatch-edit') + '</div>'),
  demo: async () => {
    check(!saving,'正在保存，请稍后再试。');
    const old = demo;
    demo = !demo;
    try { await load(); sizingDraft = undefined; sizingResult = undefined; location.hash = 'studio'; render(); }
    catch (failure) { demo = old; throw failure; }
  },
  'lot-edit': key => lotEdit(by(state.yarn,key)),
  'pattern-edit': key => patternEdit(by(state.patterns,key)),
  'project-edit': key => projectEdit(by(state.projects,key)),
  'swatch-edit': key => swatchEdit(by(state.swatches,key)),
  'lot-post': key => open('记录库存流水',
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
  'section-select': key => change(next => {
    const [projectID,sectionID] = key.split('/');
    by(next.projects,projectID).active = sectionID;
  }),
  'project-stock': projectStock,
  finish: finishDialog,
  'size-save': key => change(next => {
    const project = by(next.projects,key);
    check(sizingResult && project && !project.completed,'请先计算尺码。');
    project.sizing = sizingResult;
    if (sizingDraft?.swatch) project.swatch = sizingDraft.swatch;
    notify('已保存到项目');
  }),
  'counter-config': key => {
    const current = countAt(state,key);
    open('设置行计数',number('已完成行数','rows',current.rows,'min="0" max="1000000" step="1" required') +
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
    await change(next => step(countAt(next,key),operation));
    const button = [...content.querySelectorAll('[data-action="counter-' + operation + '"]')].find(item => item.dataset.id === key);
    if (button && !button.disabled) button.focus({preventScroll:true});
  };
}
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = handlers[button.dataset.action];
  if (!action) return;
  try { await action(button.dataset.id ?? ''); }
  catch (failure) { if (dialog.open) error.textContent = failure.message; else notify(failure.message); }
});
document.addEventListener('input', event => {
  if (event.target.id !== 'search') return;
  filter = event.target.value;
  document.querySelector('#lot-list').innerHTML = lotList(filteredLots());
});
document.addEventListener('change', event => {
  if (event.target.id === 'stock-filter') { stockFilter = event.target.value; render(); }
  if (event.target.form?.id === 'size-form') showSizingMode();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!submit || saving) return;
  error.textContent = '';
  const data = new FormData(form);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try { await submit(data); dialog.close(); notify('已保存'); }
  catch (failure) { error.textContent = failure.message; }
  finally { button.disabled = false; }
});
content.addEventListener('submit', event => {
  const target = event.target;
  if (!['size-form','yarn-form'].includes(target.id)) return;
  event.preventDefault();
  const data = new FormData(target);
  if (target.id === 'size-form') {
    sizingDraft = Object.fromEntries(data);
    sizingResult = undefined;
    try {
      const sample = by(state.swatches,value(data,'swatch'));
      const actual = sample ? gauge(value(data,'blocking') === 'before' ? sample.before : sample.after ?? sample.before) :
        gauge({stitches:numeric(data,'stitches'),rows:numeric(data,'rows'),width:10,height:10});
      const adjust = value(data,'mode') === 'adjust';
      const targetWidth = adjust ? numeric(data,'originalStitches') / (numeric(data,'originalGauge') / 10) : numeric(data,'width');
      const targetHeight = adjust ? numeric(data,'originalRows') / (numeric(data,'originalRowGauge') / 10) : numeric(data,'height');
      sizingResult = size({actual,targetWidth,targetHeight,multiple:numeric(data,'multiple'),fixed:numeric(data,'fixed'),
        rowMultiple:numeric(data,'rowMultiple'),basis:value(data,'basis')});
      render();
    } catch (failure) {
      document.querySelector('#size-result').textContent = failure.message;
    }
  } else {
    const grams = numeric(data,'grams'), meters = numeric(data,'meters'), entered = numeric(data,'quantity'), strands = numeric(data,'strands');
    const byWeight = value(data,'direction') === 'weight';
    const totalMeters = byWeight ? entered / grams * meters : entered * strands;
    const totalWeight = totalMeters / meters * grams;
    document.querySelector('#yarn-result').innerHTML = '<h3>估算结果</h3><p>总用量 ' + num(totalWeight) + ' g / ' +
      num(totalMeters) + ' m</p><p>需 ' + num(Math.ceil(totalMeters/meters)) + ' 团</p>' +
      (strands > 1 ? '<p>单股路径约 ' + num(totalMeters/strands) + ' m</p>' : '');
  }
});
window.addEventListener('hashchange', () => {
  if (!state) return;
  if (route()[1] !== 'size') { sizingDraft = undefined; sizingResult = undefined; }
  render(); content.focus({preventScroll:true}); window.scrollTo(0,0);
});
try {
  db = await openDB();
  await load();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (failure) {
  content.textContent = '无法打开浏览器存储。请检查隐私或存储设置后重试。' + failure.message;
}
