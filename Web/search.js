import {check} from './domain.js';

export function searchEndpoint(input) {
  if (!input) return '';
  const url = new URL(input);
  check(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
    '请输入不含凭证或查询参数的 HTTPS 服务地址。');
  return url.href.replace(/\/$/,'');
}

function listedPrice(value) {
  return value && Number.isFinite(value.amount) && value.amount > 0 &&
    typeof value.currency === 'string' && /^[A-Z]{3}$/.test(value.currency) ? value : undefined;
}
export function imageLink(input) {
  try { return input ? searchEndpointLink(input) : ''; } catch { return ''; }
}

export function colorwayImageStatus(state, matched, total, failed = 0) {
  const coverage = 'Colorway image matches: ' + matched + '/' + total + '.';
  const details = {
    unsupported:' No authorized image source is configured for this yarn.',
    permission:' Source permission is required before this yarn’s photos can be shown.',
    loading:' Discovering and loading the colorway catalog…',
    failed:' The colorway catalog could not be loaded. You can still select colors and save.',
    ready:matched === 0 ? ' No colorway images matched.' :
      matched < total ? ' Some colorways have no matching photo.' : ''
  };
  return coverage + details[state] + (failed ? ' ' + failed + ' thumbnails failed to load.' : '');
}

export function colorwayImage(item) {
  const image = imageLink(item?.image);
  if (!image) return {};
  const provenance = item.imageProvenance;
  const source = imageLink(provenance?.source);
  const imageProvenance = source && ['high','medium'].includes(provenance.confidence) &&
    typeof provenance.provider === 'string' && typeof provenance.match === 'string' ? {...provenance,source} : undefined;
  return {image,imageProvenance};
}

export function candidate(item) {
  check(item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim() &&
    typeof item.name === 'string' && item.name.trim(), '数据源返回了无效产品。');
  const source = searchEndpointLink(item.source);
  const quantity = value => Number.isFinite(value) && value > 0 ? value : undefined;
  return {id:item.id,name:item.name.trim(),brand:typeof item.brand === 'string' ? item.brand.trim() : '',
    source,skein:quantity(item.grams),meters:quantity(item.meters),
    kind:typeof item.kind === 'string' ? item.kind : '',
    fiber:typeof item.fiber === 'string' ? item.fiber : '',
    fibers:Array.isArray(item.fibers) ? item.fibers.filter(fiber => typeof fiber?.name === 'string' && fiber.name.trim())
      .map(fiber => ({name:fiber.name,percent:quantity(fiber.percent)})) : [],
    gauge:item.gauge && {min:quantity(item.gauge.min),max:quantity(item.gauge.max),divisor:quantity(item.gauge.divisor)},
    tools:item.tools && Object.fromEntries(['needleMin','needleMax','hookMin','hookMax'].map(key => [key,quantity(item.tools[key])])),
    yardage:quantity(item.yardage),
    superwash:typeof item.superwash === 'boolean' ? item.superwash : undefined,
    care:item.care && typeof item.care === 'object' ? item.care : undefined,
    retrievedAt:typeof item.retrievedAt === 'string' ? item.retrievedAt : undefined,
    evidence:item.evidence && typeof item.evidence === 'object' ? item.evidence : {},
    discovery:item.discovery === true,linkOnly:item.linkOnly === true,webLookup:item.webLookup === true,aiAvailable:item.aiAvailable === true,
    price:listedPrice(item.price),image:imageLink(item.image),
    imageLookup:item.imageLookup === true,imagePermissionRequired:item.imagePermissionRequired === true,
    warning:typeof item.warning === 'string' ? item.warning : '',

    weight:typeof item.weight === 'string' ? item.weight : '',
    colorways:Array.isArray(item.colorways) ? item.colorways.filter(color => color && typeof color.name === 'string' &&
      (color.code == null || typeof color.code === 'string') && (color.name.trim() || color.code?.trim()))
      .map(color => ({id:typeof color.id === 'string' ? color.id : undefined,name:color.name,code:color.code ?? '',
        ...colorwayImage(color),price:listedPrice(color.price)})) : []};
}

export function groupYarnResults(items) {
  const groups = new Map();
  for (const [index,item] of items.entries()) {
    const brand = item.brand.normalize('NFKC').trim().toLowerCase();
    const name = item.name.normalize('NFKC').trim().toLowerCase();
    const key = brand ? JSON.stringify([brand,name]) : item.source;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({item,index});
  }
  return [...groups.values()];
}

export function searchEndpointLink(input) {
  const url = new URL(input);
  check(url.protocol === 'https:' && !url.username && !url.password, '数据源必须提供有效的 HTTPS 产品链接。');
  return url.href;
}

export class HTTPSYarnProvider {
  constructor(endpoint, request = (url, options) => fetch(url, options)) {
    this.endpoint = searchEndpoint(endpoint);
    check(this.endpoint,'在线搜索未配置。');
    this.request = request;
  }
  async query(path,key,input,signal) {
    const url = new URL(this.endpoint + '/' + path);
    url.searchParams.set(key,input);
    const response = await this.request(url,{signal,headers:{Accept:'application/json'},
      credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
    check(response.ok,'授权服务返回错误（' + response.status + '）。');
    check(!response.url || new URL(response.url).protocol === 'https:', '数据源返回了非 HTTPS 响应。');
    const body = await response.text();
    check(body.length <= 2000000, '数据源响应过大。');
    return JSON.parse(body);
  }
  async search(query,signal) {
    check(query.trim() && query.trim().length <= 200,'请输入 1 到 200 字的查询。');
    const results = await this.query('search','q',query.trim(),signal);
    check(Array.isArray(results),'数据源未返回产品列表。');
    const ids = new Set(), signatures = new Set(), valid = [];
    for (const result of results.slice(0,100)) {
      try {
        const item = candidate(result);
        const signature = JSON.stringify([item.brand.toLowerCase(),item.name.toLowerCase(),item.source]);
        if (!ids.has(item.id) && !signatures.has(signature)) {
          ids.add(item.id); signatures.add(signature); valid.push(item);
        }
      } catch { /* Individual incomplete results are excluded. */ }
    }
    return valid;
  }
  async fetchProduct(identifier, signal) {
    const result = candidate(await this.query('product','id',identifier,signal));
    check(result.id === identifier,'数据源返回的产品编号不匹配。');
    return result;
  }
}


export class LocalYarnProvider {
  async query(path,params,signal) {
    const url = new URL('./api/yarn/' + path,location.href);
    url.search = new URLSearchParams(params);
    const response = await fetch(url,{signal,headers:{Accept:'application/json','X-Stitch-Studio':'yarn-v1'},cache:'no-store'});
    check(response.headers.get('content-type')?.includes('application/json'),'请用本机启动命令运行，以启用在线搜索。');
    const body = await response.json();
    check(response.ok,body.error || '本机搜索服务暂不可用。');
    return body;
  }
  async status(signal) { return this.query('status',{},signal); }
  async search(query,signal,suggestions = false) {
    const body = await this.query(suggestions ? 'suggest' : 'search',{q:query},signal);
    return {results:body.results.map(candidate),warnings:body.warnings ?? []};
  }
  async fetchProduct(identifier,signal,ai = false) {
    const result = candidate(await this.query('product',{id:identifier,ai:ai ? '1' : '0'},signal));
    check(result.id === identifier,'数据源返回的产品编号不匹配。');
    return result;
  }
  async colorwayImages(identifier,signal) {
    const {matches} = await this.query('colorway-images',{id:identifier},signal);
    return new Map(Object.entries(matches).map(([key,item]) => [key,colorwayImage(item)]));
  }
}
