export const blank = () => ({version: 1, yarn: [], patterns: [], projects: [], swatches: [], ledger: [], reservations: [], finished: [], counter: counter()});
export const id = () => crypto.randomUUID();
export const counter = () => ({rows: 0, repeat: 1, past: [], future: []});
export const today = () => new Date().toISOString();
export const stock = (state, yarn) => state.ledger.filter(entry => entry.yarn === yarn).reduce((sum, entry) => sum + entry.delta, 0);
export const reserved = (state, yarn, except) => state.reservations.filter(entry => entry.yarn === yarn && entry.project !== except).reduce((sum, entry) => sum + entry.grams, 0);
export const available = (state, yarn) => Math.max(0, stock(state, yarn) - reserved(state, yarn));
export const netUsed = (state, project, yarn) => state.ledger.filter(entry => entry.project === project && entry.yarn === yarn).reduce((sum, entry) => sum - entry.delta, 0);
export function check(condition, message) { if (!condition) throw new Error(message); }
export function post(state, yarn, delta, kind, project) {
  const lot = state.yarn.find(record => record.id === yarn);
  check(lot && Number.isFinite(delta) && delta !== 0, '请输入有效的重量。');
  if (project) check(state.projects.some(value => value.id === project && !value.completed && value.yarn.includes(yarn)), '请先将这批毛线分配给项目。');
  if (kind === '拆线退回') check(delta > 0 && delta <= netUsed(state, project, yarn) + 1e-8, '退回量不能超过该项目已记录的用量。');
  const updated = stock(state, yarn) + delta;
  check(Number.isFinite(updated) && updated >= reserved(state, yarn, kind === '消耗' ? project : undefined) - 1e-8, '库存不足，或库存已预留给其他项目。');
  if (kind === '消耗') {
    const reservation = state.reservations.find(entry => entry.yarn === yarn && entry.project === project);
    if (reservation) {
      reservation.grams += delta;
      if (reservation.grams <= 1e-8) state.reservations = state.reservations.filter(entry => entry !== reservation);
    }
  }
  state.ledger.push({id: id(), yarn, project, delta, kind, at: today()});
}
export function reserve(state, yarn, project, grams) {
  check(state.yarn.some(lot => lot.id === yarn) && state.projects.some(value => value.id === project && !value.completed && value.yarn.includes(yarn)), '毛线或项目不存在。');
  check(Number.isFinite(grams) && grams >= 0 && grams <= stock(state, yarn) - reserved(state, yarn, project) + 1e-8, '预留量超过可用库存。');
  state.reservations = state.reservations.filter(entry => entry.yarn !== yarn || entry.project !== project);
  if (grams) state.reservations.push({yarn, project, grams});
}
export function combinedCare(materials) {
  const verified = materials.filter(item => item.care.source);
  const methods = new Set(['手洗', '机洗']);
  for (const {care} of verified) {
    if (care.wash === '手洗') methods.delete('机洗');
    if (care.wash === '机洗') methods.delete('手洗');
    if (care.wash === '不可水洗') methods.clear();
  }
  const warnings = [];
  const limits = verified.map(({care}) => care.temp).filter(Number.isFinite);
  const completeWash = materials.length > 0 && verified.length === materials.length && verified.every(({care}) => care.wash);
  if (!methods.size) warnings.push('材料的水洗要求没有共同方法，请查阅各原始标签。');
  if (!completeWash || limits.length !== materials.length) warnings.push('部分洗护信息缺失，请核对原始标签。');
  return {
    wash: completeWash ? [...methods] : [], temp: limits.length ? Math.min(...limits) : null,
    noTumble: verified.some(({care}) => care.noTumble),
    flat: verified.length === materials.length && verified.length > 0 && verified.every(({care}) => care.flat),
    sources: [...new Set(verified.map(({care}) => care.source))], warnings
  };
}
export function finish(state, project, amounts) {
  check(!project.completed && !state.finished.some(value => value.project === project.id), '项目已经完成。');
  const proposed = structuredClone(state);
  for (const [yarn, grams] of amounts) {
    check(Number.isFinite(grams) && grams >= 0, '请检查实际用量。');
    if (grams) post(proposed, yarn, -grams, '消耗', project.id);
  }
  const materials = project.yarn.flatMap(yarn => {
    const grams = netUsed(proposed, project.id, yarn);
    if (grams <= 1e-8) return [];
    const lot = proposed.yarn.find(entry => entry.id === yarn);
    return [{name: lot.name, color: lot.color, fiber: lot.fiber, care: lot.care, grams}];
  });
  const at = today();
  proposed.finished.push({id: id(), project: project.id, name: project.name, materials, care: combinedCare(materials), sizing: project.sizing, at});
  proposed.projects.find(value => value.id === project.id).completed = at;
  proposed.reservations = proposed.reservations.filter(item => item.project !== project.id);
  Object.assign(state, proposed);
}
export function step(count, operation, input) {
  if (operation === 'undo') {
    if (count.past.length) { count.future.push(count.rows); count.rows = count.past.pop(); }
    return;
  }
  if (operation === 'redo') {
    if (count.future.length) { count.past.push(count.rows); count.rows = count.future.pop(); }
    return;
  }
  if (operation === 'repeat') {
    check(Number.isInteger(input) && input >= 1 && input <= 1000000, '重复行数必须为正整数。');
    count.repeat = input;
    return;
  }
  const next = operation === 'plus' ? count.rows + 1 : operation === 'minus' ? Math.max(0, count.rows - 1) : operation === 'reset' ? 0 : input;
  check(Number.isInteger(next) && next >= 0 && next <= 1000000, '请输入 0 到 1,000,000 的整数行数。');
  if (next !== count.rows) { count.past.push(count.rows); count.rows = next; count.future = []; }
}
export function gauge(reading) {
  const {stitches, rows, width, height} = reading;
  check([stitches, rows, width, height].every(value => Number.isFinite(value) && value > 0), '针数、行数、宽度和高度都必须大于 0。');
  return {stitches: stitches / width, rows: rows / height};
}
export function size({actual, targetWidth, targetHeight, multiple, fixed, rowMultiple, basis}) {
  check([actual.stitches, actual.rows, targetWidth, targetHeight].every(value => Number.isFinite(value) && value > 0), '请填写正数 Gauge 和目标尺寸。');
  check([multiple, fixed, rowMultiple].every(Number.isSafeInteger) && multiple > 0 && rowMultiple > 0 && fixed >= 0, '花样倍数必须为正整数，固定针数不能为负数。');
  const raw = targetWidth * actual.stitches;
  const repeats = Math.max(fixed ? 0 : 1, Math.round((raw - fixed) / multiple));
  const stitches = repeats * multiple + fixed;
  const rows = Math.max(1, Math.round(targetHeight * actual.rows / rowMultiple)) * rowMultiple;
  check(stitches <= 1000000 && rows <= 1000000, '计算结果超出支持范围。');
  return {stitches, rows, width: stitches / actual.stitches, height: rows / actual.rows, targetWidth, targetHeight, basis};
}
export function validate(state) {
  const lists = ['yarn','patterns','projects','swatches','ledger','reservations','finished'];
  check(state && state.version === 1 && lists.every(key => Array.isArray(state[key])), '无法识别这份网页版备份。');
  const validID = value => typeof value === 'string' && /^[a-zA-Z0-9-]+$/.test(value);
  for (const key of lists.filter(key => key !== 'reservations')) {
    check(state[key].every(item => item && validID(item.id)) && new Set(state[key].map(item => item.id)).size === state[key].length, '备份含有无效或重复的标识。');
  }
  const lotIDs = new Set(state.yarn.map(item => item.id));
  const patternIDs = new Set(state.patterns.map(item => item.id));
  const swatchIDs = new Set(state.swatches.map(item => item.id));
  const projects = new Map(state.projects.map(item => [item.id, item]));
  const validCounter = count => count && Number.isInteger(count.repeat) && count.repeat >= 1 &&
    Array.isArray(count.past) && Array.isArray(count.future) && [count.rows, ...count.past, ...count.future].every(n => Number.isInteger(n) && n >= 0 && n <= 1000000);
  check(validCounter(state.counter), '备份含有无效计数。');
  for (const project of state.projects) {
    check(project.name && Array.isArray(project.yarn) && project.yarn.every(value => lotIDs.has(value)) &&
      (!project.pattern || patternIDs.has(project.pattern)) && (!project.swatch || swatchIDs.has(project.swatch)) &&
      Array.isArray(project.sections) && project.sections.every(section => section && validID(section.id) && validCounter(section.counter)) &&
      new Set(project.sections.map(section => section.id)).size === project.sections.length, '备份含有无效项目关系或计数。');
  }
  const totals = new Map();
  for (const entry of state.ledger) {
    const next = (totals.get(entry.yarn) ?? 0) + entry.delta;
    check(lotIDs.has(entry.yarn) && (!entry.project || projects.get(entry.project)?.yarn.includes(entry.yarn)) &&
      Number.isFinite(entry.delta) && entry.delta !== 0 && Number.isFinite(next) && next >= -1e-8, '备份含有无效库存流水。');
    totals.set(entry.yarn, next);
  }
  const seen = new Set();
  for (const entry of state.reservations) {
    const key = entry.yarn + '/' + entry.project;
    const owner = projects.get(entry.project);
    check(lotIDs.has(entry.yarn) && owner && !owner.completed && owner.yarn.includes(entry.yarn) &&
      !seen.has(key) && Number.isFinite(entry.grams) && entry.grams > 0, '备份含有无效库存预留。');
    seen.add(key);
  }
  for (const yarn of lotIDs) check((totals.get(yarn) ?? 0) + 1e-8 >= reserved(state, yarn), '预留量超过实际库存。');
  for (const record of state.patterns) check(!record.pdf || /^data:application\/pdf;base64,[a-zA-Z0-9+/=]+$/.test(record.pdf), '备份含有无效 PDF。');
  for (const record of state.yarn) check(record.care && (!record.photo || /^data:image\/(?:jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(record.photo)), '备份含有无效毛线资料。');
  for (const sample of state.swatches) { gauge(sample.before); if (sample.after) gauge(sample.after); }
  check(state.finished.every(item => projects.get(item.project)?.completed && Array.isArray(item.materials) &&
    item.care && Array.isArray(item.care.sources) && Array.isArray(item.care.warnings) && Array.isArray(item.care.wash)), '备份含有无效成品关系。');
  return state;
}
export function example() {
  const state = blank();
  const lots = [
    {name:'橄榄色绵羊毛', brand:'示例品牌', color:'橄榄绿', fiber:'100% 羊毛', initial:300, meters:220, skein:100},
    {name:'燕麦色混纺', brand:'示例品牌', color:'燕麦色', fiber:'80% 羊毛 · 20% 麻', initial:200, meters:130, skein:50}
  ];
  for (const {initial, ...lot} of lots) {
    const value = {...lot, id:id(), care:{wash:'手洗', temp:20, flat:true, noTumble:true, source:'示例标签'}};
    state.yarn.push(value);
    post(state, value.id, initial, '购入');
  }
  const pattern = {id:id(), name:'橄榄色围巾', author:'示例图样', notes:'用平针编织达到目标长度。'};
  const swatch = {id:id(), name:'围巾样片', before:{stitches:22, rows:28, width:10, height:10}, after:{stitches:22, rows:28, width:10.4, height:10.5}, yarn:state.yarn[0].id};
  const section = {id:id(), name:'围巾主体', target:160, counter:{...counter(),rows:36,repeat:8}};
  const project = {id:id(),name:'橄榄色围巾', pattern:pattern.id, swatch:swatch.id, yarn:[state.yarn[0].id], sections:[section], notes:'完成主体后用平针收边。', active:section.id};
  state.patterns.push(pattern); state.swatches.push(swatch); state.projects.push(project);
  reserve(state, state.yarn[0].id, project.id, 170);
  return state;
}
