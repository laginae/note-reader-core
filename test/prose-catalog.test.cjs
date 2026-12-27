'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {proseSpeech,sanitizeAcademicTextForSpeech:read,academicPreviewSamples}=require('..');
const {parseCatalog,refreshCatalog,routerPolicy,PRESETS}=require('../src/speech-catalog');
test('natural pauses, ordinal labels and local preview never change math or Markdown links',()=>{
  for(const readingProfile of ['everyday','study','custom']){
    const opts={readingProfile};
    assert.equal(read('周五（暂定）开会。',opts),'周五，暂定，开会。');
    assert.equal(read('【提醒】阅读《春天》第（12）项。',opts),'提醒，阅读春天第十二项。');
    assert.equal(read('The guide (new edition) is ready.',opts),'The guide, new edition, is ready.');
    assert.equal(read('请看[说明](https://example.org)。',opts),'请看说明。');
    assert.equal(read('明天（不含今天）。',opts),'明天，不含今天。');
    assert.equal(read('明天（不含今天）。',{...opts,proseBrackets:'keep'}),'明天（不含今天）。');
    assert.equal(read('会议（上午【暂定】）结束。',{...opts,proseBrackets:'omit'}),'会议结束。');
    assert.equal(read('未结束（必须保留',{...opts,proseBrackets:'omit'}),'未结束（必须保留');
    assert.equal(read('$f(x)$',{...opts,proseBrackets:'omit'}),read('$f(x)$',opts));
  }
  assert.equal(proseSpeech('f(x) and [0,1] and (a+b)',{proseBrackets:'omit'}),'f(x) and [0,1] and (a+b)');
  assert.equal(read(academicPreviewSamples('chinese').at(-1)[1]),'会议，暂定，安排在周五。');
});
test('routing never relaxes protection, refresh sends no settings or text and expires closed',async()=>{
  const id='example/test', models={data:[{id,supported_voices:['one','one','invalid/path']}]};
  assert.throws(()=>routerPolicy(id,true));
  for(const p of PRESETS) assert.deepEqual(routerPolicy(p.id),{zdr:true,data_collection:'deny',only:p.tags});
  const routes={data:[false,true,null].map((safety_retention,i)=>({model_id:id,tag:'demo/region'+i,status:0,safety_retention}))};
  routes.data.push({model_id:id,tag:'bad',safety_retention:false,status:-5});
  const calls=[];
  const result=await refreshCatalog(async(...args)=>{calls.push(args);return args[0].endsWith('zdr')?routes:models;});
  assert.equal(calls.length,2);assert.ok(calls.every(a=>a.length===1 && a[0].startsWith('https://openrouter.ai/api/v1/')));
  assert.deepEqual(result.get(id).voices,['one']);
  assert.deepEqual(routerPolicy(id,true),{zdr:true,data_collection:'deny',only:['demo/region0']});
  assert.throws(()=>parseCatalog(models,{data:routes.data.slice(1)}));
  await assert.rejects(refreshCatalog(()=>Promise.reject(Error('offline'))));
  assert.throws(()=>routerPolicy(id,true));
});
