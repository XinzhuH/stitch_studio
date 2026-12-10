import assert from 'node:assert/strict';
import {test} from 'node:test';
import {available, combinedCare, example, finish, gauge, post, reserve, size, step, stock, validate} from './domain.js';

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
