export const blank = () => ({version: 2, products: [], colors: [], profiles: [], preferences: {}, yarn: [], patterns: [], projects: [], swatches: [], ledger: [], reservations: [], finished: [], counter: counter()});
export const id = () => crypto.randomUUID();
export const counter = () => ({rows: 0, repeat: 1, past: [], future: []});
export const today = () => new Date().toISOString();
export const stock = (state, yarn) => state.ledger.filter(entry => entry.yarn === yarn).reduce((sum, entry) => sum + entry.delta, 0);
export const reserved = (state, yarn, except) => state.reservations.filter(entry => entry.yarn === yarn && entry.project !== except).reduce((sum, entry) => sum + entry.grams, 0);
export const available = (state, yarn) => Math.max(0, stock(state, yarn) - reserved(state, yarn));
export const netUsed = (state, project, yarn) => state.ledger.filter(entry => entry.project === project && entry.yarn === yarn).reduce((sum, entry) => sum - entry.delta, 0);
export function check(condition, message) { if (!condition) throw new Error(message); }

export function purchaseAmounts(mode, quantity, skein, meters) {
  check(Number.isFinite(quantity) && quantity > 0,'Enter a purchase quantity greater than zero.');
  const knownWeight = Number.isFinite(skein) && skein > 0;
  const knownLength = Number.isFinite(meters) && meters > 0;
  if (mode === 'grams') return {grams:quantity,meters:knownWeight && knownLength ? quantity / skein * meters : undefined};
  check(mode === 'skeins' && Number.isSafeInteger(quantity),'Enter a whole number of skeins.');
  check(knownWeight,'Enter a weight per skein or switch to actual weight.');
  const grams = quantity * skein;
  check(Number.isFinite(grams),'Purchase weight is outside the supported range.');
  return {grams,meters:knownLength ? quantity * meters : undefined};
}
export const units = {cm:1,in:2.54,g:1,oz:28.349523125,m:1,yd:0.9144};

const productFields = ['name','brand','fiber','fibers','weight','skein','meters','superwash','source','retrievedAt',
  'kind','evidence','care','catalogId','gauge','tools','yardage'];
const productSpecs = lot => Object.fromEntries(productFields.map(key => [key,lot[key]]));
const normalized = value => String(value ?? '').trim().toLocaleLowerCase();
const productKey = product => JSON.stringify([normalized(product.brand),normalized(product.name)]);
const colorKey = color => JSON.stringify([color.product,normalized(color.name),normalized(color.code)]);

export function catalogLot(state, lot, {shareEdits = false, preserveLegacy = false} = {}) {
  const specs = productSpecs(lot);
  let product = state.products.find(item => item.id === lot.product);
  if (!product) {
    product = state.products.find(item => (!item.catalogId || !lot.catalogId || item.catalogId === lot.catalogId) &&
      productKey(item) === productKey(lot) &&
      (!preserveLegacy || JSON.stringify(productSpecs(item)) === JSON.stringify(specs)));
  }
  if (!product) {
    product = {id:id(),...specs};
    state.products.push(product);
  } else if (shareEdits) {
    check(!state.products.some(item => item.id !== product.id && productKey(item) === productKey(lot) &&
      productKey(product) !== productKey(lot)), '该品牌下已有同名产品。');
    Object.assign(product,specs);
  }
  if (lot.catalogId && !product.catalogId) product.catalogId = lot.catalogId;
  lot.product = product.id;
  const incoming = {product:product.id,name:lot.color ?? '',code:lot.colorCode ?? ''};
  let color = state.colors.find(item => item.product === product.id && lot.catalogColorId && item.catalogId === lot.catalogColorId) ??
    state.colors.find(item => (!item.catalogId || !lot.catalogColorId || item.catalogId === lot.catalogColorId) &&
      colorKey(item) === colorKey(incoming));
  if (!color) {
    color = {id:id(),...incoming,...(lot.catalogColorId ? {catalogId:lot.catalogColorId} : {})};
    state.colors.push(color);
  }
  if (lot.catalogColorId && !color.catalogId) color.catalogId = lot.catalogColorId;
  lot.colorway = color.id;
  hydrateCatalog(state);
}

function hydrateCatalog(state) {
  const products = new Map(state.products.map(item => [item.id,item]));
  const colors = new Map(state.colors.map(item => [item.id,item]));
  for (const lot of state.yarn) {
    const product = products.get(lot.product);
    const color = colors.get(lot.colorway);
    check(product && color?.product === product.id, '毛线产品或颜色关联无效。');
    Object.assign(lot,productSpecs(product),{color:color.name,colorCode:color.code,catalogColorId:color.catalogId});
  }
}

export function migrate(state) {
  if (state?.version === 1) {
    check(Array.isArray(state.yarn) && state.yarn.every(item => item && typeof item === 'object'), '无法识别库存数据。');
    Object.assign(state,{version:2,products:[],colors:[],profiles:[],preferences:{}});
    const lots = state.yarn.slice();
    state.yarn = [];
    for (const lot of lots) {
      state.yarn.push(lot);
      catalogLot(state,lot,{preserveLegacy:true});
    }
  }
  return state;
}

export function archiveLot(state, lotID, archived) {
  const lot = state.yarn.find(item => item.id === lotID);
  check(lot, '批次不存在。');
  check(!archived || (stock(state,lotID) <= 1e-8 && reserved(state,lotID) <= 1e-8), '请先处理余量和预留，再归档批次。');
  lot.archived = archived;
}

export function removeLot(state, lotID) {
  check(!state.projects.some(project => project.yarn.includes(lotID)) &&
    !state.swatches.some(swatch => swatch.yarn === lotID) &&
    !state.ledger.some(entry => entry.yarn === lotID && entry.project) &&
    !state.reservations.some(entry => entry.yarn === lotID), '有项目、样片或库存历史关联的批次可以归档。');
  state.yarn = state.yarn.filter(lot => lot.id !== lotID);
  state.ledger = state.ledger.filter(entry => entry.yarn !== lotID);
}

export function measurement(profile, key) {
  return profile?.history.filter(entry => entry.key === key)
    .reverse().sort((first,second) => second.date.localeCompare(first.date))[0];
}

export function shaping({start, end, rows, change, side = 'all', allowed, symmetric = false, multiple = 1, fixed = 0}) {
  check([start,end,rows,change,multiple].every(value => Number.isInteger(value) && value > 0 && value <= 10000) &&
    Number.isInteger(fixed) && fixed >= 0 && fixed <= 10000, '请填写有效的整数针数和行数。');
  check(!symmetric || change % 2 === 0, '两侧对称时，每次加减针数必须是偶数。');
  const difference = end - start;
  check(difference % change === 0, '总针数差不能整除每次加减量。');
  if (!difference) return [];
  const eligible = Array.from({length:rows}, (_,index) => index+1).filter(row =>
    (!allowed || allowed.has(row)) && (side === 'all' || row % 2 === (side === 'rs' ? 1 : 0)));
  const events = Math.abs(difference) / change;
  check(events <= eligible.length, '可用行数不足。');
  const delta = Math.sign(difference) * change;
  return Array.from({length:events}, (_,index) => {
    const total = start + (index+1) * delta;
    check(total >= fixed && (total-fixed) % multiple === 0, '至少一次加减针会违反指定花样倍数。');
    const slot = Math.floor((index + 0.5) * eligible.length / events);
    return {row:eligible[slot],delta,total};
  });
}

export function post(state, yarn, delta, kind, project, purchase) {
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
  const meters = purchase ? purchase.meters : lot.skein && lot.meters ? delta * lot.meters / lot.skein : undefined;
  check(meters === undefined || Number.isFinite(meters), '毛线长度超出支持范围。');
  state.ledger.push({id: id(), yarn, project, delta, meters, kind, at: today()});
}
export function reserve(state, yarn, project, grams) {
  check(state.yarn.some(lot => lot.id === yarn) && state.projects.some(value => value.id === project && !value.completed && value.yarn.includes(yarn)), '毛线或项目不存在。');
  check(Number.isFinite(grams) && grams >= 0 && grams <= stock(state, yarn) - reserved(state, yarn, project) + 1e-8, '预留量超过可用库存。');
  state.reservations = state.reservations.filter(entry => entry.yarn !== yarn || entry.project !== project);
  if (grams) state.reservations.push({yarn, project, grams});
}
export function combinedCare(materials) {
  const verified = materials.filter(item => item.care.source &&
    !['general','unknown'].includes(item.care.verification));
  const methods = new Set(['手洗', '机洗']);
  for (const {care} of verified) {
    if (care.wash === '手洗') methods.delete('机洗');
    if (care.wash === '机洗') methods.delete('手洗');
    if (care.wash === '不可水洗') methods.clear();
  }
  const warnings = [];
  const limits = verified.map(({care}) => care.temp).filter(Number.isFinite);
  const machineCycles = new Set(verified.filter(({care}) => ['机洗','两者'].includes(care.wash)).map(item => item.care.cycle).filter(Boolean));
  if (methods.has('机洗') && machineCycles.size > 1) {
    methods.delete('机洗');
    warnings.push('材料标注的机洗程序不同，请核对是否兼容。');
  }
  const completeWash = materials.length > 0 && verified.length === materials.length && verified.every(({care}) => care.wash);
  if (!methods.size) warnings.push('材料的水洗要求没有共同方法，请查阅各原始标签。');
  if (!completeWash || limits.length !== materials.length) warnings.push('部分洗护信息缺失，请核对原始标签。');
  const permissions = {};
  for (const key of ['bleach','iron','steam','dryClean']) {
    const values = verified.map(item => item.care[key]);
    permissions[key] = values.includes(false) ? false : materials.length > 0 && values.length === materials.length && values.every(value => value === true) ? true : undefined;
  }
  const irons = verified.map(item => item.care.maxIron).filter(Number.isFinite);
  const drying = verified.map(item => item.care.drying || (item.care.flat ? 'flat' : ''));
  const distinct = new Set(drying.filter(Boolean));
  if (distinct.size > 1) warnings.push('材料的晾干方式冲突，请查阅原始标签。');
  return {
    ...permissions, cycle:completeWash && methods.has('机洗') && machineCycles.size === 1 &&
      verified.every(item => item.care.cycle) ? [...machineCycles][0] : undefined,
    maxIron:irons.length ? Math.min(...irons) : null,
    drying:verified.length === materials.length && drying.every(Boolean) && distinct.size === 1 ? drying[0] : undefined,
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
    return [{name:lot.name,color:lot.color,product:lot.product,fiber:lot.fiber,fibers:lot.fibers,care:lot.care,grams}];
  });
  const at = today();
  proposed.finished.push({id: id(), project: project.id, name: project.name, pattern:state.patterns.find(pattern => pattern.id === project.pattern)?.name, profile:state.profiles.find(profile => profile.id === project.profile)?.name, photo:project.photo, materials, care: combinedCare(materials), sizing: project.sizing, at});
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
  const alternates = [stitches-multiple,stitches+multiple].filter(value => value > 0 && value >= fixed && value <= 1000000)
    .map(value => ({stitches:value,width:value/actual.stitches}));
  return {stitches, rows, width: stitches / actual.stitches, height: rows / actual.rows, targetWidth, targetHeight, basis, alternates};
}
export function validate(state) {
  migrate(state);
  const lists = ['yarn','products','colors','profiles','patterns','projects','swatches','ledger','reservations','finished'];
  check(state && state.version === 2 && lists.every(key => Array.isArray(state[key])), '无法识别这份网页版备份。');
  const validID = value => typeof value === 'string' && /^[a-zA-Z0-9-]+$/.test(value);
  const httpsURL = value => {
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch { return false; }
  };
  for (const key of lists.filter(key => key !== 'reservations')) {
    check(state[key].every(item => item && validID(item.id)) && new Set(state[key].map(item => item.id)).size === state[key].length, '备份含有无效或重复的标识。');
  }
  hydrateCatalog(state);
  const profileIDs = new Set(state.profiles.map(item => item.id));
  for (const profile of state.profiles) {
    check(typeof profile.name === 'string' && Array.isArray(profile.history) && profile.history.every(entry =>
      entry && validID(entry.id) && typeof entry.date === 'string' && typeof entry.key === 'string' &&
      Number.isFinite(entry.cm) && entry.cm > 0), '备份含有无效的身体尺寸。');
  }
  check(state.preferences && typeof state.preferences === 'object' && !Array.isArray(state.preferences), '备份含有无效设置。');
  const ruler = state.preferences.ruler;
  if (ruler) check([ruler.points,ruler.scale,ruler.width].every(value => Number.isFinite(value) && value > 0) &&
    ruler.points >= 10 && ruler.points <= 40, '备份含有无效校准。');
  for (const product of state.products) check(typeof product.name === 'string' && product.care &&
    ['skein','meters','yardage'].every(key => product[key] == null || Number.isFinite(product[key]) && product[key] > 0) &&
    (product.catalogId == null || /^ravelry:[1-9][0-9]*$/.test(product.catalogId)),
    '备份含有无效产品规格。');
  for (const color of state.colors) {
    const origin = color.imageProvenance;
    check((color.catalogId == null || typeof color.catalogId === 'string' && /^[1-9][0-9]*$/.test(color.catalogId)) &&
      (color.image == null || httpsURL(color.image)) && (!origin ||
        color.image && httpsURL(origin.source) && typeof origin.provider === 'string' &&
        typeof origin.match === 'string' && ['high','medium'].includes(origin.confidence)),
    '备份含有无效色号资料。');
  }
  const lotIDs = new Set(state.yarn.map(item => item.id));
  const patternIDs = new Set(state.patterns.map(item => item.id));
  const swatchIDs = new Set(state.swatches.map(item => item.id));
  const projects = new Map(state.projects.map(item => [item.id, item]));
  const validCounter = count => count && Number.isInteger(count.repeat) && count.repeat >= 1 && count.repeat <= 1000000 &&
    Array.isArray(count.past) && Array.isArray(count.future) && [count.rows, ...count.past, ...count.future].every(n => Number.isInteger(n) && n >= 0 && n <= 1000000);
  check(validCounter(state.counter), '备份含有无效计数。');
  for (const project of state.projects) {
    check(project.name && Array.isArray(project.yarn) && project.yarn.every(value => lotIDs.has(value)) &&
      (!project.pattern || patternIDs.has(project.pattern)) && (!project.swatch || swatchIDs.has(project.swatch)) && (!project.profile || profileIDs.has(project.profile)) &&
      new Set(project.yarn).size === project.yarn.length &&
      Array.isArray(project.sections) && project.sections.every(section => section && validID(section.id) && validCounter(section.counter)) &&
      new Set(project.sections.map(section => section.id)).size === project.sections.length &&
      (!project.active || project.sections.some(section => section.id === project.active)), '备份含有无效项目关系或计数。');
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
  for (const sample of state.swatches) {
    check(!sample.yarn || lotIDs.has(sample.yarn), '备份含有无效样片关联。');
    gauge(sample.before);
    if (sample.after) gauge(sample.after);
  }
  for (const record of [...state.projects,...state.swatches,...state.patterns,...state.finished]) {
    check(!record.photo || /^data:image\/(?:jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(record.photo), '备份含有无效照片。');
  }
  check(new Set(state.finished.map(record => record.project)).size === state.finished.length, '备份含有重复成品。');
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
    catalogLot(state,value);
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
