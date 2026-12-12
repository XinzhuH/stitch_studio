import assert from 'node:assert/strict';
import {test} from 'node:test';
import {available, combinedCare, example, finish, gauge, post, reserve, shaping, size, step, stock, validate} from './domain.js';

import {HTTPSYarnProvider,groupYarnResults,candidate,colorwayImage,colorwayImageStatus} from "./search.js";
import {purchaseAmounts} from "./domain.js";

test('purchase quantities use the edited specs and preserve actual-weight purchases', () => {
  assert.deepEqual(purchaseAmounts('skeins',3,50,125),{grams:150,meters:375});
  assert.deepEqual(purchaseAmounts('skeins',2,60),{grams:120,meters:undefined});
  assert.deepEqual(purchaseAmounts('grams',12.5),{grams:12.5,meters:undefined});
  for (const count of [0,-1,1.5,Infinity]) assert.throws(() => purchaseAmounts('skeins',count,50,125));
  assert.throws(() => purchaseAmounts('skeins',1,undefined,125));
});

test('colorway image messages distinguish unsupported, failed, empty, partial and failed thumbnails', () => {
  assert.match(colorwayImageStatus('unsupported',0,187),/No authorized/);
  assert.match(colorwayImageStatus('failed',0,187),/could not be loaded/);
  assert.match(colorwayImageStatus('ready',0,187),/No colorway images matched/);
  assert.match(colorwayImageStatus('ready',130,187,2),/130\/187.*Some colorways.*2 thumbnails failed/);
});
test('stock held by another project is protected and completion is atomic', () => {
  const state = example();
  const project = state.projects[0];
  const yarn = state.yarn[0].id;
  const second = {...project, id:'other-project'};
  state.projects.push(second);
  reserve(state,yarn,second.id,90);
  assert.equal(available(state,yarn),40);
  assert.throws(() => finish(state,project,[[yarn,211]]), /库存不足/);
  assert.equal(stock(state,yarn),300);
  post(state,yarn,-50,'消耗',project.id);
  finish(state,project,[[yarn,100]]);
  assert.equal(stock(state,yarn),150);
  assert.equal(available(state,yarn),60);
  assert.equal(state.finished[0].materials[0].grams,150);
  assert.throws(() => finish(state,state.projects[0],[[yarn,1]]), /已经完成/);
  validate(state);
});

test('a saved row counter round-trips with undo and repeat boundaries', () => {
  const state = example();
  step(state.counter,'repeat',8);
  step(state.counter,'set',8);
  step(state.counter,'plus');
  step(state.counter,'undo');
  const backup = validate(JSON.parse(JSON.stringify(state)));
  assert.equal(backup.counter.rows,8);
  assert.equal(backup.counter.rows % backup.counter.repeat + 1,1);
  step(backup.counter,'redo');
  assert.equal(backup.counter.rows,9);
});

test('sizing normalizes a measured gauge and constrains counts', () => {
  const actual = gauge({stitches:23,rows:30,width:10,height:10});
  const result = size({actual,targetWidth:90,targetHeight:30,multiple:4,fixed:0,rowMultiple:1,basis:'全周长'});
  assert.equal(result.stitches,208);
  assert.equal(result.rows,90);
  assert.equal(result.width.toFixed(2),'90.43');
  assert.equal(size({actual,targetWidth:45,targetHeight:30,multiple:8,fixed:2,rowMultiple:1}).stitches,106);
});

test('care uses the lowest known temperature and detects conflicts and missing sources', () => {
  const label = {care:{source:'label',wash:'手洗',temp:20,noTumble:true,flat:true}};
  const second = {care:{source:'brand',wash:'两者',temp:30,flat:true}};
  const care = combinedCare([label,second]);
  assert.deepEqual(care.wash,['手洗']);
  assert.equal(care.temp,20);
  assert.equal(care.flat,true);
  assert.equal(care.noTumble,true);
  assert.match(combinedCare([label,{care:{source:'brand',wash:'机洗'}}]).warnings[0],/没有共同方法/);
  assert.deepEqual(combinedCare([label,{care:{}}]).wash,[]);
});

test('legacy backup keeps ledger IDs and separates product, colorway, and lot', () => {
  const source = example();
  const {products,colors,profiles,preferences,...old} = structuredClone(source);
  old.version = 1;
  for (const lot of old.yarn) { delete lot.product; delete lot.colorway; }
  const originalLotIDs = old.yarn.map(item => item.id);
  const originalLedger = old.ledger;
  const updated = validate(JSON.parse(JSON.stringify(old)));
  assert.equal(updated.version,2);
  assert.deepEqual(updated.yarn.map(item => item.id),originalLotIDs);
  assert.deepEqual(updated.ledger,originalLedger.map(item => JSON.parse(JSON.stringify(item))));
  assert.equal(updated.products.length,source.products.length);
  assert.equal(updated.colors.length,source.colors.length);
  assert.equal(updated.reservations[0].grams,170);
});

test('shaping uses only permitted rows and reports incompatible rules', () => {
  assert.deepEqual(shaping({start:20,end:28,rows:12,change:2,side:'rs',symmetric:true}).map(event => event.row),[1,5,7,11]);
  assert.equal(shaping({start:30,end:24,rows:9,change:2,side:'ws'}).at(-1).total,24);
  assert.throws(() => shaping({start:20,end:28,rows:4,change:2,side:'rs'}),/可用行数不足/);
  assert.throws(() => shaping({start:20,end:28,rows:12,change:2,multiple:4}),/花样倍数/);
  assert.throws(() => shaping({start:20,end:25,rows:12,change:2}),/整除/);
});

test('yarn search groups matching branded products and keeps each source selectable', () => {
  const items = [
    {brand:'Test Brand',name:'Wool',source:'https://brand.example/wool'},
    {brand:'test brand',name:' WOOL ',source:'https://retail.example/a'},
    {brand:'Another Brand',name:'Wool',source:'https://retail.example/b'},
    {brand:'',name:'Wool',source:'https://retail.example/c'}
  ];
  assert.deepEqual(groupYarnResults(items).map(group => group.map(entry => entry.index)), [[0,1],[2],[3]]);
});

test('catalog details preserve colorway IDs, leading zeros, missing names and safe photo provenance', () => {
  const yarn = candidate({id:'ravelry:7',name:'Wool',source:'https://example.test/wool',
    fibers:[{name:'Merino',percent:100}],gauge:{min:18,divisor:4},tools:{needleMin:4.5},
    colorways:[{id:'123',name:'',code:'005'}],imageLookup:true});
  assert.equal(yarn.colorways[0].code,'005');
  assert.equal(yarn.colorways[0].id,'123');
  assert.equal(yarn.imageLookup,true);
  assert.deepEqual(yarn.fibers,[{name:'Merino',percent:100}]);
  assert.deepEqual(yarn.gauge,{min:18,max:undefined,divisor:4});
  const image = colorwayImage({image:'https://cdn.example.test/005.jpg',
    imageProvenance:{source:'https://example.test/wool',provider:'fixture',match:'exact-code',confidence:'high'}});
  assert.equal(image.imageProvenance.match,'exact-code');
  assert.deepEqual(colorwayImage({image:'javascript:alert(1)'}),{});
});

test('authorized search normalizes candidates, checks HTTPS, and deduplicates', async () => {
  const row = {id:'1',name:'Test yarn',brand:'Fixture',source:'https://example.test/product',grams:50,meters:120};
  const requests = [];
  const provider = new HTTPSYarnProvider('https://example.test/catalog',async (url,options) => {
    requests.push([url,options]);
    const result = url.pathname.endsWith('/product') ? row : [row,row,{...row,id:'2',source:'http://example.test/product'}];
    return new Response(JSON.stringify(result));
  });
  assert.equal((await provider.search('毛线'))[0].skein,50);
  assert.equal((await provider.search('毛线')).length,1);
  assert.equal((await provider.fetchProduct('1')).meters,120);
  assert.equal(requests[0][0].searchParams.get('q'),'毛线');
  assert.equal(requests[0][1].credentials,'omit');
  assert.throws(() => new HTTPSYarnProvider('https://user:password@example.test'),/不含凭证/);
});
